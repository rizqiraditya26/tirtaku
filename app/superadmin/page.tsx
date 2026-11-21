export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { createAdminClient } from "@/lib/supabase/admin";
import { NationalDashboardClient } from "@/components/superadmin/NationalDashboardClient";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
} from "@/types/database";

export default async function SuperadminDashboardPage() {
  const user = await requireRole("superadmin");
  const supabaseAdmin = createAdminClient();

  // 1. Ambil seluruh data kota terdaftar
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, latitude, longitude")
    .order("name", { ascending: true });

  const cities: City[] = (citiesData ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    province: c.province,
    is_active: c.is_active,
    latitude: c.latitude ? Number(c.latitude) : -6.9932,
    longitude: c.longitude ? Number(c.longitude) : 110.4203,
  }));

  const cityMap = new Map<string, string>();
  for (const c of cities) {
    cityMap.set(c.id, c.name);
  }

  // 2. Ambil metrik akun pengguna (Superadmin dikecualikan dari perhitungan)
  // Pengguna hanya dihitung aktif jika profilnya aktif DAN wilayah kotanya aktif
  const { data: profilesData } = await supabaseAdmin
    .from("profiles")
    .select("role, is_active, city_id")
    .neq("role", "superadmin");

  const activeCityIds = new Set(cities.filter((c) => c.is_active).map((c) => c.id));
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

  // 3. Ambil data Sumber Air (fallback aman jika tabel belum dimigrasi)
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
    // Tabel belum dimigrasi, gunakan default kosong
  }

  // 4. Ambil data Laporan Kekeringan (fallback aman jika tabel belum dimigrasi)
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
    // Tabel belum dimigrasi, gunakan default kosong
  }

  // 5. Ambil data Armada (fallback aman jika tabel belum dimigrasi)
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
    // Tabel belum dimigrasi, gunakan default kosong
  }

  // 6. Ambil data Distribusi Air (fallback aman jika tabel belum dimigrasi)
  let distributionsList: Array<{
    id: string;
    city_id: string;
    target_name: string;
    target_address: string | null;
    volume_liter: number;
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
    // Tabel belum dimigrasi, gunakan default kosong
  }

  // 7. Bentuk titik penanda peta (MapPoint)
  const mapPoints: MapPoint[] = [];

  // Sumber Air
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

  // Laporan Kekeringan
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

  // Sasaran Distribusi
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

  // 8. Kompilasi data ringkasan statistik
  const stats: NationalDashboardStats = {
    totalCities: cities.length,
    activeAdmins,
    activeOfficers,
    activeDrivers,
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
    },
  };

  return (
    <NationalDashboardClient
      stats={stats}
      cities={cities}
      mapPoints={mapPoints}
      userName={user.full_name || user.email}
    />
  );
}
