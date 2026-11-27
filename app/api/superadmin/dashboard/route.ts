import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
  CityOperationalSummary,
} from "@/types/database";

function isValidCoord(lat?: number | null, lng?: number | null): boolean {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (isNaN(nLat) || isNaN(nLng)) return false;
  if (Math.abs(nLat) < 0.0001 && Math.abs(nLng) < 0.0001) return false;
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return false;
  return true;
}

function resolveFleetBaseCoords(
  baseLocation: string | null | undefined,
  cityName: string,
  cityLat: number,
  cityLng: number,
  index: number
): [number, number] {
  if (!baseLocation) {
    return [cityLat + (index * 0.003 - 0.006), cityLng + (index * 0.003 - 0.006)];
  }

  const loc = baseLocation.toLowerCase();

  if (loc.includes("gunungpati") || loc.includes("gunpat")) {
    return [-7.0863 + (index * 0.001), 110.3705 + (index * 0.001)];
  }
  if (loc.includes("kaligarang") || loc.includes("pdam")) {
    return [-7.0084 + (index * 0.001), 110.4012 + (index * 0.001)];
  }
  if (loc.includes("induk") || loc.includes("bpbd") || loc.includes("balaikota")) {
    return [-6.9928 + (index * 0.001), 110.4190 + (index * 0.001)];
  }
  if (loc.includes("sekaran")) {
    return [-7.0500 + (index * 0.001), 110.3950 + (index * 0.001)];
  }
  if (loc.includes("banyumanik") || loc.includes("pudakpayung")) {
    return [-7.0655 + (index * 0.001), 110.4150 + (index * 0.001)];
  }
  if (loc.includes("pedurungan")) {
    return [-6.9980 + (index * 0.001), 110.4650 + (index * 0.001)];
  }
  if (loc.includes("genuk")) {
    return [-6.9650 + (index * 0.001), 110.4700 + (index * 0.001)];
  }
  if (loc.includes("tugu") || loc.includes("ngaliyan") || loc.includes("krobokan") || loc.includes("barat")) {
    return [-6.9800 + (index * 0.001), 110.3350 + (index * 0.001)];
  }

  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 0.012 + (index % 3) * 0.004;
  return [cityLat + Math.sin(angle) * radius, cityLng + Math.cos(angle) * radius];
}

