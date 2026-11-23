import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  WaterSource,
  RawWaterSource,
  WaterSourceStatus,
  WaterSourceVerificationStatus,
  City,
  AvailabilityCondition,
  MeasurementParameter,
  MeasurementUnit,
} from "@/types/database";
import {
  PARAMETER_UNITS,
  PARAMETER_DIRECTIONS,
} from "@/types/database";

const VALID_RAW_SOURCES: RawWaterSource[] = [
  "air_permukaan",
  "mata_air",
  "sumur_bor",
  "lainnya",
];

/**
 * GET /api/water-sources
 * Mengambil daftar sumber air sesuai batasan otorisasi peran:
 * - Superadmin: cakupan seluruh kota (bisa filter kota tertentu), dan filter deletedStatus ('active' | 'deleted' | 'all')
 * - Admin & Officer: hanya sumber air aktif (deleted_at IS NULL) di kotanya sendiri
 */
export async function GET(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawSourceFilter = searchParams.get("raw_water_source") || searchParams.get("type");
  const statusFilter = searchParams.get("status");
  const verificationFilter = searchParams.get("verification");
  const searchQuery = searchParams.get("search")?.trim().toLowerCase();
  const requestedCityId = searchParams.get("cityId");
  const deletedStatus = searchParams.get("deletedStatus") || "active";

  const supabaseAdmin = createAdminClient();

  // 1. Tentukan batasan city_id
  let targetCityId: string | null = null;
  if (!auth.isSuperadmin) {
    // Admin dan Officer dipaksa hanya melihat kotanya sendiri
    targetCityId = auth.cityId!;
  } else if (requestedCityId && requestedCityId !== "all") {
    // Superadmin memfilter kota spesifik
    targetCityId = requestedCityId;
  }

  // 2. Query sumber air
  let query = supabaseAdmin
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
    .order("created_at", { ascending: false });

  if (targetCityId) {
    query = query.eq("city_id", targetCityId);
  }

  // Filter soft delete:
  if (!auth.isSuperadmin) {
    // Admin & Officer hanya boleh melihat data yang belum terhapus
    query = query.is("deleted_at", null);
  } else {
    // Superadmin dapat memilih filter tab: 'active', 'deleted', atau 'all'
    if (deletedStatus === "deleted") {
      query = query.not("deleted_at", "is", null);
    } else if (deletedStatus === "all") {
      // tanpa filter deleted_at
    } else {
      // default: hanya aktif
      query = query.is("deleted_at", null);
    }
  }

  if (rawSourceFilter && rawSourceFilter !== "all" && VALID_RAW_SOURCES.includes(rawSourceFilter as RawWaterSource)) {
    query = query.eq("raw_water_source", rawSourceFilter);
  }

  if (statusFilter && statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  if (verificationFilter && verificationFilter !== "all") {
    query = query.eq("verification_status", verificationFilter);
  }

  const { data: rawSources, error: sourcesError } = await query;

  if (sourcesError) {
    console.error("Gagal mengambil data sumber air:", sourcesError);
    return NextResponse.json(
      { error: "Gagal memuat daftar sumber air dari basis data." },
      { status: 500 }
    );
  }

  // 3. Ambil daftar kota untuk melengkapi nama kota dan opsi filter
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at")
    .order("name", { ascending: true });

  const cityMap = new Map<string, string>();
  const activeCities: City[] = [];

  (citiesData || []).forEach((c) => {
    cityMap.set(c.id, c.name);
    if (c.is_active && c.deleted_at === null) {
      activeCities.push(c as City);
    }
  });

  // 4. Ambil ringkasan kondisi ketersediaan dari view water_source_availability_summary
  const { data: summariesData } = await supabaseAdmin
    .from("water_source_availability_summary")
    .select(`
      water_source_id,
      overall_condition,
      verification_status,
      deleted_at,
      active_parameter_count,
      measured_parameter_count,
      latest_measured_at
    `);

  const summaryMap = new Map<
    string,
    {
      overall_condition: AvailabilityCondition;
      active_parameter_count: number;
      measured_parameter_count: number;
      latest_measured_at: string | null;
    }
  >();

  (summariesData || []).forEach((s) => {
    summaryMap.set(s.water_source_id, {
      overall_condition: s.overall_condition as AvailabilityCondition,
      active_parameter_count: Number(s.active_parameter_count || 0),
      measured_parameter_count: Number(s.measured_parameter_count || 0),
      latest_measured_at: s.latest_measured_at || null,
    });
  });

  // 5. Petakan data dan terapkan filter pencarian teks jika ada
  let waterSources: WaterSource[] = (rawSources || []).map((ws) => {
    const sum = summaryMap.get(ws.id);
    const effectiveStatus = (
      sum?.overall_condition && sum.overall_condition !== "belum_diketahui"
        ? sum.overall_condition
        : ws.status || "belum_diketahui"
    ) as WaterSourceStatus;

    const wsRow = ws as Record<string, unknown>;
    const rawVal = (wsRow.raw_water_source || wsRow.type || "air_permukaan") as RawWaterSource;

    return {
      id: ws.id,
      city_id: ws.city_id,
      city_name: cityMap.get(ws.city_id) || "Kota Tidak Diketahui",
      name: ws.name,
      raw_water_source: rawVal,
      type: rawVal,
      status: effectiveStatus,
      verification_status: (ws.verification_status || "menunggu_verifikasi") as WaterSourceVerificationStatus,
      deleted_at: ws.deleted_at || null,
      capacity_liter: ws.capacity_liter !== null ? Number(ws.capacity_liter) : null,
      current_volume_liter:
        ws.current_volume_liter !== null ? Number(ws.current_volume_liter) : null,
      latitude: ws.latitude !== null ? Number(ws.latitude) : null,
      longitude: ws.longitude !== null ? Number(ws.longitude) : null,
      address: ws.address || null,
      created_at: ws.created_at,
      updated_at: ws.updated_at,
      availability_condition: sum?.overall_condition || "belum_diketahui",
      active_parameter_count: sum?.active_parameter_count || 0,
      measured_parameter_count: sum?.measured_parameter_count || 0,
      latest_measured_at: sum?.latest_measured_at || null,
    };
  });

  if (searchQuery) {
    waterSources = waterSources.filter((ws) => {
      const matchName = ws.name.toLowerCase().includes(searchQuery);
      const matchAddress = ws.address?.toLowerCase().includes(searchQuery) ?? false;
      const matchCity = ws.city_name?.toLowerCase().includes(searchQuery) ?? false;
      return matchName || matchAddress || matchCity;
    });
  }

  // 6. Hitung metrik ringkasan (KPI summary) berdasarkan filter kota saat ini
  let statsQuery = supabaseAdmin
    .from("water_sources")
    .select("status, verification_status, deleted_at");
  if (targetCityId) {
    statsQuery = statsQuery.eq("city_id", targetCityId);
  }

  const { data: allStatuses } = await statsQuery;
  const activeOnly = (allStatuses || []).filter((s) => s.deleted_at === null);
  const deletedOnly = (allStatuses || []).filter((s) => s.deleted_at !== null);

  const stats = {
    total: activeOnly.length,
    deleted: deletedOnly.length,
    aman: activeOnly.filter((s) => s.status === "aman").length,
    normal: activeOnly.filter((s) => s.status === "normal").length,
    waspada: activeOnly.filter((s) => s.status === "waspada").length,
    kritis: activeOnly.filter((s) => s.status === "kritis").length,
    belum_diketahui: activeOnly.filter((s) => s.status === "belum_diketahui").length,
    menunggu_verifikasi: activeOnly.filter(
      (s) => s.verification_status === "menunggu_verifikasi"
    ).length,
    terverifikasi: activeOnly.filter(
      (s) => s.verification_status === "terverifikasi"
    ).length,
  };

  return NextResponse.json({
    waterSources,
    stats,
    cities: auth.isSuperadmin ? activeCities : [],
    currentCityName: auth.cityName,
  });
}

/**
 * POST /api/water-sources
 * Menambahkan sumber air baru:
 * - Tidak lagi meminta input volume generik untuk seluruh jenis sumber air.
 * - Input parameter & pengukuran awal disesuaikan dengan jenis sumber air:
 *   tandon (volume L), sumur_bor (depth cm/m), sungai (water_level / discharge),
 *   danau/waduk (water_level), mata_air (discharge).
 * - Status awal ketersediaan: 'belum_diketahui' (atau dihitung otomatis bila ada pengukuran awal).
 * - Status awal verifikasi: 'menunggu_verifikasi'.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  try {
    const body = await request.json();
    const {
      name,
      raw_water_source: rawSourceInput,
      type: legacyType,
      city_id: rawCityId,
      capacity_liter: rawCapacity,
      latitude: rawLat,
      longitude: rawLong,
      address,
      initial_parameter: rawParam,
      initial_unit: rawUnit,
      initial_value: rawValue,
      warning_threshold: rawWarning,
      critical_threshold: rawCritical,
    } = body;

    // 1. Validasi Nama
    const trimmedName = typeof name === "string" ? name.trim() : "";
    if (!trimmedName || trimmedName.length < 3) {
      return NextResponse.json(
        { error: "Nama sumber air wajib diisi (minimal 3 karakter)." },
        { status: 400 }
      );
    }

    // 2. Validasi Asal Air Baku (raw_water_source)
    const raw_water_source = (rawSourceInput || legacyType) as RawWaterSource;
    if (!raw_water_source || !VALID_RAW_SOURCES.includes(raw_water_source)) {
      return NextResponse.json(
        {
          error:
            "Asal air baku tidak valid. Pilihan: air_permukaan, mata_air, sumur_bor, lainnya.",
        },
        { status: 400 }
      );
    }

    // 3. Tentukan & Validasi city_id
    const supabaseAdmin = createAdminClient();
    let cityId: string;

    if (auth.isSuperadmin) {
      if (!rawCityId || typeof rawCityId !== "string") {
        return NextResponse.json(
          { error: "Superadmin wajib memilih wilayah kota untuk sumber air baru." },
          { status: 400 }
        );
      }
      const { data: cityData, error: cityError } = await supabaseAdmin
        .from("cities")
        .select("id, name, is_active, deleted_at")
        .eq("id", rawCityId)
        .maybeSingle();

      if (cityError || !cityData || !cityData.is_active || cityData.deleted_at !== null) {
        return NextResponse.json(
          {
            error:
              "Kota yang dipilih tidak aktif atau telah dihapus. Pilih kota yang berstatus aktif.",
          },
          { status: 400 }
        );
      }
      cityId = cityData.id;
    } else {
      cityId = auth.cityId!;
    }

    // 4. Validasi Kapasitas Wadah Tampung Reservoir (wajib diisi, > 0)
    let capacity_liter: number | null = null;
    if (rawCapacity !== undefined && rawCapacity !== null && rawCapacity !== "") {
      const capNum = Number(rawCapacity);
      if (isNaN(capNum) || capNum <= 0) {
        return NextResponse.json(
          { error: "Kapasitas wadah reservoir harus berupa angka lebih besar dari 0 liter." },
          { status: 400 }
        );
      }
      capacity_liter = capNum;
    }

    // 5. Validasi Koordinat
    let latitude: number | null = null;
    let longitude: number | null = null;

    const hasLat = rawLat !== undefined && rawLat !== null && rawLat !== "";
    const hasLong = rawLong !== undefined && rawLong !== null && rawLong !== "";

    if (hasLat !== hasLong) {
      return NextResponse.json(
        {
          error:
            "Koordinat Latitude dan Longitude harus diisi bersamaan atau keduanya dikosongkan.",
        },
        { status: 400 }
      );
    }

    if (hasLat && hasLong) {
      const latNum = Number(rawLat);
      const longNum = Number(rawLong);

      if (isNaN(latNum) || latNum < -90 || latNum > 90) {
        return NextResponse.json(
          { error: "Nilai Latitude harus berada di antara -90 dan 90 derajat." },
          { status: 400 }
        );
      }

      if (isNaN(longNum) || longNum < -180 || longNum > 180) {
        return NextResponse.json(
          { error: "Nilai Longitude harus berada di antara -180 dan 180 derajat." },
          { status: 400 }
        );
      }

      latitude = latNum;
      longitude = longNum;
    }

    // 6. Validasi Parameter & Pengukuran Awal (opsional saat registrasi)
    // Seluruh fasilitas bak reservoir menggunakan parameter tunggal water_level (TMA)
    const allowedParams: MeasurementParameter[] = ["water_level"];
    let initialParam: MeasurementParameter | null = null;
    let initialUnit: MeasurementUnit | null = null;

    if (rawParam && typeof rawParam === "string") {
      if (!allowedParams.includes(rawParam as MeasurementParameter)) {
        return NextResponse.json(
          {
            error: `Parameter "${rawParam}" tidak sesuai. Fasilitas bak reservoir menggunakan parameter Ketinggian Muka Air (water_level).`,
          },
          { status: 400 }
        );
      }
      initialParam = rawParam as MeasurementParameter;

      const allowedUnits = PARAMETER_UNITS[initialParam] || [];
      if (rawUnit && !allowedUnits.includes(rawUnit as MeasurementUnit)) {
        return NextResponse.json(
          {
            error: `Satuan "${rawUnit}" tidak valid untuk parameter "${initialParam}". Pilihan: ${allowedUnits.join(", ")}.`,
          },
          { status: 400 }
        );
      }
      initialUnit = (rawUnit as MeasurementUnit) || allowedUnits[0];
    } else {
      // Default ke water_level (cm) untuk sensor ultrasonik bak reservoir
      initialParam = "water_level";
      initialUnit = "cm";
    }

    // Validasi nilai pengukuran awal jika diisi
    let initialMeasuredValue: number | null = null;
    if (rawValue !== undefined && rawValue !== null && rawValue !== "") {
      const valNum = Number(rawValue);
      if (isNaN(valNum) || valNum < 0) {
        return NextResponse.json(
          { error: "Nilai pengukuran awal tidak boleh bernilai negatif." },
          { status: 400 }
        );
      }
      if (initialParam === "volume" && capacity_liter !== null && valNum > capacity_liter) {
        return NextResponse.json(
          {
            error: `Volume air awal (${valNum.toLocaleString()} L) tidak boleh melebihi kapasitas wadah reservoir (${capacity_liter.toLocaleString()} L).`,
          },
          { status: 400 }
        );
      }
      initialMeasuredValue = valNum;
    }

    // 7. Simpan sumber air ke database
    const { data: newSource, error: insertError } = await supabaseAdmin
      .from("water_sources")
      .insert({
        city_id: cityId,
        name: trimmedName,
        raw_water_source,
        status: "belum_diketahui",
        verification_status: "menunggu_verifikasi",
        capacity_liter,
        current_volume_liter: initialParam === "volume" ? initialMeasuredValue : null,
        latitude,
        longitude,
        address: typeof address === "string" ? address.trim() || null : null,
      })
      .select()
      .single();

    if (insertError) {
      console.error("Gagal menambahkan sumber air:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Gagal menyimpan sumber air baru ke basis data." },
        { status: 500 }
      );
    }

    // 8. Daftarkan konfigurasi parameter awal bila tersedia
    let configId: string | null = null;
    if (initialParam && initialUnit) {
      const thresholdDirection = PARAMETER_DIRECTIONS[initialParam];
      let warningThreshold: number | null = null;
      let criticalThreshold: number | null = null;

      if (rawWarning !== undefined && rawWarning !== null && rawWarning !== "") {
        const wNum = Number(rawWarning);
        if (!isNaN(wNum) && wNum >= 0) warningThreshold = wNum;
      }

      if (rawCritical !== undefined && rawCritical !== null && rawCritical !== "") {
        const cNum = Number(rawCritical);
        if (!isNaN(cNum) && cNum >= 0) criticalThreshold = cNum;
      }

      const { data: createdConfig, error: configError } = await supabaseAdmin
        .from("water_source_measurement_configs")
        .insert({
          water_source_id: newSource.id,
          parameter: initialParam,
          unit: initialUnit,
          threshold_direction: thresholdDirection,
          warning_threshold: warningThreshold,
          critical_threshold: criticalThreshold,
          is_active: true,
        })
        .select()
        .single();

      if (!configError && createdConfig) {
        configId = createdConfig.id;
      } else {
        console.warn("Peringatan: Gagal membuat konfigurasi parameter awal otomatis:", configError);
      }
    }

    // 9. Jika pengguna mengisi nilai pengukuran awal, simpan pembacaan pertama
    if (configId && initialMeasuredValue !== null) {
      const { data: insertedReading, error: readingError } = await supabaseAdmin
        .from("water_source_readings")
        .insert({
          water_source_id: newSource.id,
          measurement_config_id: configId,
          measured_value: initialMeasuredValue,
          measured_at: new Date().toISOString(),
          recorded_by: auth.user.id,
          notes: "Nilai pengukuran awal saat pendaftaran sumber air.",
        })
        .select("availability_condition")
        .single();

      if (readingError) {
        console.warn("Peringatan: Gagal menyimpan pembacaan pengukuran awal:", readingError);
      } else if (
        insertedReading?.availability_condition &&
        insertedReading.availability_condition !== "belum_diketahui"
      ) {
        await supabaseAdmin
          .from("water_sources")
          .update({ status: insertedReading.availability_condition })
          .eq("id", newSource.id);

        await supabaseAdmin
          .from("water_sources")
          .update({ verification_status: "terverifikasi" })
          .eq("id", newSource.id);

        newSource.status = insertedReading.availability_condition as WaterSourceStatus;
        newSource.verification_status = "terverifikasi";

        await supabaseAdmin.from("water_source_status_history").insert({
          water_source_id: newSource.id,
          old_status: "menunggu_verifikasi",
          new_status: "terverifikasi",
          changed_by: auth.user.id,
          change_note: "Terverifikasi otomatis bersama pengisian data pengukuran awal pendaftaran.",
          changed_at: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({
      success: true,
      message:
        "Sumber air berhasil didaftarkan dengan status verifikasi Menunggu Verifikasi.",
      waterSource: newSource,
    });
  } catch (err) {
    console.error("Error pada POST /api/water-sources:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memproses data." },
      { status: 500 }
    );
  }
}
