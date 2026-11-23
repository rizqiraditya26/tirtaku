import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  WaterSource,
  RawWaterSource,
  WaterSourceStatus,
  WaterSourceVerificationStatus,
} from "@/types/database";

const VALID_RAW_SOURCES: RawWaterSource[] = [
  "air_permukaan",
  "mata_air",
  "sumur_bor",
  "lainnya",
];
const VALID_STATUSES: WaterSourceStatus[] = [
  "belum_diketahui",
  "normal",
  "waspada",
  "kritis",
  "aman",
  "menunggu_verifikasi",
];

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/water-sources/[id]
 * Mengambil detail satu sumber air.
 */
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: rawSource, error: sourceError } = await supabaseAdmin
    .from("water_sources")
    .select(`
      id,
      city_id,
      name,
      raw_water_source,
      status,
      verification_status,
      deleted_at,
      capacity_liter,
      current_volume_liter,
      latitude,
      longitude,
      address,
      created_at,
      updated_at
    `)
    .eq("id", id)
    .maybeSingle();

  if (sourceError || !rawSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  // Verifikasi cakupan kota jika bukan superadmin
  if (!auth.isSuperadmin && rawSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: sumber air berada di luar wilayah kota Anda." },
      { status: 403 }
    );
  }

  // Ambil nama kota
  let cityName = "Kota Tidak Diketahui";
  const { data: cityData } = await supabaseAdmin
    .from("cities")
    .select("name")
    .eq("id", rawSource.city_id)
    .maybeSingle();

  if (cityData?.name) {
    cityName = cityData.name;
  }

  // Cek apakah sumber air saat ini sedang digunakan dalam distribusi aktif
  const { count: activeDistributionsCount } = await supabaseAdmin
    .from("distributions")
    .select("id", { count: "exact", head: true })
    .eq("water_source_id", id)
    .in("status", ["dijadwalkan", "proses"]);

  // Ambil ringkasan kondisi ketersediaan dari view water_source_availability_summary (Tahap 5A.3)
  const { data: rawSummary } = await supabaseAdmin
    .from("water_source_availability_summary")
    .select(`
      water_source_id,
      city_id,
      water_source_name,
      raw_water_source,
      verification_status,
      deleted_at,
      active_parameter_count,
      measured_parameter_count,
      latest_measured_at,
      overall_condition
    `)
    .eq("water_source_id", id)
    .maybeSingle();

  const availabilitySummary = rawSummary
    ? {
        ...rawSummary,
        active_parameter_count: Number(rawSummary.active_parameter_count || 0),
        measured_parameter_count: Number(rawSummary.measured_parameter_count || 0),
      }
    : null;

  // Kondisi ketersediaan fisik yang efektif:
  // Bila ada pembacaan aktif, kondisi ketersediaan otomatis menjadi status sumber air
  const effectiveStatus =
    availabilitySummary?.overall_condition && availabilitySummary.overall_condition !== "belum_diketahui"
      ? availabilitySummary.overall_condition
      : (rawSource.status || "belum_diketahui");

  // Sinkronkan ke database jika status fisik di tabel masih out-of-sync
  if (rawSource.status !== effectiveStatus) {
    await supabaseAdmin
      .from("water_sources")
      .update({ status: effectiveStatus })
      .eq("id", id);
  }

  const rawSourceRow = rawSource as Record<string, unknown>;
  const rawVal = (rawSourceRow.raw_water_source || rawSourceRow.type || "air_permukaan") as RawWaterSource;

  const waterSource: WaterSource = {
    id: rawSource.id,
    city_id: rawSource.city_id,
    city_name: cityName,
    name: rawSource.name,
    raw_water_source: rawVal,
    type: rawVal,
    status: effectiveStatus as WaterSourceStatus,
    verification_status: (rawSource.verification_status || "menunggu_verifikasi") as WaterSourceVerificationStatus,
    deleted_at: rawSource.deleted_at || null,
    capacity_liter:
      rawSource.capacity_liter !== null ? Number(rawSource.capacity_liter) : null,
    current_volume_liter:
      rawSource.current_volume_liter !== null
        ? Number(rawSource.current_volume_liter)
        : null,
    latitude: rawSource.latitude !== null ? Number(rawSource.latitude) : null,
    longitude: rawSource.longitude !== null ? Number(rawSource.longitude) : null,
    address: rawSource.address || null,
    created_at: rawSource.created_at,
    updated_at: rawSource.updated_at,
    availability_condition: availabilitySummary?.overall_condition || "belum_diketahui",
    active_parameter_count: availabilitySummary?.active_parameter_count || 0,
    measured_parameter_count: availabilitySummary?.measured_parameter_count || 0,
    latest_measured_at: availabilitySummary?.latest_measured_at || null,
  };

  return NextResponse.json({
    waterSource,
    availabilitySummary,
    hasActiveDistributions: (activeDistributionsCount || 0) > 0,
    activeDistributionsCount: activeDistributionsCount || 0,
  });
}

