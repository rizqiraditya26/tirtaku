import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserListItem, City, UserRole } from "@/types/database";

/**
 * Urutan hierarki role default:
 * Admin (1) -> Officer (2) -> Driver (3)
 */
const ROLE_SORT_ORDER: Record<string, number> = {
  admin: 1,
  officer: 2,
  driver: 3,
};

/**
 * GET /api/superadmin/users
 * Mengambil daftar seluruh akun operasional (admin, officer, driver) lintas kota.
 * Akun Superadmin sepenuhnya dikecualikan dari query, daftar, dan statistik.
 * Urutan default: Hierarki Role (Admin -> Officer -> Driver), sekunder created_at DESC.
 */
export async function GET() {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const supabaseAdmin = createAdminClient();

  // 1. Ambil seluruh data kota non-terhapus untuk pemetaan nama kota dan filter
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at")
    .is("deleted_at", null)
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  const cities: City[] = (citiesData ?? []).filter((c) => !c.deleted_at);
  const cityMap = new Map<string, string>();
  for (const c of cities) {
    cityMap.set(c.id, c.name);
  }
  const nonDeletedCityIds = new Set(cities.map((c) => c.id));

  // 2. Query seluruh akun operasional (admin, officer, driver)
  // - WAJIB kecualikan superadmin (.neq("role", "superadmin"))
  const { data: rawProfiles, error: profilesError } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, phone, role, city_id, is_active, created_by, created_at, updated_at, organization_unit")
    .neq("role", "superadmin")
    .order("created_at", { ascending: false });

  if (profilesError) {
    return NextResponse.json(
      { error: `Gagal mengambil data pengguna: ${profilesError.message}` },
      { status: 500 }
    );
  }

  // Filter pengaman ganda: pastikan tidak ada role superadmin DAN tidak berasal dari kota terhapus
  const profiles = (rawProfiles ?? []).filter(
    (p) => p.role !== "superadmin" && (!p.city_id || nonDeletedCityIds.has(p.city_id))
  );

  // 3. Ambil email dan waktu login terakhir dari Supabase Auth Admin
  const { data: authUsersData } = await supabaseAdmin.auth.admin.listUsers({
    perPage: 1000,
  });

  const emailMap = new Map<string, string>();
  const lastSignInMap = new Map<string, string | null>();
  if (authUsersData?.users) {
    for (const u of authUsersData.users) {
      emailMap.set(u.id, u.email ?? "");
      lastSignInMap.set(u.id, u.last_sign_in_at ?? null);
    }
  }

  // 4. Susun daftar UserListItem
  const users: UserListItem[] = profiles.map((p) => ({
    id: p.id,
    email: emailMap.get(p.id) || "-",
    full_name: p.full_name,
    phone: p.phone,
    role: p.role as UserRole,
    city_id: p.city_id,
    city_name: p.city_id ? cityMap.get(p.city_id) || "Kota Tidak Dikenal" : "Nasional",
    is_active: p.is_active,
    created_by: p.created_by,
    created_at: p.created_at,
    updated_at: p.updated_at,
    last_sign_in_at: lastSignInMap.get(p.id) ?? null,
    organization_unit: p.organization_unit ?? null,
  }));

  // 5. Urutkan pengguna secara default berdasarkan hierarki role: Admin -> Officer -> Driver
  // Sekunder: created_at terbaru
  users.sort((a, b) => {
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

  // 6. Statistik ringkasan akun operasional lintas kota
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
    cities,
    stats,
  });
}

/**
 * POST /api/superadmin/users
 * Membuat akun operasional baru (admin, officer, driver) untuk kota tertentu.
 * Pembuatan akun Superadmin kedua DILARANG KERAS di level API dan database.
 */
export async function POST(request: Request) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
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

  const { full_name, email, password, phone, city_id, role = "admin", organization_unit, is_active } = body;

  // Larangan Keras: Tidak boleh membuat Superadmin melalui aplikasi web!
  if (role === "superadmin") {
    return NextResponse.json(
      {
        error:
          "Pembuatan akun Superadmin dilarang melalui aplikasi web. Superadmin hanya boleh ada satu di tingkat database.",
      },
      { status: 403 }
    );
  }

  // Validasi Role Operasional
  const ALLOWED_ROLES: UserRole[] = ["admin", "officer", "driver"];
  if (!ALLOWED_ROLES.includes(role as UserRole)) {
    return NextResponse.json(
      {
        error: "Role pengguna tidak valid. Pilih antara Administrator, Petugas, atau Pengemudi.",
      },
      { status: 400 }
    );
  }

  const targetRole = role as UserRole;

  // Validasi Nama Lengkap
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

  // Validasi Kota Operasional
  if (!city_id || typeof city_id !== "string") {
    return NextResponse.json(
      { error: "Wilayah kota operasional wajib dipilih." },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();

  // Pastikan city_id valid, berstatus aktif, dan belum terhapus di tabel cities
  const { data: cityData, error: cityCheckError } = await supabaseAdmin
    .from("cities")
    .select("id, name, is_active, deleted_at")
    .eq("id", city_id)
    .maybeSingle();

  if (cityCheckError || !cityData) {
    return NextResponse.json(
      { error: "Kota yang dipilih tidak ditemukan dalam sistem." },
      { status: 400 }
    );
  }

  if (!cityData.is_active || cityData.deleted_at !== null) {
    return NextResponse.json(
      {
        error: `Kota ${cityData.name} saat ini berstatus nonaktif atau terhapus. Pembuatan akun hanya diizinkan untuk kota yang berstatus aktif.`,
      },
      { status: 400 }
    );
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = full_name.trim();
  const cleanPhone = phone.trim();
  const cleanOrgUnit =
    typeof organization_unit === "string" && organization_unit.trim()
      ? organization_unit.trim()
      : null;
  const cleanIsActive = typeof is_active === "boolean" ? is_active : true;

  // 1. Buat user di Supabase Auth Admin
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

  // 2. Masukkan ke tabel profiles dengan role target dan atribusi actor server
  const { data: newProfile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .insert({
      id: newUserId,
      full_name: cleanName,
      phone: cleanPhone,
      role: targetRole,
      city_id: city_id,
      is_active: cleanIsActive,
      created_by: auth.superadminUser.id,
      organization_unit: cleanOrgUnit,
    })
    .select()
    .single();

  // 3. Kompensasi aman / Rollback jika pembuatan profile database gagal
  if (profileError) {
    try {
      await supabaseAdmin.auth.admin.deleteUser(newUserId);
    } catch {
      // Kompensasi pembersihan auth record
    }
    return NextResponse.json(
      { error: `Gagal membuat profil database: ${profileError.message}` },
      { status: 500 }
    );
  }

  const roleLabelMap: Record<UserRole, string> = {
    superadmin: "Superadmin",
    admin: "Administrator",
    officer: "Petugas",
    driver: "Pengemudi",
  };

  return NextResponse.json(
    {
      success: true,
      message: `Akun ${roleLabelMap[targetRole]} untuk wilayah ${cityData.name} berhasil dibuat.`,
      user: {
        ...newProfile,
        email: cleanEmail,
        city_name: cityData.name,
      },
    },
    { status: 201 }
  );
}
