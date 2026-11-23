import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import { MEASUREMENT_PARAMETERS_INFO, MEASUREMENT_UNITS_LABEL } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/water-sources/[id]/measurements
 * Mengambil daftar pembacaan/pengukuran terbaru untuk satu sumber air.
 * - Superadmin: seluruh kota
 * - Admin & Officer: hanya sumber air di kotanya sendiri
 * - Driver: DITOLAK (403)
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

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Sopir tidak memiliki akses ke data pengukuran." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Verifikasi keberadaan sumber air & batas kota
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, raw_water_source, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Ambil 20 pengukuran terbaru
  const { data: readings, error: readError } = await supabaseAdmin
    .from("water_source_readings")
    .select(`
      id,
      water_source_id,
      measurement_config_id,
      measured_value,
      availability_condition,
      measured_at,
      recorded_by,
      notes,
      created_at,
      config:water_source_measurement_configs (
        parameter,
        unit,
        threshold_direction,
        warning_threshold,
        critical_threshold
      ),
      recorder:profiles!recorded_by (
        full_name,
        role
      )
    `)
    .eq("water_source_id", id)
    .order("measured_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(20);

  if (readError) {
    console.error("Gagal mengambil data pengukuran:", readError);
    return NextResponse.json(
      { error: "Gagal mengambil data pengukuran sumber air." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    readings: readings || [],
  });
}

/**
 * POST /api/water-sources/[id]/measurements
 * Mencatat pengukuran manual sumber air (Tahap 5A.2).
 *
 * Aturan bisnis & batasan teknis:
 * 1. Hanya Superadmin, Admin, dan Officer yang diizinkan. Driver ditolak 403.
 * 2. Scope kota diverifikasi ketat (Admin & Officer hanya kota profilnya).
 * 3. Konfigurasi parameter wajib valid, sesuai sumber air, dan berstatus aktif (is_active = true).
 * 4. Nilai pengukuran (measured_value) harus berupa angka finite >= 0.
 * 5. Khusus parameter volume, tidak boleh melebihi kapasitas sumber air (bila kapasitas tercatat).
 * 6. recorded_by SELALU diambil dari auth.user.id di server (tidak menerima dari body browser).
 * 7. availability_condition dihitung otomatis oleh trigger database (process_manual_water_source_reading).
 * 8. current_volume_liter diperbarui otomatis oleh trigger database jika pembacaan adalah volume terbaru.
 * 9. water_sources.status operasional TIDAK diubah oleh pembacaan.
 */
export async function POST(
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

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Sopir tidak berwenang mencatat pengukuran sumber air." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil data sumber air & verifikasi hak akses wilayah
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, raw_water_source, city_id, capacity_liter, current_volume_liter, status, verification_status")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Parse & sanitasi payload request
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format payload request JSON tidak valid." },
      { status: 400 }
    );
  }

  const { measurement_config_id, measured_value, measured_at, notes } = body;

  // 3. Validasi parameter konfigurasi pengukuran
  if (!measurement_config_id || typeof measurement_config_id !== "string") {
    return NextResponse.json(
      { error: "Parameter pengukuran wajib dipilih." },
      { status: 400 }
    );
  }

  const { data: config, error: cfgError } = await supabaseAdmin
    .from("water_source_measurement_configs")
    .select(`
      id,
      water_source_id,
      parameter,
      unit,
      threshold_direction,
      warning_threshold,
      critical_threshold,
      is_active
    `)
    .eq("id", measurement_config_id)
    .maybeSingle();

  if (cfgError || !config) {
    return NextResponse.json(
      { error: "Konfigurasi parameter pengukuran tidak ditemukan." },
      { status: 400 }
    );
  }

  if (config.water_source_id !== id) {
    return NextResponse.json(
      { error: "Konfigurasi parameter pengukuran tidak sesuai dengan sumber air ini." },
      { status: 400 }
    );
  }

  if (!config.is_active) {
    const paramName =
      MEASUREMENT_PARAMETERS_INFO[config.parameter as keyof typeof MEASUREMENT_PARAMETERS_INFO]
        ?.label || config.parameter;
    return NextResponse.json(
      {
        error: `Parameter pengukuran "${paramName}" saat ini berstatus nonaktif. Aktifkan konfigurasi terlebih dahulu pada panel Konfigurasi Parameter sebelum mencatat pengukuran.`,
      },
      { status: 400 }
    );
  }

  // 4. Validasi nilai hasil pengukuran
  if (
    measured_value === null ||
    measured_value === undefined ||
    measured_value === ""
  ) {
    return NextResponse.json(
      { error: "Nilai hasil pengukuran wajib diisi." },
      { status: 400 }
    );
  }

  const numericVal = Number(measured_value);
  if (isNaN(numericVal) || !isFinite(numericVal) || numericVal < 0) {
    return NextResponse.json(
      { error: "Nilai hasil pengukuran harus berupa angka non-negatif (≥ 0) yang valid." },
      { status: 400 }
    );
  }

  // Khusus parameter volume: cek terhadap batas kapasitas sumber air
  if (
    config.parameter === "volume" &&
    waterSource.capacity_liter !== null &&
    waterSource.capacity_liter !== undefined
  ) {
    if (numericVal > waterSource.capacity_liter) {
      return NextResponse.json(
        {
          error: `Nilai volume hasil pengukuran (${numericVal.toLocaleString("id-ID")} liter) melebihi kapasitas maksimal sumber air (${waterSource.capacity_liter.toLocaleString("id-ID")} liter).`,
        },
        { status: 400 }
      );
    }
  }

  // 5. Validasi waktu pengukuran
  if (!measured_at || typeof measured_at !== "string") {
    return NextResponse.json(
      { error: "Waktu pengukuran wajib diisi." },
      { status: 400 }
    );
  }

  const parsedDate = new Date(measured_at);
  if (isNaN(parsedDate.getTime())) {
    return NextResponse.json(
      { error: "Format waktu pengukuran tidak valid." },
      { status: 400 }
    );
  }

  // Toleransi 10 menit untuk selisih jam lokal perangkat
  const maxFutureAllowed = Date.now() + 10 * 60 * 1000;
  if (parsedDate.getTime() > maxFutureAllowed) {
    return NextResponse.json(
      { error: "Waktu pengukuran tidak boleh mendahului waktu saat ini (di masa depan)." },
      { status: 400 }
    );
  }

  // Batas wajar pengukuran di masa lalu (tidak sebelum tahun 2020)
  const minPastAllowed = new Date("2020-01-01T00:00:00Z").getTime();
  if (parsedDate.getTime() < minPastAllowed) {
    return NextResponse.json(
      { error: "Waktu pengukuran terlalu lampau (tidak boleh sebelum tahun 2020)." },
      { status: 400 }
    );
  }

  // 6. Validasi catatan opsional
  let trimmedNotes: string | null = null;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== "string") {
      return NextResponse.json(
        { error: "Catatan tambahan harus berupa teks string." },
        { status: 400 }
      );
    }
    const clean = notes.trim();
    if (clean.length > 500) {
      return NextResponse.json(
        { error: "Catatan tambahan pengukuran maksimal 500 karakter." },
        { status: 400 }
      );
    }
    trimmedNotes = clean.length > 0 ? clean : null;
  }

  // 7. Simpan pengukuran manual ke database
  // Catatan: availability_condition dihitung otomatis oleh trigger database (process_manual_water_source_reading).
  // Catatan: current_volume_liter diperbarui otomatis oleh trigger database jika parameter volume.
  // Catatan: recorded_by SELALU dari sesi server terverifikasi.
  const { data: insertedReading, error: insertError } = await supabaseAdmin
    .from("water_source_readings")
    .insert({
      water_source_id: id,
      measurement_config_id: config.id,
      measured_value: numericVal,
      measured_at: parsedDate.toISOString(),
      recorded_by: auth.user.id,
      notes: trimmedNotes,
    })
    .select(`
      id,
      water_source_id,
      measurement_config_id,
      measured_value,
      availability_condition,
      measured_at,
      recorded_by,
      notes,
      created_at
    `)
    .single();

  if (insertError || !insertedReading) {
    console.error("Gagal menyimpan pengukuran manual:", insertError);
    return NextResponse.json(
      {
        error:
          insertError?.message ||
          "Gagal menyimpan data pengukuran manual ke dalam database.",
      },
      { status: 400 }
    );
  }

  // 8. Ambil data volume terbaru sumber air jika parameter yang diukur adalah volume
  let updatedCurrentVolume: number | null = waterSource.current_volume_liter;
  if (config.parameter === "volume") {
    const { data: updatedWs } = await supabaseAdmin
      .from("water_sources")
      .select("current_volume_liter")
      .eq("id", id)
      .maybeSingle();

    if (updatedWs) {
      updatedCurrentVolume = updatedWs.current_volume_liter;
    }
  }

  // 9. Sinkronkan kondisi fisik terbaru ke status sumber air
  const { data: latestSummary } = await supabaseAdmin
    .from("water_source_availability_summary")
    .select("overall_condition")
    .eq("water_source_id", id)
    .maybeSingle();

  if (
    latestSummary?.overall_condition &&
    latestSummary.overall_condition !== "belum_diketahui"
  ) {
    await supabaseAdmin
      .from("water_sources")
      .update({ status: latestSummary.overall_condition })
      .eq("id", id);
  }

  // 10. Langsung jadikan status verifikasi 'terverifikasi' setelah pengukuran berhasil dicatat
  await supabaseAdmin
    .from("water_sources")
    .update({
      verification_status: "terverifikasi",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  const paramInfo =
    MEASUREMENT_PARAMETERS_INFO[config.parameter as keyof typeof MEASUREMENT_PARAMETERS_INFO];
  const unitLabel =
    MEASUREMENT_UNITS_LABEL[config.unit as keyof typeof MEASUREMENT_UNITS_LABEL] ||
    config.unit;

  // Catat riwayat perubahan verifikasi ke tabel log
  if (waterSource.verification_status !== "terverifikasi") {
    await supabaseAdmin.from("water_source_status_history").insert({
      water_source_id: id,
      old_status: waterSource.verification_status || "menunggu_verifikasi",
      new_status: "terverifikasi",
      changed_by: auth.user.id,
      change_note: `Terverifikasi otomatis setelah pencatatan pengukuran manual (${paramInfo?.label || config.parameter}: ${numericVal} ${unitLabel}).`,
      changed_at: new Date().toISOString(),
    });
  }

  return NextResponse.json(
    {
      success: true,
      message: `Pengukuran manual parameter "${paramInfo?.label || config.parameter}" berhasil disimpan.`,
      reading: {
        ...insertedReading,
        parameter: config.parameter,
        unit: config.unit,
        parameter_name: paramInfo?.label || config.parameter,
        unit_label: unitLabel,
        recorded_by_name: auth.user.full_name || auth.user.email,
      },
      updated_current_volume_liter: updatedCurrentVolume,
    },
    { status: 201 }
  );
}