/**
 * PATCH /api/water-sources/[id]
 * Memperbarui data sumber air atau statusnya:
 * - Admin/Officer/Superadmin berhak mengubah data & status.
 * - Mutasi wilayah kota dilarang (trigger database mencegah perubahan city_id).
 * - Perubahan status ditolak jika masih digunakan dalam distribusi aktif.
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil data eksisting
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("water_sources")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan." },
      { status: 404 }
    );
  }

  // 2. Verifikasi cakupan kota
  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const updatePayload: Record<string, unknown> = {};

    // A. Pengubahan Status
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json(
          {
            error:
              "Status tidak valid. Pilihan yang tersedia: menunggu_verifikasi, aman, waspada, kritis.",
          },
          { status: 400 }
        );
      }
      updatePayload.status = body.status;
    }

    // B. Pengubahan Nama
    if (body.name !== undefined) {
      const trimmed = typeof body.name === "string" ? body.name.trim() : "";
      if (!trimmed || trimmed.length < 3) {
        return NextResponse.json(
          { error: "Nama sumber air wajib diisi minimal 3 karakter." },
          { status: 400 }
        );
      }
      updatePayload.name = trimmed;
    }

    // C. Pengubahan Asal Air Baku (raw_water_source)
    const rawWaterSourceInput = body.raw_water_source || body.type;
    if (rawWaterSourceInput !== undefined) {
      if (!VALID_RAW_SOURCES.includes(rawWaterSourceInput)) {
        return NextResponse.json(
          {
            error:
              "Asal air baku tidak valid. Pilihan: air_permukaan, mata_air, sumur_bor, lainnya.",
          },
          { status: 400 }
        );
      }
      updatePayload.raw_water_source = rawWaterSourceInput;
    }

    // D. Pengubahan Kapasitas & Volume Terkini
    const effCapacity =
      body.capacity_liter !== undefined
        ? body.capacity_liter === null || body.capacity_liter === ""
          ? null
          : Number(body.capacity_liter)
        : existing.capacity_liter !== null
        ? Number(existing.capacity_liter)
        : null;

    const effCurrentVolume =
      body.current_volume_liter !== undefined
        ? body.current_volume_liter === null || body.current_volume_liter === ""
          ? null
          : Number(body.current_volume_liter)
        : existing.current_volume_liter !== null
        ? Number(existing.current_volume_liter)
        : null;

    if (body.capacity_liter !== undefined) {
      if (effCapacity !== null && (isNaN(effCapacity) || effCapacity <= 0)) {
        return NextResponse.json(
          { error: "Kapasitas maksimum harus berupa angka lebih besar dari 0 liter." },
          { status: 400 }
        );
      }
      updatePayload.capacity_liter = effCapacity;
    }

    if (body.current_volume_liter !== undefined) {
      if (effCurrentVolume !== null && (isNaN(effCurrentVolume) || effCurrentVolume < 0)) {
        return NextResponse.json(
          { error: "Volume air terkini tidak boleh bernilai negatif." },
          { status: 400 }
        );
      }
      updatePayload.current_volume_liter = effCurrentVolume;
    }

    if (
      effCapacity !== null &&
      effCurrentVolume !== null &&
      effCurrentVolume > effCapacity
    ) {
      return NextResponse.json(
        {
          error: `Volume air terkini (${effCurrentVolume.toLocaleString()} L) tidak boleh melebihi kapasitas maksimum (${effCapacity.toLocaleString()} L).`,
        },
        { status: 400 }
      );
    }

    // E. Pengubahan Alamat
    if (body.address !== undefined) {
      updatePayload.address =
        typeof body.address === "string" ? body.address.trim() || null : null;
    }

    // F. Pengubahan Koordinat
    if (body.latitude !== undefined || body.longitude !== undefined) {
      const targetLat =
        body.latitude !== undefined
          ? body.latitude === null || body.latitude === ""
            ? null
            : Number(body.latitude)
          : existing.latitude !== null
          ? Number(existing.latitude)
          : null;

      const targetLong =
        body.longitude !== undefined
          ? body.longitude === null || body.longitude === ""
            ? null
            : Number(body.longitude)
          : existing.longitude !== null
          ? Number(existing.longitude)
          : null;

      const hasLat = targetLat !== null;
      const hasLong = targetLong !== null;

      if (hasLat !== hasLong) {
        return NextResponse.json(
          {
            error:
              "Koordinat Latitude dan Longitude harus diisi berpasangan atau keduanya dikosongkan.",
          },
          { status: 400 }
        );
      }

      if (hasLat && hasLong) {
        if (isNaN(targetLat!) || targetLat! < -90 || targetLat! > 90) {
          return NextResponse.json(
            { error: "Nilai Latitude harus berada di antara -90 dan 90 derajat." },
            { status: 400 }
          );
        }
        if (isNaN(targetLong!) || targetLong! < -180 || targetLong! > 180) {
          return NextResponse.json(
            { error: "Nilai Longitude harus berada di antara -180 dan 180 derajat." },
            { status: 400 }
          );
        }
        updatePayload.latitude = targetLat;
        updatePayload.longitude = targetLong;
      } else {
        updatePayload.latitude = null;
        updatePayload.longitude = null;
      }
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { message: "Tidak ada data yang diperbarui." },
        { status: 200 }
      );
    }

    updatePayload.updated_at = new Date().toISOString();

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("water_sources")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (updateError) {
      console.error("Gagal mengupdate sumber air:", updateError);

      // Tangkap pesan penolakan trigger perubahan status saat distribusi aktif
      if (
        updateError.message.includes("distribusi aktif") ||
        updateError.message.includes("protect_active_water_source_status")
      ) {
        return NextResponse.json(
          {
            error:
              "Status sumber air tidak dapat diubah selama masih digunakan distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.",
          },
          { status: 400 }
        );
      }

      if (updateError.message.includes("prevent_referenced_entity_city_change")) {
        return NextResponse.json(
          { error: "Wilayah kota sumber air tidak dapat diubah setelah dibuat." },
          { status: 400 }
        );
      }

      return NextResponse.json(
        { error: updateError.message || "Gagal memperbarui sumber air." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Sumber air berhasil diperbarui.",
      waterSource: updated,
    });
  } catch (err) {
    console.error("Error pada PATCH /api/water-sources/[id]:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memperbarui data." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/water-sources/[id]
 * Menghapus sumber air:
 * - Hanya diperbolehkan untuk Superadmin dan Admin.
 * - Petugas (Officer) TIDAK memiliki wewenang menghapus (ditolak 403).
 * - Sesuai constraint DB, foreign key distributions.water_source_id adalah ON DELETE SET NULL,
 *   sehingga riwayat distribusi tetap aman tersimpan.
 */
