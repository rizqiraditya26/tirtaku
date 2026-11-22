import { NextResponse } from "next/server";
import { verifyAdminApi } from "@/lib/auth/verifyAdminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profile } from "@/types/database";

/**
 * GET /api/admin/users/[id]
 * Mengambil detail profil satu pengguna untuk halaman edit Administrator.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminApi();
  if (!auth.authorized || !auth.adminUser) {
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

  if (targetProfile.role === "superadmin") {
    return NextResponse.json(
      { error: "Pengguna yang dituju tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!targetProfile.city_id || targetProfile.city_id !== auth.cityId) {
    return NextResponse.json(
      {
        error: "Akses ditolak. Pengguna berada di luar wilayah operasional kota Anda.",
      },
      { status: 403 }
    );
  }

  // Jika target adalah admin lain (bukan diri sendiri), tolak pengeditan
  if (targetProfile.role === "admin" && targetUserId !== auth.adminUser.id) {
    return NextResponse.json(
      {
        error: "Sesama Administrator tidak dapat saling mengedit.",
      },
      { status: 403 }
    );
  }

  const { data: authUserData } = await supabaseAdmin.auth.admin.getUserById(targetUserId);

  let cityName = "Kota Semarang";
  if (targetProfile.city_id) {
    const { data: cityData } = await supabaseAdmin
      .from("cities")
      .select("name")
      .eq("id", targetProfile.city_id)
      .maybeSingle();
    if (cityData?.name) {
      cityName = cityData.name;
    }
  }

  return NextResponse.json({
    success: true,
    user: {
      ...targetProfile,
      email: authUserData?.user?.email || "-",
      city_name: cityName,
      last_sign_in_at: authUserData?.user?.last_sign_in_at ?? null,
    },
    currentAdminId: auth.adminUser.id,
  });
}

/**
 * PATCH /api/admin/users/[id]
 * Mengedit profil pengguna (nama, telepon, email) atau mengubah status aktif/nonaktif.
 *
 * Aturan Ketat:
 * 1. Akun superadmin tidak dapat diakses atau diubah melalui endpoint ini.
 * 2. Sesama admin tidak dapat saling mengedit atau menonaktifkan akun admin lain.
 * 3. Admin tidak dapat menonaktifkan akunnya sendiri yang sedang aktif.
 * 4. Administrator TIDAK DAPAT mengubah role pengguna (role locked; hanya Superadmin).
 * 5. Administrator TIDAK DAPAT memindahkan kota penugasan pengguna.
 * 6. Hanya officer dan driver di wilayah kota yang sama yang dapat diedit/dinonaktifkan.
 * 7. Driver yang memiliki distribusi aktif (dijadwalkan/proses) tidak dapat dinonaktifkan.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAdminApi();
  if (!auth.authorized || !auth.adminUser) {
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

  // 2. Proteksi Superadmin: Superadmin tidak boleh disentuh oleh endpoint admin biasa
  if (targetProfile.role === "superadmin") {
    return NextResponse.json(
      { error: "Pengguna yang dituju tidak ditemukan." },
      { status: 404 }
    );
  }

  // 3. Validasi ketat kepemilikan kota target:
  // Tolak jika target city_id bernilai NULL atau tidak sama dengan kota operasional admin
  if (!targetProfile.city_id || targetProfile.city_id !== auth.cityId) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak. Pengguna yang dituju tidak memiliki penugasan kota atau berada di luar wilayah operasional kota Anda.",
      },
      { status: 403 }
    );
  }

  // 4. Pembatasan profil target yang boleh dikelola:
  // Administrator HANYA dapat mengelola akun Petugas (officer) atau Pengemudi (driver)
  // (atau profil pribadinya sendiri). Sesama Administrator dilarang saling mengedit.
  if (targetProfile.role !== "officer" && targetProfile.role !== "driver") {
    if (targetUserId !== auth.adminUser.id) {
      return NextResponse.json(
        {
          error:
            "Akses ditolak. Administrator hanya berwenang mengelola pengguna dengan role Petugas (Officer) atau Pengemudi (Driver).",
        },
        { status: 403 }
      );
    }
  }

  // 5. Penolakan Keras Mutasi Role dan Kota oleh Admin:
  // Role dan kota pengguna dikunci dan bersifat tetap.
  if (body.role !== undefined && body.role !== targetProfile.role) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak. Role akun pengguna telah ditetapkan dan tidak dapat diubah.",
      },
      { status: 403 }
    );
  }

  if (body.city_id !== undefined && body.city_id !== targetProfile.city_id) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak. Wilayah operasional pengguna telah ditetapkan dan tidak dapat dipindahkan.",
      },
      { status: 403 }
    );
  }

  const updatePayload: Partial<Profile> = {
    updated_at: new Date().toISOString(),
  };

  // 6. Penanganan perubahan status aktif/nonaktif (is_active)
  if (body.is_active !== undefined) {
    const newIsActive = Boolean(body.is_active);

    // Larangan: Admin tidak boleh menonaktifkan akunnya sendiri yang sedang digunakan
    if (targetUserId === auth.adminUser.id && !newIsActive) {
      return NextResponse.json(
        { error: "Anda tidak dapat menonaktifkan akun Administrator yang sedang digunakan." },
        { status: 400 }
      );
    }

    // Larangan: Akun admin tidak boleh dinonaktifkan oleh sesama admin
    if (targetProfile.role === "admin" && targetUserId !== auth.adminUser.id) {
      return NextResponse.json(
        {
          error:
            "Akses ditolak. Status akun Administrator tidak dapat diubah melalui antarmuka ini.",
        },
        { status: 403 }
      );
    }

    // Proteksi Pengemudi: Tidak boleh dinonaktifkan jika masih memiliki distribusi aktif
    if (targetProfile.role === "driver" && !newIsActive) {
      const { data: activeDists, error: distError } = await supabaseAdmin
        .from("distributions")
        .select("id")
        .eq("driver_id", targetUserId)
        .in("status", ["dijadwalkan", "proses"])
        .limit(1);

      if (!distError && activeDists && activeDists.length > 0) {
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
        message: `Akun berhasil ${newIsActive ? "diaktifkan" : "dinonaktifkan"}.`,
        user: updatedProfile,
      });
    }

    // Jika bagian dari form edit lengkap, masukkan ke payload bersama field lainnya
    updatePayload.is_active = newIsActive;
  }

  // 7. Penanganan edit data informasi pengguna (nama, email, phone, organization_unit)
  const { full_name, email, phone, organization_unit } = body;

  // Validasi Nama Lengkap jika dikirim
  if (full_name !== undefined) {
    if (typeof full_name !== "string" || full_name.trim().length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap minimal 2 karakter." },
        { status: 400 }
      );
    }
    updatePayload.full_name = full_name.trim();
  }

  // Validasi Nomor Telepon jika dikirim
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

  // Update profil di tabel database profiles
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

  // 8. Update Email di Supabase Auth Admin jika ada perubahan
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
