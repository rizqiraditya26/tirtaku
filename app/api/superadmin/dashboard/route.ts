import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
  CityOperationalSummary,
} from "@/types/database";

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

  const cities: City[] = rawCitiesData.map((c) => ({
    id: c.id,
    name: c.name,
    province: c.province,
    is_active: c.is_active,
    deleted_at: c.deleted_at ?? null,
    latitude: c.latitude ? Number(c.latitude) : -6.9932,
    longitude: c.longitude ? Number(c.longitude) : 110.4203,
  }));

  const cityMap = new Map<string, string>();
  for (const c of cities) {
    cityMap.set(c.id, c.name);
  }

  // 2. Ambil metrik pengguna (Superadmin dikecualikan dari perhitungan)
  // Pengguna hanya dihitung aktif jika profilnya aktif DAN kotanya aktif serta belum terhapus
  const { data: profilesData } = await supabaseAdmin
    .from("profiles")
    .select("role, is_active, city_id")
    .neq("role", "superadmin");

  const activeCityIds = new Set(
    cities.filter((c) => c.is_active && !c.deleted_at).map((c) => c.id)
  );
  const profiles = profilesData ?? [];
  const activeAdmins = profiles.filter(
    (p) => p.role === "admin" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;
  const activeOfficers = profiles.filter(
    (p) => p.role === "officer" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;
  const activeDrivers = profiles.filter(
    (p) => p.role === "driver" && p.is_active && p.city_id && activeCityIds.has(p.city_id)
  ).length;

  // 3. Ambil data Sumber Air (jika tabel ada)
  let waterSourcesList: Array<{
    id: string;
    city_id: string;
    name: string;
    type: string;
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
      .select("*");
    if (wsData) waterSourcesList = wsData;
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 4. Ambil data Laporan Kekeringan (jika tabel ada)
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
    if (drData) droughtReportsList = drData;
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 5. Ambil data Armada (jika tabel ada)
  let fleetsList: Array<{
    id: string;
    city_id: string;
    plate_number: string;
    capacity_liter: number;
    status: string;
  }> = [];

  try {
    const { data: flData } = await supabaseAdmin.from("fleets").select("*");
    if (flData) fleetsList = flData;
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

  // 6. Ambil data Distribusi Air (jika tabel ada)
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
    if (distData) distributionsList = distData;
  } catch {
    // Tabel belum dimigrasi, gunakan array kosong
  }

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

  // Titik Sumber Air
  waterSourcesList.forEach((ws) => {
    mapPoints.push({
      id: ws.id,
      type: "water_source",
      title: ws.name,
      subtitle: `${ws.type.replace("_", " ").toUpperCase()} • Kapasitas: ${(
        ws.capacity_liter || 0
      ).toLocaleString("id-ID")} L`,
      latitude: Number(ws.latitude),
      longitude: Number(ws.longitude),
      status: ws.status,
      cityName: cityMap.get(ws.city_id) || "Kota Semarang",
      meta: {
        type: ws.type,
        address: ws.address,
        volume: ws.current_volume_liter,
      },
    });
  });

  // Titik Laporan Kekeringan
  droughtReportsList.forEach((dr) => {
    mapPoints.push({
      id: dr.id,
      type: "drought_report",
      title: `Laporan: ${dr.reporter_name || "Masyarakat"}`,
      subtitle: dr.description || dr.address || "Dampak kekeringan warga",
      latitude: Number(dr.latitude),
      longitude: Number(dr.longitude),
      status: dr.status,
      cityName: cityMap.get(dr.city_id) || "Kota Semarang",
      meta: {
        severity: dr.severity,
        reporterPhone: dr.reporter_phone,
        address: dr.address,
      },
    });
  });

  // Titik Sasaran Distribusi
  distributionsList.forEach((dist) => {
    mapPoints.push({
      id: dist.id,
      type: "distribution",
      title: dist.target_name,
      subtitle: `Suplai ${(dist.volume_liter || 0).toLocaleString(
        "id-ID"
      )} L • ${dist.target_address || ""}`,
      latitude: Number(dist.latitude),
      longitude: Number(dist.longitude),
      status: dist.status,
      cityName: cityMap.get(dist.city_id) || "Kota Semarang",
      meta: {
        volume: dist.volume_liter,
        address: dist.target_address,
      },
    });
  });

  // 10. Hitung rekapitulasi statistik (hanya menghitung kota aktif belum terhapus)
  const nonDeletedCities = cities.filter((c) => !c.deleted_at);
  const activeCitiesCount = nonDeletedCities.filter((c) => c.is_active).length;

  const stats: NationalDashboardStats = {
    totalCities: activeCitiesCount,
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
      dijadwalkan: distributionsList.filter((d) => d.status === "dijadwalkan")
        .length,
      proses: distributionsList.filter((d) => d.status === "proses").length,
      selesai: distributionsList.filter((d) => d.status === "selesai").length,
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