export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Petugas tidak memiliki hak menghapus
  if (auth.isOfficer) {
    return NextResponse.json(
      {
        error:
          "Petugas Lapangan tidak memiliki wewenang untuk menghapus sumber air. Hubungi Administrator.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil data eksisting
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, city_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan." },
      { status: 404 }
    );
  }

  // 2. Jika Admin, pastikan sumber air ada di kotanya
  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      {
        error:
          "Akses ditolak: Anda tidak dapat menghapus sumber air di luar wilayah kota Anda.",
      },
      { status: 403 }
    );
  }

  // 3. Lakukan Soft Delete
  const { error: deleteError } = await supabaseAdmin
    .from("water_sources")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);

  if (deleteError) {
    console.error("Gagal soft delete sumber air:", deleteError);
    if (deleteError.message.includes("distribusi aktif")) {
      return NextResponse.json(
        {
          error:
            "Sumber air tidak dapat dihapus selama masih digunakan dalam penugasan distribusi aktif. Selesaikan atau batalkan penugasan distribusi terlebih dahulu.",
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: deleteError.message || "Gagal menghapus sumber air." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: `Sumber air "${existing.name}" berhasil dihapus (soft delete). Data tersimpan aman dan hanya dapat dipulihkan oleh Superadmin.`,
  });
}
