import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profile } from "@/types/database";

/**
 * PATCH /api/superadmin/users/[id]
 * Mengedit akun Administrator kota atau mengubah status aktif/nonaktif.
 *
 * Aturan Ketat:
 * 1. Superadmin tidak dapat menonaktifkan atau mengedit akun superadmin sendiri melalui aplikasi.
 * 2. Pengubahan role akun menjadi superadmin dilarang keras.
 * 3. Superadmin dapat memindahkan kota penugasan administrator atau mengubah status aktifnya.
 * 4. Perubahan status dan data hanya berlaku untuk target role admin.
 *    Officer dan driver ditolak sebelum update service_role.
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

  // 4. Validasi target sebelum update service_role.
  // Endpoint ini hanya mengubah akun Administrator, bukan officer atau driver.
  if (targetProfile.role !== "admin") {
    return NextResponse.json(
      {
        error:
          "Endpoint ini hanya dapat mengubah akun Administrator. Status Petugas atau Pengemudi tidak dapat diubah melalui endpoint ini.",
      },
      { status: 403 }
    );
  }

  // 5. Perubahan Status Aktif/Nonaktif
  if (body.is_active !== undefined) {
    const newIsActive = Boolean(body.is_active);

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
      message: `Akun Administrator berhasil ${
        newIsActive ? "diaktifkan" : "dinonaktifkan"
      }.`,
      user: updatedProfile,
    });
  }

  // 6. Perubahan data profil (nama, telepon, kota, email)
  const { full_name, email, phone, city_id } = body;
  const updatePayload: Partial<Profile> = {
    updated_at: new Date().toISOString(),
  };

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
          error: `Kota ${cityData.name} saat ini berstatus nonaktif atau sudah dihapus. Pemindahan Administrator hanya diizinkan ke kota yang berstatus aktif.`,
        },
        { status: 400 }
      );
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

  // 6. Update Email di Auth jika dikirim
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
          error: `Profil berhasil diperbarui, namun email auth gagal diperbarui: ${authUpdateError.message}`,
          user: updatedProfile,
        },
        { status: 400 }
      );
    }

    updatedEmail = authUpdateData.user.email;
  }

  return NextResponse.json({
    success: true,
    message: "Data Administrator berhasil diperbarui.",
    user: {
      ...updatedProfile,
      email: updatedEmail,
    },
  });
}
