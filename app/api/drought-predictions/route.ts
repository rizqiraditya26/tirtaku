import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DroughtPrediction, City } from "@/types/database";

/**
 * GET /api/drought-predictions
 * Mengambil daftar prediksi risiko kekeringan per desa/kelurahan.
 * - Superadmin: seluruh kota atau filter city_id.
 * - Admin/Officer/Driver: khusus kota penugasan sendiri.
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
  const cityFilter = searchParams.get("city_id");
  const horizon = searchParams.get("horizon") || "7d"; // 7d, 14d, 21d

  const supabaseAdmin = createAdminClient();

  let targetCityId: string | null = null;
  if (!auth.isSuperadmin) {
    targetCityId = auth.cityId || null;
  } else if (cityFilter && cityFilter !== "all") {
    targetCityId = cityFilter;
  }

  // 1. Ambil data kota untuk mapping nama kota (hanya kota yang tidak terhapus)
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at, latitude, longitude")
    .is("deleted_at", null)
    .order("name", { ascending: true });

  const cityMap = new Map<string, string>();
  const activeCities: City[] = [];
  const nonDeletedCityIds = new Set<string>();

  (citiesData || []).forEach((c) => {
    if (!c.deleted_at) {
      cityMap.set(c.id, c.name);
      nonDeletedCityIds.add(c.id);
      if (c.is_active) {
        activeCities.push(c as City);
      }
    }
  });

  // 2. Query Prediksi Kekeringan
  let query = supabaseAdmin
    .from("drought_predictions")
    .select("*")
    .is("deleted_at", null);

  if (targetCityId) {
    query = query.eq("city_id", targetCityId);
  }

  // Urutkan berdasarkan probabilitas risiko tertinggi
  if (horizon === "21d") {
    query = query.order("probability_21d", { ascending: false });
  } else if (horizon === "14d") {
    query = query.order("probability_14d", { ascending: false });
  } else {
    query = query.order("probability_7d", { ascending: false });
  }

  const { data: rawPredictions, error } = await query;

  if (error) {
    console.error("Gagal mengambil data prediksi kekeringan:", error);
    return NextResponse.json(
      { error: "Gagal mengambil data prediksi kekeringan dari database." },
      { status: 500 }
    );
  }

  const predictions: DroughtPrediction[] = (rawPredictions || [])
    .filter((row) => nonDeletedCityIds.has(row.city_id))
    .map((row) => ({
    ...row,
    city_name: cityMap.get(row.city_id) || "Kota Operasional",
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    days_without_rain: Number(row.days_without_rain || 0),
    citizen_reports_count: Number(row.citizen_reports_count || 0),
    rainfall_anomaly_percent: Number(row.rainfall_anomaly_percent || 0),
    shallow_well_dependency_percent: Number(row.shallow_well_dependency_percent || 0),
    probability_7d: Number(row.probability_7d || 0),
    probability_14d: Number(row.probability_14d || 0),
    probability_21d: Number(row.probability_21d || 0),
    factor_hth_percent: Number(row.factor_hth_percent || 0),
    factor_reports_percent: Number(row.factor_reports_percent || 0),
    factor_dependency_percent: Number(row.factor_dependency_percent || 0),
    factor_rainfall_anomaly_percent: Number(row.factor_rainfall_anomaly_percent || 0),
    verification_status: row.verification_status || "menunggu_verifikasi",
    verified_by: row.verified_by || null,
    verified_at: row.verified_at || null,
    verification_notes: row.verification_notes || null,
    pr_auc: Number(row.pr_auc || 0.84),
  }));

  // Koordinat pusat peta acuan
  let centerLat = -6.9932;
  let centerLng = 110.4203;
  let activeCityName = "Kota Semarang";

  if (targetCityId) {
    const targetCity = (citiesData || []).find((c) => c.id === targetCityId);
    if (targetCity) {
      activeCityName = targetCity.name;
      if (targetCity.latitude && targetCity.longitude) {
        centerLat = Number(targetCity.latitude);
        centerLng = Number(targetCity.longitude);
      }
    }
  } else if (!auth.isSuperadmin && auth.cityId) {
    const targetCity = (citiesData || []).find((c) => c.id === auth.cityId);
    if (targetCity) {
      activeCityName = targetCity.name;
      if (targetCity.latitude && targetCity.longitude) {
        centerLat = Number(targetCity.latitude);
        centerLng = Number(targetCity.longitude);
      }
    }
  }

  // Batas wilayah Indonesia & perhitungan batas daerah operasional (maxBounds)
  const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
    [-11.5, 94.5],
    [6.5, 141.5],
  ];

  let center: [number, number] = [centerLat, centerLng];
  let zoom = 12;
  let minZoom = 11;
  const maxZoom = 18;
  let bounds: [[number, number], [number, number]];
  let maxBounds: [[number, number], [number, number]];
  let isCityRestricted = true;

  if (targetCityId || (!auth.isSuperadmin && auth.cityId)) {
    // Role non-superadmin atau superadmin yang memilih kota tertentu: dibatasi di wilayah kerja kota tersebut
    const validPoints = predictions.filter(
      (p) => !isNaN(p.latitude) && !isNaN(p.longitude) && Math.abs(p.latitude) > 0.001
    );
    const lats = [centerLat, ...validPoints.map((p) => p.latitude)];
    const lngs = [centerLng, ...validPoints.map((p) => p.longitude)];

    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);

    const deltaLat = Math.max((maxLat - minLat) * 0.4, 0.22);
    const deltaLng = Math.max((maxLng - minLng) * 0.4, 0.26);

    const cityBounds: [[number, number], [number, number]] = [
      [minLat - deltaLat, minLng - deltaLng],
      [maxLat + deltaLat, maxLng + deltaLng],
    ];

    center = [centerLat, centerLng];
    zoom = 12;
    minZoom = 11;
    bounds = cityBounds;
    maxBounds = cityBounds;
    isCityRestricted = true;
  } else {
    // Superadmin melihat seluruh kota (dibatasi hanya wilayah Indonesia, tidak boleh keluar negara)
    center = [-2.5, 118.0];
    zoom = 5;
    minZoom = 5;
    bounds = INDONESIA_BOUNDS;
    maxBounds = INDONESIA_BOUNDS;
    isCityRestricted = false;
    activeCityName = "Nasional (Seluruh Indonesia)";
  }

  return NextResponse.json({
    predictions,
    cities: activeCities,
    currentCityName: activeCityName,
    center,
    zoom,
    minZoom,
    maxZoom,
    bounds,
    maxBounds,
    isCityRestricted,
  });
}

/**
 * POST /api/drought-predictions
 * Menyimpan data wilayah baru atau parameter prediksi baru.
 * Trigger database akan otomatis menghitung skor probabilitas & faktor SHAP.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Driver dilarang menambah/mengubah data prediksi
  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi (Driver) tidak berwenang mengelola data prediksi." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      city_id: rawCityId,
      village_name,
      district_name,
      water_source_dependency,
      latitude,
      longitude,
      days_without_rain,
      citizen_reports_count,
      rainfall_anomaly_percent,
      shallow_well_dependency_percent,
      notes,
    } = body;

    // Tentukan kota target
    let cityId: string;
    if (auth.isSuperadmin) {
      if (!rawCityId) {
        return NextResponse.json(
          { error: "Kota wajib dipilih untuk data prediksi." },
          { status: 400 }
        );
      }
      cityId = rawCityId;
    } else {
      cityId = auth.cityId!;
    }

    if (!village_name || typeof village_name !== "string" || !village_name.trim()) {
      return NextResponse.json(
        { error: "Nama desa/kelurahan wajib diisi." },
        { status: 400 }
      );
    }

    const supabaseAdmin = createAdminClient();

    // Sanitasi koordinat (mendukung format koma, string, atau fallback pusat kota)
    let nLat =
      typeof latitude === "string"
        ? parseFloat(latitude.replace(",", ".").trim())
        : Number(latitude);
    let nLng =
      typeof longitude === "string"
        ? parseFloat(longitude.replace(",", ".").trim())
        : Number(longitude);

    // Jika koordinat kosong atau tidak valid, ambil fallback koordinat resmi kota
    if (
      isNaN(nLat) ||
      isNaN(nLng) ||
      nLat < -90 ||
      nLat > 90 ||
      nLng < -180 ||
      nLng > 180 ||
      (Math.abs(nLat) < 0.0001 && Math.abs(nLng) < 0.0001)
    ) {
      const { data: cityRecord } = await supabaseAdmin
        .from("cities")
        .select("latitude, longitude")
        .eq("id", cityId)
        .single();

      const baseCityLat =
        cityRecord?.latitude && !isNaN(Number(cityRecord.latitude))
          ? Number(cityRecord.latitude)
          : -6.9932;
      const baseCityLng =
        cityRecord?.longitude && !isNaN(Number(cityRecord.longitude))
          ? Number(cityRecord.longitude)
          : 110.4203;

      // Jitter kecil agar titik tidak bertumpukan
      const angle = Math.random() * 2 * Math.PI;
      const dist = 0.015 + Math.random() * 0.03;
      nLat = Number((baseCityLat + Math.sin(angle) * dist).toFixed(5));
      nLng = Number((baseCityLng + Math.cos(angle) * dist).toFixed(5));
    }

    const nHth =
      days_without_rain !== undefined && days_without_rain !== null && !isNaN(Number(days_without_rain))
        ? Math.max(0, parseInt(String(days_without_rain), 10))
        : 0;
    const nReports =
      citizen_reports_count !== undefined && citizen_reports_count !== null && !isNaN(Number(citizen_reports_count))
        ? Math.max(0, parseInt(String(citizen_reports_count), 10))
        : 0;
    const rawRainfall =
      rainfall_anomaly_percent !== undefined && rainfall_anomaly_percent !== null
        ? parseFloat(String(rainfall_anomaly_percent).replace(",", "."))
        : 0;
    const nRainfall = isNaN(rawRainfall) ? 0 : rawRainfall;

    const rawWell =
      shallow_well_dependency_percent !== undefined && shallow_well_dependency_percent !== null
        ? parseFloat(String(shallow_well_dependency_percent).replace(",", "."))
        : 0;
    const nWell = isNaN(rawWell) ? 0 : Math.min(100, Math.max(0, rawWell));

    const { data: newRecord, error: insertError } = await supabaseAdmin
      .from("drought_predictions")
      .insert({
        city_id: cityId,
        village_name: village_name.trim(),
        district_name: district_name ? String(district_name).trim() : null,
        water_source_dependency: water_source_dependency?.trim() || "Sumur Gali & Mata Air",
        latitude: nLat,
        longitude: nLng,
        days_without_rain: nHth,
        citizen_reports_count: nReports,
        rainfall_anomaly_percent: nRainfall,
        shallow_well_dependency_percent: nWell,
        notes: notes ? String(notes).trim() : null,
        created_by: auth.user.id,
        verification_status: "menunggu_verifikasi",
      })
      .select()
      .single();

    if (insertError) {
      console.error("Gagal insert drought prediction:", insertError);
      return NextResponse.json(
        { error: `Gagal menyimpan data prediksi: ${insertError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      prediction: newRecord,
      message: "Data wilayah & parameter prediksi berhasil ditambahkan.",
    });
  } catch (err: unknown) {
    console.error("Error processing POST /api/drought-predictions:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}
