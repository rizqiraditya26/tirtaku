import { NextResponse } from "next/server";
import { verifyAdminApi } from "@/lib/auth/verifyAdminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserListItem, UserRole } from "@/types/database";

/**
 * GET /api/admin/users
 * Mengambil daftar seluruh pengguna operasional (admin, officer, driver) di kota admin yang login.
 * Sesama administrator di kota yang sama dapat saling melihat profil.
 * Akun superadmin sepenuhnya dikecualikan dari query, daftar, dan statistik.
 */
export async function GET() {
  const auth = await verifyAdminApi();
  if (!auth.authorized || !auth.adminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const supabaseAdmin = createAdminClient();
  const cityId = auth.cityId;

  // 1. Ambil data nama kota
  let cityName = "Kota Semarang";
  if (cityId) {
    try {
      const { data: cityData } = await supabaseAdmin
        .from("cities")
        .select("name")
        .eq("id", cityId)
        .maybeSingle();

      if (cityData?.name) {
        cityName = cityData.name;
      }
    } catch {
      // Fallback default Kota Semarang
    }
  }

  // 2. Query data profil pengguna:
  // - Ambil seluruh akun operasional (admin, officer, driver) di wilayah kota yang sama.
  // - Superadmin sepenuhnya dikecualikan dari query maupun hasil.
  let query = supabaseAdmin
    .from("profiles")
    .select("id, full_name, phone, role, city_id, is_active, created_by, created_at, updated_at, organization_unit")
    .order("created_at", { ascending: false });

  if (cityId) {
    // Seluruh pengguna operasional di kota yang sama (admin, officer, driver)
    query = query.eq("city_id", cityId).in("role", ["admin", "officer", "driver"]);
  } else {
    // Fallback akun diri sendiri jika tanpa city_id
    query = query.eq("id", auth.adminUser!.id);
  }

  const { data: rawProfiles, error: profilesError } = await query;

  if (profilesError) {
    return NextResponse.json(
      {
        error: `Gagal mengambil data profil: ${profilesError.message}. Pastikan izin tabel profiles telah diberikan ke service_role.`,
        code: profilesError.code,
      },
      { status: 500 }
    );
  }

  // Filter pengaman ganda di layer aplikasi: pastikan superadmin tidak lolos dan city_id cocok
  const profiles = (rawProfiles ?? []).filter(
    (p) => p.role !== "superadmin" && (cityId ? p.city_id === cityId : p.id === auth.adminUser!.id)
  );

  // 3. Ambil email dan waktu login terakhir dari Supabase Auth Admin
  const { data: authUsersData, error: authUsersError } =
    await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });

  const emailMap = new Map<string, string>();
  const lastSignInMap = new Map<string, string | null>();
  if (!authUsersError && authUsersData?.users) {
    for (const u of authUsersData.users) {
      emailMap.set(u.id, u.email ?? "");
      lastSignInMap.set(u.id, u.last_sign_in_at ?? null);
    }
  }

  // 4. Gabungkan profil dengan email & kota
  const adminUser = auth.adminUser;
  const users: UserListItem[] = profiles.map((p) => ({
    id: p.id,
    email: emailMap.get(p.id) || (p.id === adminUser.id ? adminUser.email : "-"),
    full_name: p.full_name,
    phone: p.phone,
    role: p.role as UserRole,
    city_id: p.city_id,
    city_name: cityName,
    is_active: p.is_active,
    created_by: p.created_by,
    created_at: p.created_at,
    updated_at: p.updated_at,
    last_sign_in_at: lastSignInMap.get(p.id) ?? null,
    organization_unit: p.organization_unit ?? null,
  }));

  // 5. Urutkan pengguna:
  // - Akun admin yang login selalu paling atas
  // - Hierarki role: Admin -> Officer -> Driver
  // - Sekunder: waktu pembuatan akun (terbaru lebih dahulu)
  const ROLE_SORT_ORDER: Record<string, number> = {
    admin: 1,
    officer: 2,
    driver: 3,
  };

  const currentAdminUserId = auth.adminUser.id;

  users.sort((a, b) => {
    if (a.id === currentAdminUserId) return -1;
    if (b.id === currentAdminUserId) return 1;

    const orderA = ROLE_SORT_ORDER[a.role] ?? 99;
    const orderB = ROLE_SORT_ORDER[b.role] ?? 99;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return (
      new Date(b.created_at || 0).getTime() -
      new Date(a.created_at || 0).getTime()
    );
  });

  // 6. Hitung ringkasan statistik (tanpa superadmin sama sekali)
  const stats = {
    total: users.length,
    admin: users.filter((u) => u.role === "admin").length,
    officer: users.filter((u) => u.role === "officer").length,
    driver: users.filter((u) => u.role === "driver").length,
    active: users.filter((u) => u.is_active).length,
    inactive: users.filter((u) => !u.is_active).length,
  };

  return NextResponse.json({
    success: true,
    users,
    stats,
    currentAdminId: auth.adminUser.id,
    city: {
      id: cityId,
      name: cityName,
    },
  });
}

