import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profile, UserRole } from "@/types/database";

/**
 * GET /api/superadmin/users/[id]
 * Mengambil detail profil satu pengguna untuk halaman edit Superadmin, beserta daftar kota aktif.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id: targetUserId } = await context.params;
  if (!targetUserId) {
    return NextResponse.json(
      { error: "ID pengguna tidak valid." },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();

  const { data: targetProfile, error: targetError } = await supabaseAdmin
    .from("profiles")
    .select("id, full_name, phone, role, city_id, is_active, created_by, created_at, updated_at, organization_unit")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetError || !targetProfile) {
    return NextResponse.json(
      { error: "Pengguna yang dituju tidak ditemukan." },
      { status: 404 }
    );
  }

  if (targetProfile.role === "superadmin" || targetUserId === auth.superadminUser.id) {
    return NextResponse.json(
      {
        error: "Akun Superadmin tidak dapat dikelola melalui antarmuka ini.",
      },
      { status: 403 }
    );
  }

  const { data: authUserData } = await supabaseAdmin.auth.admin.getUserById(targetUserId);

  // Ambil daftar kota untuk pilihan pemindahan kota (aktif di atas)
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  const cities = citiesData ?? [];

  return NextResponse.json({
    success: true,
    user: {
      ...targetProfile,
      email: authUserData?.user?.email || "-",
      last_sign_in_at: authUserData?.user?.last_sign_in_at ?? null,
    },
    cities,
  });
}

/**
 * PATCH /api/superadmin/users/[id]
 * Mengedit akun pengguna operasional (admin, officer, driver) lintas kota
 * atau mengubah status aktif/nonaktif.
 *
 * Aturan Ketat:
 * 1. Superadmin tidak dapat menonaktifkan atau mengedit akun superadmin sendiri melalui aplikasi.
 * 2. Pengubahan role akun menjadi superadmin dilarang keras.
 * 3. Superadmin dapat memindahkan kota penugasan pengguna atau mengubah role operasionalnya.
 * 4. Pengemudi (driver) yang memiliki tugas distribusi aktif (dijadwalkan/proses)
 *    tidak dapat dinonaktifkan atau diubah rolenya.
 * 5. Pengubahan kota pada pengguna yang telah memiliki riwayat distribusi ditolak
 *    oleh trigger database integritas referensial.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id: targetUserId } = await context.params;
  if (!targetUserId) {
    return NextResponse.json(
      { error: "ID pengguna tidak valid." },
      { status: 400 }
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

  const supabaseAdmin = createAdminClient();

  // 1. Ambil data profil target pengguna
  const { data: targetProfile, error: targetError } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", targetUserId)
    .maybeSingle();

  if (targetError || !targetProfile) {
    return NextResponse.json(
      { error: "Pengguna yang dituju tidak ditemukan." },
      { status: 404 }
    );
  }

  // 2. Proteksi Superadmin:
  // Superadmin tidak dapat mengubah role atau menonaktifkan dirinya sendiri via aplikasi
  if (targetProfile.role === "superadmin" || targetUserId === auth.superadminUser.id) {
    return NextResponse.json(
      {
        error:
          "Akun Superadmin tidak dapat dikelola, diubah statusnya, atau dinonaktifkan melalui antarmuka ini.",
      },
      { status: 403 }
    );
  }

  // 3. Larangan mutlak: tidak boleh menaikkan role menjadi superadmin
  if (body.role === "superadmin") {
    return NextResponse.json(
      {
        error:
          "Pengubahan role menjadi Superadmin dilarang. Hanya boleh ada satu Superadmin di database.",
      },
      { status: 403 }
    );
  }

  // 4. Validasi role target: hanya akun operasional (admin, officer, driver)
  const OPERATIONAL_ROLES = ["admin", "officer", "driver"];
  if (!OPERATIONAL_ROLES.includes(targetProfile.role)) {
    return NextResponse.json(
      {
        error: "Akun ini berada di luar cakupan manajemen pengguna operasional.",
      },
      { status: 403 }
    );
  }

  const updatePayload: Partial<Profile> = {
    updated_at: new Date().toISOString(),
  };

  // 5. Perubahan Status Aktif/Nonaktif (is_active)
  if (body.is_active !== undefined) {
    const newIsActive = Boolean(body.is_active);

    // Proteksi Driver: jika dinonaktifkan, periksa apakah masih memiliki distribusi aktif
    if (targetProfile.role === "driver" && !newIsActive) {
      const { data: activeDists, error: activeDistError } = await supabaseAdmin
        .from("distributions")
        .select("id")
        .eq("driver_id", targetUserId)
        .in("status", ["dijadwalkan", "proses"])
        .limit(1);

      if (!activeDistError && activeDists && activeDists.length > 0) {
        return NextResponse.json(
          {
            error:
              "Akun pengemudi tidak dapat dinonaktifkan selama masih memiliki tugas distribusi aktif (berstatus dijadwalkan atau proses). Selesaikan atau batalkan tugas distribusi terlebih dahulu.",
          },
          { status: 400 }
        );
      }
    }

    // Jika ini adalah request toggle cepat (hanya is_active tanpa perubahan data profil lain)
    const isToggleOnly =
      body.full_name === undefined &&
      body.phone === undefined &&
      body.email === undefined &&
      body.city_id === undefined &&
      body.role === undefined &&
      body.organization_unit === undefined;

    if (isToggleOnly) {
      const { data: updatedProfile, error: updateStatusError } = await supabaseAdmin
        .from("profiles")
        .update({
          is_active: newIsActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", targetUserId)
        .select()
        .single();

      if (updateStatusError) {
        return NextResponse.json(
          { error: `Gagal memperbarui status akun: ${updateStatusError.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Akun ${targetProfile.full_name || "pengguna"} berhasil ${
          newIsActive ? "diaktifkan" : "dinonaktifkan"
        }.`,
        user: updatedProfile,
      });
    }

    // Jika bagian dari form edit lengkap, masukkan ke payload bersama field lainnya
    updatePayload.is_active = newIsActive;
  }

  // 6. Perubahan data profil (nama, telepon, kota, role, email, organization_unit)
  const { full_name, email, phone, city_id, role, organization_unit } = body;

  if (full_name !== undefined) {
    if (typeof full_name !== "string" || full_name.trim().length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap minimal 2 karakter." },
        { status: 400 }
      );
    }
    updatePayload.full_name = full_name.trim();
  }

  if (phone !== undefined) {
    if (typeof phone !== "string" || phone.trim().length < 8) {
      return NextResponse.json(
        { error: "Nomor telepon minimal 8 digit." },
        { status: 400 }
      );
    }
    updatePayload.phone = phone.trim();
  }

  // Penanganan Unit / Instansi jika dikirim
  if (organization_unit !== undefined) {
    updatePayload.organization_unit =
      typeof organization_unit === "string" && organization_unit.trim()
        ? organization_unit.trim()
        : null;
  }

  // Validasi pengubahan role
  if (role !== undefined) {
    if (!OPERATIONAL_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Role pengguna tidak valid. Pilih antara admin, officer, atau driver." },
        { status: 400 }
      );
    }

    // Jika driver diubah rolenya, periksa apakah masih ada distribusi aktif
    if (targetProfile.role === "driver" && role !== "driver") {
      const { data: activeDists } = await supabaseAdmin
        .from("distributions")
        .select("id")
        .eq("driver_id", targetUserId)
        .in("status", ["dijadwalkan", "proses"])
        .limit(1);

      if (activeDists && activeDists.length > 0) {
        return NextResponse.json(
          {
            error:
              "Role pengemudi tidak dapat diubah selama masih memiliki tugas distribusi aktif (berstatus dijadwalkan atau proses).",
          },
          { status: 400 }
        );
      }
    }

    updatePayload.role = role as UserRole;
  }

  // Validasi pemindahan kota operasional
  if (city_id !== undefined) {
    // Validasi keberadaan dan status aktif kota tujuan
    const { data: cityData, error: cityError } = await supabaseAdmin
      .from("cities")
      .select("id, name, is_active, deleted_at")
      .eq("id", city_id)
      .maybeSingle();

    if (cityError || !cityData) {
      return NextResponse.json(
        { error: "Kota yang dipilih tidak ditemukan dalam sistem." },
        { status: 400 }
      );
    }

    if (!cityData.is_active || cityData.deleted_at !== null) {
      return NextResponse.json(
        {
          error: `Kota ${cityData.name} saat ini berstatus nonaktif atau sudah dihapus. Pemindahan penugasan hanya diizinkan ke kota yang berstatus aktif.`,
        },
        { status: 400 }
      );
    }

    // Periksa riwayat distribusi driver jika kota berubah
    if (targetProfile.city_id && targetProfile.city_id !== city_id && targetProfile.role === "driver") {
      const { data: refDists } = await supabaseAdmin
        .from("distributions")
        .select("id")
        .eq("driver_id", targetUserId)
        .limit(1);

      if (refDists && refDists.length > 0) {
        return NextResponse.json(
          {
            error:
              "Perubahan kota ditolak: pengemudi sudah digunakan dalam riwayat distribusi pada kota asal. Buat akun pengemudi baru di kota tujuan agar riwayat tetap konsisten.",
          },
          { status: 400 }
        );
      }
    }

    updatePayload.city_id = city_id;
  }

  const { data: updatedProfile, error: updateProfileError } =
    await supabaseAdmin
      .from("profiles")
      .update(updatePayload)
      .eq("id", targetUserId)
      .select()
      .single();

  if (updateProfileError) {
    return NextResponse.json(
      { error: `Gagal memperbarui profil: ${updateProfileError.message}` },
      { status: 500 }
    );
  }

  // 7. Update Email di Supabase Auth Admin jika dikirim
  let updatedEmail = email;
  if (email && typeof email === "string") {
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return NextResponse.json(
        { error: "Format email baru tidak valid." },
        { status: 400 }
      );
    }

    const { data: authUpdateData, error: authUpdateError } =
      await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
        email: cleanEmail,
        email_confirm: true,
        user_metadata: {
          full_name: updatePayload.full_name || targetProfile.full_name,
          phone: updatePayload.phone || targetProfile.phone,
        },
      });

    if (authUpdateError) {
      return NextResponse.json(
        {
          error: `Profil berhasil diperbarui, namun email autentikasi gagal diubah: ${authUpdateError.message}`,
          user: updatedProfile,
        },
        { status: 400 }
      );
    }

    updatedEmail = authUpdateData.user.email;
  }

  return NextResponse.json({
    success: true,
    message: "Data pengguna berhasil diperbarui.",
    user: {
      ...updatedProfile,
      email: updatedEmail,
    },
  });
}