/**
 * GET /api/superadmin/dashboard
 * Mengambil ringkasan statistik nasional, ringkasan per-kota, dan titik lokasi peta Leaflet.
 * Menghitung kota aktif (is_active = true AND deleted_at IS NULL).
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

  // 1. Ambil daftar seluruh kota terdaftar (dengan fallback toleran jika deleted_at belum ada di DB)
  let rawCitiesData: Array<{
    id: string;
    name: string;
    province: string | null;
    is_active: boolean;
    deleted_at?: string | null;
    latitude: number | null;
    longitude: number | null;
  }> = [];

  const { data: qData, error: qError } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at, latitude, longitude")
    .is("deleted_at", null)
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  if (qError && qError.message.includes("deleted_at")) {
    const { data: fbData } = await supabaseAdmin
      .from("cities")
      .select("id, name, province, is_active, latitude, longitude")
      .order("is_active", { ascending: false })
      .order("name", { ascending: true });
    rawCitiesData = (fbData ?? []).map((c) => ({ ...c, deleted_at: null }));
  } else {
    rawCitiesData = qData ?? [];
  }

  // Filter keras: pastikan tidak ada kota terhapus di objek data manapun
  const validCitiesRaw = rawCitiesData.filter((c) => !c.deleted_at);

  const cities: City[] = validCitiesRaw.map((c) => ({
    id: c.id,
    name: c.name,
    province: c.province,
    is_active: c.is_active,
    deleted_at: null,
    latitude: c.latitude ? Number(c.latitude) : -6.9932,
    longitude: c.longitude ? Number(c.longitude) : 110.4203,
  }));

  const cityMap = new Map<string, string>();
  for (const c of cities) {
    cityMap.set(c.id, c.name);
  }

  // Set ID kota non-terhapus untuk penyaringan seluruh data operasional
  const nonDeletedCityIds = new Set(cities.map((c) => c.id));
  const activeCityIds = new Set(cities.filter((c) => c.is_active).map((c) => c.id));

  // 2. Ambil metrik pengguna (Superadmin dikecualikan dari perhitungan)
  // Pengguna hanya dihitung aktif jika profilnya aktif DAN kotanya aktif serta belum terhapus
  const { data: profilesData } = await supabaseAdmin
    .from("profiles")
    .select("role, is_active, city_id")
    .neq("role", "superadmin");

  const profiles = (profilesData ?? []).filter(
    (p) => !p.city_id || nonDeletedCityIds.has(p.city_id)
  );
  const activeAdmins = profiles.filter(
    (p) => p.role === "admin" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;
  const activeOfficers = profiles.filter(
    (p) => p.role === "officer" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;
  const activeDrivers = profiles.filter(
    (p) => p.role === "driver" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;

  // 3. Ambil data Sumber Air (hanya dari kota yang tidak terhapus)
  let waterSourcesList: Array<{
    id: string;
    city_id: string;
    name: string;
    raw_water_source?: string;
    type?: string;
    status: string;
    latitude: number;
    longitude: number;
    capacity_liter: number;
    current_volume_liter: number;
    address: string | null;
  }> = [];

  try {
    const { data: wsData } = await supabaseAdmin
      .from("water_sources")
      .select("*")
      .is("deleted_at", null);
    if (wsData) {
      waterSourcesList = wsData.filter((ws) => nonDeletedCityIds.has(ws.city_id));
    }
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 4. Ambil data Laporan Kekeringan (hanya dari kota yang tidak terhapus)
  let droughtReportsList: Array<{
    id: string;
    city_id: string;
    reporter_name: string | null;
    reporter_phone: string | null;
    severity: string;
    status: string;
    description: string | null;
    latitude: number;
    longitude: number;
    address: string | null;
  }> = [];

  try {
    const { data: drData } = await supabaseAdmin
      .from("drought_reports")
      .select("*");
    if (drData) {
      droughtReportsList = drData.filter((dr) => nonDeletedCityIds.has(dr.city_id));
    }
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 5. Ambil data Armada (hanya dari kota yang tidak terhapus)
  let fleetsList: Array<{
    id: string;
    city_id: string;
    plate_number: string;
    capacity_liter: number;
    status: string;
  }> = [];

  try {
    const { data: flData } = await supabaseAdmin
      .from("fleets")
      .select("*")
      .is("deleted_at", null);
    if (flData) {
      fleetsList = flData.filter((fl) => nonDeletedCityIds.has(fl.city_id));
    }
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 6. Ambil data Distribusi Air (hanya dari kota yang tidak terhapus)
  let distributionsList: Array<{
    id: string;
    city_id: string;
    target_name: string;
    target_address: string | null;
    volume_liter: number;
    actual_volume_liter: number | null;
    status: string;
    latitude: number;
    longitude: number;
  }> = [];

  try {
    const { data: distData } = await supabaseAdmin
      .from("distributions")
      .select("*");
    if (distData) {
      distributionsList = distData.filter((dist) => nonDeletedCityIds.has(dist.city_id));
    }
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 6b. Ambil data Prediksi Kekeringan (hanya dari kota yang tidak terhapus)
  let droughtPredictionsList: Array<{
    id: string;
    city_id: string;
    village_name: string;
    district_name: string;
    risk_level: string;
    probability_7d: number;
    probability_14d?: number;
    probability_21d?: number;
    days_without_rain: number;
    water_source_dependency: string | null;
    citizen_reports_count?: number;
    latitude: number;
    longitude: number;
    verification_status?: string;
  }> = [];

  try {
    const { data: dpData } = await supabaseAdmin
      .from("drought_predictions")
      .select("id, city_id, village_name, district_name, risk_level, probability_7d, probability_14d, probability_21d, days_without_rain, water_source_dependency, citizen_reports_count, latitude, longitude, verification_status")
      .is("deleted_at", null);
    if (dpData) {
      droughtPredictionsList = dpData.filter((dp) => nonDeletedCityIds.has(dp.city_id));
    }
  } catch {
    // Tabel belum dimigrasi atau error, gunakan default kosong
  }

  // Hanya prediksi yang sudah terverifikasi yang masuk ke perhitungan desa kritis nasional
  const criticalPredictions = droughtPredictionsList.filter(
    (p) =>
      p.verification_status === "terverifikasi" &&
      (p.risk_level === "darurat" ||
        p.risk_level === "tinggi" ||
        Number(p.probability_7d || 0) >= 60)
  );
  const criticalVillagesCount = criticalPredictions.length;

  // 7. Hitung Volume Distribusi (tidak termasuk distribusi dibatalkan)
  const totalPlannedVolume = distributionsList
    .filter((d) => d.status !== "dibatalkan")
    .reduce((acc, d) => acc + (Number(d.volume_liter) || 0), 0);
  const totalActualVolume = distributionsList
    .filter((d) => d.status === "selesai")
    .reduce((acc, d) => acc + (Number(d.actual_volume_liter) || 0), 0);

  // 8. Ringkasan operasional per kota
  const citySummaries: CityOperationalSummary[] = cities.map((c) => {
    const cityProfiles = profiles.filter((p) => p.city_id === c.id);
    const cityWaterSources = waterSourcesList.filter((ws) => ws.city_id === c.id);
    const cityDroughtReports = droughtReportsList.filter((dr) => dr.city_id === c.id);
    const cityFleets = fleetsList.filter((fl) => fl.city_id === c.id);
    const cityDistributions = distributionsList.filter((dist) => dist.city_id === c.id);

    const cityAdmins = cityProfiles.filter(
      (p) => p.role === "admin" && p.is_active && c.is_active && !c.deleted_at
    ).length;
    const cityOfficers = cityProfiles.filter(
      (p) => p.role === "officer" && p.is_active && c.is_active && !c.deleted_at
    ).length;
    const cityDrivers = cityProfiles.filter(
      (p) => p.role === "driver" && p.is_active && c.is_active && !c.deleted_at
    ).length;

    const activeDistributions = cityDistributions.filter(
      (d) => d.status === "dijadwalkan" || d.status === "proses"
    ).length;
    const completedDistributions = cityDistributions.filter(
      (d) => d.status === "selesai"
    ).length;

    const plannedVol = cityDistributions
      .filter((d) => d.status !== "dibatalkan")
      .reduce((acc, d) => acc + (Number(d.volume_liter) || 0), 0);
    const actualVol = cityDistributions
      .filter((d) => d.status === "selesai")
      .reduce((acc, d) => acc + (Number(d.actual_volume_liter) || 0), 0);

    return {
      id: c.id,
      name: c.name,
      province: c.province ?? null,
      is_active: c.is_active,
      deleted_at: c.deleted_at ?? null,
      activeAdmins: cityAdmins,
      activeOfficers: cityOfficers,
      activeDrivers: cityDrivers,
      waterSourcesCount: cityWaterSources.length,
      droughtReportsCount: cityDroughtReports.length,
      fleetsCount: cityFleets.length,
      activeDistributionsCount: activeDistributions,
      completedDistributionsCount: completedDistributions,
      totalPlannedVolume: plannedVol,
      totalActualVolume: actualVol,
    };
  });

  // 9. Bentuk titik peta (MapPoint)
  const mapPoints: MapPoint[] = [];

  // Titik Sumber Air (hanya koordinat valid)
  waterSourcesList.forEach((ws) => {
    if (isValidCoord(ws.latitude, ws.longitude)) {
      const sourceRaw = ws.raw_water_source || ws.type || "air_permukaan";
      const sourceLabel = sourceRaw.replace("_", " ").toUpperCase();
      mapPoints.push({
        id: ws.id,
        type: "water_source",
        title: ws.name,
        subtitle: `${sourceLabel} • Kapasitas: ${(
          ws.capacity_liter || 0
        ).toLocaleString("id-ID")} L`,
        latitude: Number(ws.latitude),
        longitude: Number(ws.longitude),
        status: ws.status,
        cityName: cityMap.get(ws.city_id) || "Kota Semarang",
        cityId: ws.city_id,
        detailUrl: `/superadmin/water-sources/${ws.id}`,
        meta: {
          type: sourceRaw,
          raw_water_source: sourceRaw,
          address: ws.address,
          volume: ws.current_volume_liter,
        },
      });
    }
  });

  // Titik Laporan Kekeringan (hanya koordinat valid)
  droughtReportsList.forEach((dr) => {
    if (isValidCoord(dr.latitude, dr.longitude)) {
      mapPoints.push({
        id: dr.id,
        type: "drought_report",
        title: `Laporan: ${dr.reporter_name || "Masyarakat"}`,
        subtitle: dr.description || dr.address || "Dampak kekeringan warga",
        latitude: Number(dr.latitude),
        longitude: Number(dr.longitude),
        status: dr.status,
        cityName: cityMap.get(dr.city_id) || "Kota Semarang",
        cityId: dr.city_id,
        detailUrl: `/superadmin/reports/${dr.id}`,
        meta: {
          severity: dr.severity,
          reporterPhone: dr.reporter_phone,
          address: dr.address,
        },
      });
    }
  });

  // Titik Pangkalan Armada (hanya sumber air, lokasi kekeringan, dan pangkalan armada)
  fleetsList.forEach((f, idx) => {
    const fCity = cities.find((c) => c.id === f.city_id);
    const fCityName = cityMap.get(f.city_id) || "Kota Semarang";
    const fCityLat = fCity && isValidCoord(fCity.latitude, fCity.longitude) ? Number(fCity.latitude) : -6.9932;
    const fCityLng = fCity && isValidCoord(fCity.latitude, fCity.longitude) ? Number(fCity.longitude) : 110.4203;

    const baseLocation = (f as { base_location?: string | null }).base_location;
    const ownerInstitution = (f as { owner_institution?: string | null }).owner_institution;
    const baseCoords = resolveFleetBaseCoords(baseLocation, fCityName, fCityLat, fCityLng, idx);

    mapPoints.push({
      id: `fleet-${f.id}`,
      type: "fleet_base",
      title: `Pangkalan: ${baseLocation || "Posko Siaga Armada"}`,
      subtitle: `Truk ${f.plate_number} (${ownerInstitution || "BPBD"}) • Kapasitas: ${(
        f.capacity_liter || 0
      ).toLocaleString("id-ID")} L • Status: ${f.status}`,
      latitude: baseCoords[0],
      longitude: baseCoords[1],
      status: f.status,
      cityName: fCityName,
      cityId: f.city_id,
      detailUrl: `/superadmin/fleets`,
      meta: {
        plate_number: f.plate_number,
        owner_institution: ownerInstitution,
        base_location: baseLocation,
        capacity_liter: f.capacity_liter,
        status: f.status,
      },
    });
  });

  // Titik Prediksi Risiko Kekeringan Wilayah (Desa / Kelurahan) - Hanya daerah potensi kekeringan tinggi dan kritis
  droughtPredictionsList.forEach((dp) => {
    const isHighOrCritical =
      dp.risk_level === "darurat" ||
      dp.risk_level === "tinggi" ||
      dp.risk_level === "kritis" ||
      Number(dp.probability_7d || 0) >= 60;

    if (isHighOrCritical && isValidCoord(dp.latitude, dp.longitude)) {
      mapPoints.push({
        id: `drought-pred-${dp.id}`,
        type: "drought_prediction",
        title: dp.village_name,
        subtitle: `Peluang: ${dp.probability_7d}% (7 Hari) • ${dp.water_source_dependency || "Prediksi Risiko Kekeringan"}`,
        latitude: Number(dp.latitude),
        longitude: Number(dp.longitude),
        status: dp.risk_level,
        cityName: cityMap.get(dp.city_id) || "Kota Semarang",
        cityId: dp.city_id,
        detailUrl: `/superadmin/map`,
        meta: {
          village_name: dp.village_name,
          district_name: dp.district_name,
          risk_level: dp.risk_level,
          probability_7d: dp.probability_7d,
          probability_14d: dp.probability_14d,
          probability_21d: dp.probability_21d,
          days_without_rain: dp.days_without_rain,
          water_source_dependency: dp.water_source_dependency,
          citizen_reports_count: dp.citizen_reports_count,
        },
      });
    }
  });

  // 10. Hitung rekapitulasi statistik (hanya menghitung kota aktif belum terhapus)
  const nonDeletedCities = cities.filter((c) => !c.deleted_at);
  const activeCitiesCount = nonDeletedCities.filter((c) => c.is_active).length;

  const stats: NationalDashboardStats = {
    totalCities: activeCitiesCount,
    criticalVillagesCount,
    activeAdmins,
    activeOfficers,
    activeDrivers,
    totalPlannedVolume,
    totalActualVolume,
    droughtReports: {
      total: droughtReportsList.length,
      menunggu: droughtReportsList.filter((r) => r.status === "menunggu").length,
      diverifikasi: droughtReportsList.filter(
        (r) => r.status === "diverifikasi"
      ).length,
      ditangani: droughtReportsList.filter((r) => r.status === "ditangani").length,
      selesai: droughtReportsList.filter((r) => r.status === "selesai").length,
    },
    waterSources: {
      total: waterSourcesList.length,
      aman: waterSourcesList.filter((w) => w.status === "aman").length,
      waspada: waterSourcesList.filter((w) => w.status === "waspada").length,
      kritis: waterSourcesList.filter((w) => w.status === "kritis").length,
    },
    fleets: {
      total: fleetsList.length,
      tersedia: fleetsList.filter((f) => f.status === "tersedia").length,
      bertugas: fleetsList.filter((f) => f.status === "bertugas").length,
      pemeliharaan: fleetsList.filter((f) => f.status === "pemeliharaan").length,
    },
    distributions: {
      total: distributionsList.length,
      menunggu_verifikasi: distributionsList.filter((d) => d.status === "menunggu_verifikasi").length,
      dijadwalkan: distributionsList.filter((d) => d.status === "dijadwalkan").length,
      proses: distributionsList.filter((d) => d.status === "proses").length,
      selesai: distributionsList.filter((d) => d.status === "selesai").length,
      dibatalkan: distributionsList.filter((d) => d.status === "dibatalkan").length,
      totalPlannedVolume,
      totalActualVolume,
    },
  };

  return NextResponse.json({
    success: true,
    stats,
    cities,
    citySummaries,
    mapPoints,
  });
}