/**
 * POST /api/admin/users
 * Membuat akun pengguna baru (HANYA role officer atau driver).
 * Pembuatan akun admin atau superadmin ditolak dengan tegas.
 */
export async function POST(request: Request) {
  const auth = await verifyAdminApi();
  if (!auth.authorized || !auth.adminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format request body tidak valid." },
      { status: 400 }
    );
  }

  const { full_name, email, password, phone, role, organization_unit, is_active } = body;

  // Validasi Nama
  if (!full_name || typeof full_name !== "string" || full_name.trim().length < 2) {
    return NextResponse.json(
      { error: "Nama lengkap wajib diisi minimal 2 karakter." },
      { status: 400 }
    );
  }

  // Validasi Email
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
    return NextResponse.json(
      { error: "Alamat email tidak valid." },
      { status: 400 }
    );
  }

  // Validasi Password
  if (!password || typeof password !== "string" || password.length < 6) {
    return NextResponse.json(
      { error: "Password awal wajib diisi minimal 6 karakter." },
      { status: 400 }
    );
  }

  // Validasi Nomor Telepon
  if (!phone || typeof phone !== "string" || phone.trim().length < 8) {
    return NextResponse.json(
      { error: "Nomor telepon wajib diisi minimal 8 digit." },
      { status: 400 }
    );
  }

  // Validasi Role Wajib: Administrator hanya berwenang membuat akun Petugas atau Pengemudi
  if (role !== "officer" && role !== "driver") {
    return NextResponse.json(
      { error: "Role pengguna tidak valid. Anda hanya dapat membuat akun Petugas atau Pengemudi." },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = full_name.trim();
  const cleanPhone = phone.trim();
  const cleanOrgUnit =
    typeof organization_unit === "string" && organization_unit.trim()
      ? organization_unit.trim()
      : null;
  const cleanIsActive = typeof is_active === "boolean" ? is_active : true;

  // 1. Buat akun di Supabase Auth Admin
  const { data: newAuthData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password: password,
      email_confirm: true,
      user_metadata: {
        full_name: cleanName,
        phone: cleanPhone,
      },
    });

  if (authError || !newAuthData.user) {
    const errorMsg =
      authError?.message?.includes("already registered") ||
      authError?.message?.includes("already been registered")
        ? "Email ini sudah terdaftar di sistem. Gunakan email lain."
        : authError?.message || "Gagal membuat akun autentikasi.";

    return NextResponse.json({ error: errorMsg }, { status: 400 });
  }

  const newUserId = newAuthData.user.id;

  // 2. Masukkan ke tabel profiles
  // Kunci city_id dari server (lingkup admin), abaikan input apapun dari browser!
  const { data: newProfile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .insert({
      id: newUserId,
      full_name: cleanName,
      phone: cleanPhone,
      role: role,
      city_id: auth.cityId,
      is_active: cleanIsActive,
      created_by: auth.adminUser.id,
      organization_unit: cleanOrgUnit,
    })
    .select()
    .single();

  // 3. Rollback keamanan jika pembuatan profil gagal
  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(newUserId);

    return NextResponse.json(
      {
        error: `Gagal membuat profil database: ${profileError.message}. Akun auth telah dibatalkan secara aman.`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      message: `Akun ${role === "officer" ? "Petugas" : "Pengemudi"} berhasil dibuat.`,
      user: {
        ...newProfile,
        email: cleanEmail,
      },
    },
    { status: 201 }
  );
}
