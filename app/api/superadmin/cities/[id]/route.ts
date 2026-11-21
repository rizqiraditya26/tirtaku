import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/superadmin/cities/[id]
 * Mengambil detail satu kota.
 */
export async function GET(request: Request, { params }: RouteParams) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await params;
  const supabaseAdmin = createAdminClient();

  const { data: city, error } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
    .eq("id", id)
    .maybeSingle();

  if (error || !city) {
    // Fallback jika deleted_at belum ada di DB
    const fallback = await supabaseAdmin
      .from("cities")
      .select("id, name, province, is_active, latitude, longitude, created_at, updated_at")
      .eq("id", id)
      .maybeSingle();

    if (fallback.error || !fallback.data) {
      return NextResponse.json(
        { error: "Data kota tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true, city: { ...fallback.data, deleted_at: null } });
  }

  return NextResponse.json({ success: true, city });
}

/**
 * PATCH /api/superadmin/cities/[id]
 * Memperbarui data kota, status aktif/nonaktif, atau pemulihan (restore).
 * Aturan penting:
 * - Kota yang berstatus terhapus tidak dapat diedit sebelum dipulihkan.
 * - Pemulihan (action = 'restore') mengembalikan deleted_at = NULL dan is_active = false.
 * - Jika is_active diubah menjadi false, tolak jika kota masih memiliki distribusi aktif.
 */
export async function PATCH(request: Request, { params }: RouteParams) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload request tidak valid (bukan JSON)." },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();

  // 1. Periksa keberadaan kota saat ini
  let currentCity: {
    id: string;
    name: string;
    province: string | null;
    is_active: boolean;
    deleted_at?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null = null;

  const { data: queryCity, error: findError } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at, latitude, longitude")
    .eq("id", id)
    .maybeSingle();

  if (findError) {
    // Fallback jika deleted_at belum ada di DB
    const fallback = await supabaseAdmin
      .from("cities")
      .select("id, name, province, is_active, latitude, longitude")
      .eq("id", id)
      .maybeSingle();

    if (fallback.error || !fallback.data) {
      return NextResponse.json(
        { error: "Data kota tidak ditemukan." },
        { status: 404 }
      );
    }
    currentCity = { ...fallback.data, deleted_at: null };
  } else {
    currentCity = queryCity;
  }

  if (!currentCity) {
    return NextResponse.json(
      { error: "Data kota tidak ditemukan." },
      { status: 404 }
    );
  }

  // 2. Tindakan Khusus: Pemulihan Kota Terhapus (Restore)
  if (body.action === "restore") {
    if (!currentCity.deleted_at) {
      return NextResponse.json(
        { error: "Kota ini tidak sedang dalam status terhapus." },
        { status: 400 }
      );
    }

    const restorePayload = {
      deleted_at: null,
      is_active: false, // Aturan: wajib berstatus nonaktif saat dipulihkan
      updated_at: new Date().toISOString(),
    };

    const { data: restoredCity, error: restoreError } = await supabaseAdmin
      .from("cities")
      .update(restorePayload)
      .eq("id", id)
      .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
      .single();

    if (restoreError || !restoredCity) {
      return NextResponse.json(
        { error: `Gagal memulihkan kota: ${restoreError?.message || "Unknown error"}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      city: restoredCity,
      message: `Wilayah ${restoredCity.name} berhasil dipulihkan. Status wilayah saat ini adalah Nonaktif. Silakan aktifkan kembali jika operasional sudah siap.`,
    });
  }

  // 3. Larangan Pengeditan Kota Terhapus
  if (currentCity.deleted_at) {
    return NextResponse.json(
      {
        error: `Kota ${currentCity.name} sedang berstatus terhapus dan tidak dapat diubah datanya. Pulihkan kota terlebih dahulu sebelum melakukan pengeditan.`,
      },
      { status: 400 }
    );
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  // 4. Pembaruan Nama Kota (opsional)
  if (body.name !== undefined) {
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    if (!cleanName || cleanName.length < 3) {
      return NextResponse.json(
        { error: "Nama wilayah kota/kabupaten minimal 3 karakter." },
        { status: 400 }
      );
    }

    // Cek duplikasi jika nama berubah
    if (cleanName.toLowerCase() !== currentCity.name.toLowerCase()) {
      const { data: duplicate } = await supabaseAdmin
        .from("cities")
        .select("id, name")
        .ilike("name", cleanName)
        .neq("id", id)
        .maybeSingle();

      if (duplicate) {
        return NextResponse.json(
          { error: `Nama kota "${cleanName}" sudah digunakan oleh kota lain.` },
          { status: 400 }
        );
      }
    }
    updatePayload.name = cleanName;
  }

  // 5. Pembaruan Provinsi (kolom 'province' NOT NULL pada skema database)
  if (body.province !== undefined) {
    const cleanProvince = typeof body.province === "string" ? body.province.trim() : "";
    if (!cleanProvince || cleanProvince.length < 2) {
      return NextResponse.json(
        { error: "Nama provinsi wajib diisi minimal 2 karakter." },
        { status: 400 }
      );
    }
    updatePayload.province = cleanProvince;
  }

  // 6. Pembaruan Koordinat (Wajib Berpasangan)
  if (body.latitude !== undefined || body.longitude !== undefined) {
    const lat = body.latitude !== undefined ? body.latitude : currentCity.latitude;
    const lng = body.longitude !== undefined ? body.longitude : currentCity.longitude;

    const hasLat = lat !== undefined && lat !== null && lat !== "";
    const hasLng = lng !== undefined && lng !== null && lng !== "";

    if ((hasLat && !hasLng) || (!hasLat && hasLng)) {
      return NextResponse.json(
        {
          error: "Koordinat latitude dan longitude wajib diisi berpasangan atau keduanya dikosongkan.",
        },
        { status: 400 }
      );
    }

    if (hasLat && hasLng) {
      const parsedLat = Number(lat);
      const parsedLng = Number(lng);

      if (isNaN(parsedLat) || isNaN(parsedLng)) {
        return NextResponse.json(
          { error: "Koordinat harus berupa angka desimal yang valid." },
          { status: 400 }
        );
      }

      if (parsedLat < -11.5 || parsedLat > 6.5) {
        return NextResponse.json(
          { error: "Latitude di luar wilayah Indonesia (-11.5 s/d 6.5)." },
          { status: 400 }
        );
      }

      if (parsedLng < 94.5 || parsedLng > 141.5) {
        return NextResponse.json(
          { error: "Longitude di luar wilayah Indonesia (94.5 s/d 141.5)." },
          { status: 400 }
        );
      }

      updatePayload.latitude = parsedLat;
      updatePayload.longitude = parsedLng;
    } else {
      updatePayload.latitude = null;
      updatePayload.longitude = null;
    }
  }

  // 7. Pembaruan Status Aktif / Nonaktif
  if (body.is_active !== undefined) {
    const targetStatus = Boolean(body.is_active);

    // KETENTUAN KHUSUS (task.md §Tahap 3 & trigger database):
    // Jika kota aktif hendak dinonaktifkan, periksa apakah masih ada distribusi aktif ('dijadwalkan' / 'proses')
    if (currentCity.is_active && !targetStatus) {
      try {
        const { data: activeDistributions } = await supabaseAdmin
          .from("distributions")
          .select("id, target_name, status")
          .eq("city_id", id)
          .in("status", ["dijadwalkan", "proses"])
          .limit(5);

        if (activeDistributions && activeDistributions.length > 0) {
          return NextResponse.json(
            {
              error:
                "Kota tidak dapat dinonaktifkan selama masih memiliki misi distribusi air aktif (berstatus dijadwalkan atau dalam proses). Selesaikan atau batalkan seluruh distribusi terlebih dahulu.",
              activeDistributionsCount: activeDistributions.length,
            },
            { status: 400 }
          );
        }
      } catch {
        // Jika tabel distributions belum ada, lanjutkan ke update
      }
    }

    updatePayload.is_active = targetStatus;
  }

  // 8. Jalankan Update di Database
  const { data: updatedCity, error: updateError } = await supabaseAdmin
    .from("cities")
    .update(updatePayload)
    .eq("id", id)
    .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
    .single();

  if (updateError) {
    return NextResponse.json(
      { error: `Gagal memperbarui data kota: ${updateError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    city: updatedCity,
    message: `Data ${updatedCity.name} berhasil diperbarui.`,
  });
}

/**
 * DELETE /api/superadmin/cities/[id]
 * Melakukan Soft Delete pada data kota (menandai is_active = false, deleted_at = now()).
 * Tidak ada penghapusan fisik dari database.
 * Ditolak jika kota masih memiliki distribusi aktif.
 */
export async function DELETE(request: Request, { params }: RouteParams) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await params;
  const supabaseAdmin = createAdminClient();

  // 1. Periksa keberadaan kota saat ini
  let currentCity: {
    id: string;
    name: string;
    is_active: boolean;
    deleted_at?: string | null;
  } | null = null;

  const { data: queryCity, error: findError } = await supabaseAdmin
    .from("cities")
    .select("id, name, is_active, deleted_at")
    .eq("id", id)
    .maybeSingle();

  if (findError) {
    // Fallback jika deleted_at belum ada di DB
    const fallback = await supabaseAdmin
      .from("cities")
      .select("id, name, is_active")
      .eq("id", id)
      .maybeSingle();

    if (fallback.error || !fallback.data) {
      return NextResponse.json(
        { error: "Data kota tidak ditemukan." },
        { status: 404 }
      );
    }
    currentCity = { ...fallback.data, deleted_at: null };
  } else {
    currentCity = queryCity;
  }

  if (!currentCity) {
    return NextResponse.json(
      { error: "Data kota tidak ditemukan." },
      { status: 404 }
    );
  }

  // 2. Periksa apakah sudah dalam status terhapus
  if (currentCity.deleted_at) {
    return NextResponse.json(
      { error: `Wilayah ${currentCity.name} sudah berada dalam status terhapus.` },
      { status: 400 }
    );
  }

  // 3. Periksa apakah masih ada distribusi aktif (dijadwalkan atau proses)
  try {
    const { data: activeDistributions } = await supabaseAdmin
      .from("distributions")
      .select("id, target_name, status")
      .eq("city_id", id)
      .in("status", ["dijadwalkan", "proses"])
      .limit(5);

    if (activeDistributions && activeDistributions.length > 0) {
      return NextResponse.json(
        {
          error: `Kota ${currentCity.name} tidak dapat dihapus selama masih memiliki ${activeDistributions.length} distribusi air aktif (dijadwalkan atau dalam proses). Selesaikan atau batalkan distribusi terlebih dahulu.`,
          activeDistributionsCount: activeDistributions.length,
        },
        { status: 400 }
      );
    }
  } catch {
    // Tabel distributions belum siap
  }

  // 4. Eksekusi Soft Delete (is_active = false, deleted_at = now())
  const softDeletePayload: Record<string, unknown> = {
    is_active: false,
    deleted_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  let { data: deletedCity, error: deleteError } = await supabaseAdmin
    .from("cities")
    .update(softDeletePayload)
    .eq("id", id)
    .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
    .single();

  if (deleteError && deleteError.message.includes("deleted_at")) {
    // Fallback jika deleted_at belum ada di DB
    delete softDeletePayload.deleted_at;
    const fallback = await supabaseAdmin
      .from("cities")
      .update(softDeletePayload)
      .eq("id", id)
      .select("id, name, province, is_active, latitude, longitude, created_at, updated_at")
      .single();
    deletedCity = fallback.data ? { ...fallback.data, deleted_at: new Date().toISOString() } : null;
    deleteError = fallback.error;
  }

  if (deleteError || !deletedCity) {
    return NextResponse.json(
      { error: `Gagal menghapus kota: ${deleteError?.message || "Unknown error"}` },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    city: deletedCity,
    message: `Wilayah ${deletedCity.name} berhasil dihapus (soft delete). Catatan data historis operasional tetap tersimpan.`,
  });
}
