import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MapPoint } from "@/types/database";

// Batas koordinat teritorial Indonesia (South-West to North-East)
export const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [-11.8, 94.5], // Barat Daya: Samudra Hindia / Rote Ndao
  [6.5, 141.5],  // Timur Laut: Laut Sulawesi / Sabang / Merauke
];

// Koordinat acuan pusat wilayah kota di Indonesia jika kolom lat/lng di DB belum terisi
const KNOWN_CITY_COORDINATES: Record<string, [number, number]> = {
  semarang: [-6.9932, 110.4203],
  surakarta: [-7.5755, 110.8243],
  solo: [-7.5755, 110.8243],
  yogyakarta: [-7.7956, 110.3695],
  surabaya: [-7.2575, 112.7521],
  bandung: [-6.9175, 107.6191],
  jakarta: [-6.2088, 106.8456],
  medan: [3.5952, 98.6722],
  makassar: [-5.1477, 119.4327],
  banyumas: [-7.5146, 109.2941],
};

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

  // Acuan pangkalan posko di Kota Semarang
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

  // Offset pseudo-deterministik agar marker tidak bertumpukan tepat di satu titik
  const angle = (index * 137.5 * Math.PI) / 180;
  const radius = 0.012 + (index % 3) * 0.004;
  return [cityLat + Math.sin(angle) * radius, cityLng + Math.cos(angle) * radius];
}

function isValidCoord(lat?: number | null, lng?: number | null): boolean {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false;
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (isNaN(nLat) || isNaN(nLng)) return false;
  // Jangan membuat titik 0,0 atau placeholder kosong
  if (Math.abs(nLat) < 0.0001 && Math.abs(nLng) < 0.0001) return false;
  // Batas koordinat dunia yang valid
  if (nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) return false;
  return true;
}

/**
 * GET /api/map
 * Mengambil seluruh objek yang memiliki koordinat spasial valid:
 * - Sumber Air
 * - Laporan Kekeringan
 * - Sasaran Distribusi Air
 * - Kota Operasional (khusus Superadmin)
 * Tidak menampilkan posisi armada karena schema fleet tidak menyimpan koordinat.
 */
export async function GET(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();

    const { searchParams } = new URL(request.url);
    const requestedCityId = searchParams.get("city_id");

    const targetCityId = auth.isSuperadmin ? requestedCityId : auth.cityId;

    // Ambil daftar kota untuk penamaan dan koordinat pusat (hanya kota yang tidak terhapus)
    const { data: citiesData } = await supabaseAdmin
      .from("cities")
      .select("id, name, province, latitude, longitude, is_active, deleted_at")
      .is("deleted_at", null);

    const cities = (citiesData || []).filter((c) => !c.deleted_at);
    const nonDeletedCityIds = new Set(cities.map((c) => c.id));
    const cityMap = new Map(cities.map((c) => [c.id, c.name]));

    // Query Sumber Air
    let wsQuery = supabaseAdmin
      .from("water_sources")
      .select("id, name, raw_water_source, status, latitude, longitude, address, city_id, capacity_liter, current_volume_liter")
      .is("deleted_at", null);
    if (targetCityId) wsQuery = wsQuery.eq("city_id", targetCityId);

    // Query Laporan Kekeringan
    let drQuery = supabaseAdmin
      .from("drought_reports")
      .select("id, reporter_name, severity, status, latitude, longitude, address, city_id, description");
    if (targetCityId) drQuery = drQuery.eq("city_id", targetCityId);

    // Query Armada Tangki (Pangkalan Armada)
    let fleetsQuery = supabaseAdmin
      .from("fleets")
      .select("id, plate_number, owner_institution, base_location, capacity_liter, status, city_id")
      .is("deleted_at", null);
    if (targetCityId) fleetsQuery = fleetsQuery.eq("city_id", targetCityId);

    // Query Prediksi Risiko Kekeringan
    let dpQuery = supabaseAdmin
      .from("drought_predictions")
      .select("*")
      .is("deleted_at", null);
    if (targetCityId) dpQuery = dpQuery.eq("city_id", targetCityId);

    const [wsRes, drRes, fleetsRes, dpRes] = await Promise.all([
      wsQuery,
      drQuery,
      fleetsQuery,
      dpQuery,
    ]);

    const points: MapPoint[] = [];
    let totalWithoutCoordinates = 0;

    const basePath = auth.isSuperadmin ? "/superadmin" : auth.role === "officer" ? "/officer" : "/admin";

    // 1. Tambahkan Sumber Air yang memiliki koordinat valid (hanya dari kota non-terhapus)
    (wsRes.data || []).filter((ws) => nonDeletedCityIds.has(ws.city_id)).forEach((ws) => {
      if (isValidCoord(ws.latitude, ws.longitude)) {
        const wsRow = ws as Record<string, unknown>;
        const sourceRaw = String(wsRow.raw_water_source || wsRow.type || "air_permukaan");
        const sourceLabel = sourceRaw.replace("_", " ").toUpperCase();
        points.push({
          id: ws.id,
          type: "water_source",
          title: ws.name,
          subtitle: `${sourceLabel} • Kapasitas: ${(
            ws.capacity_liter || 0
          ).toLocaleString("id-ID")} L`,
          latitude: Number(ws.latitude),
          longitude: Number(ws.longitude),
          status: ws.status,
          cityName: cityMap.get(ws.city_id) || "Kota",
          detailUrl: `${basePath}/water-sources/${ws.id}`,
          meta: {
            type: sourceRaw,
            raw_water_source: sourceRaw,
            address: ws.address,
            volume: ws.current_volume_liter,
          },
        });
      } else {
        totalWithoutCoordinates++;
      }
    });

    // 2. Tambahkan Laporan Kekeringan yang memiliki koordinat valid (hanya dari kota non-terhapus)
    (drRes.data || []).filter((dr) => nonDeletedCityIds.has(dr.city_id)).forEach((dr) => {
      if (isValidCoord(dr.latitude, dr.longitude)) {
        points.push({
          id: dr.id,
          type: "drought_report",
          title: `Laporan: ${dr.reporter_name || "Masyarakat"}`,
          subtitle: dr.address || dr.description || "Laporan kekeringan",
          latitude: Number(dr.latitude),
          longitude: Number(dr.longitude),
          status: dr.status,
          cityName: cityMap.get(dr.city_id) || "Kota",
          detailUrl: `${basePath}/reports/${dr.id}`,
          meta: {
            severity: dr.severity,
            address: dr.address,
          },
        });
      } else {
        totalWithoutCoordinates++;
      }
    });

    // 3. Tambahkan Lokasi Pangkalan Armada (Fleets Base) (hanya dari kota non-terhapus)
    (fleetsRes.data || []).filter((f) => nonDeletedCityIds.has(f.city_id)).forEach((f, idx) => {
      const fCityId = f.city_id;
      const fCity = cities.find((c) => c.id === fCityId);
      const fCityName = cityMap.get(fCityId) || "Kota Semarang";
      const fCityLat = fCity && isValidCoord(fCity.latitude, fCity.longitude) ? Number(fCity.latitude) : -6.9932;
      const fCityLng = fCity && isValidCoord(fCity.latitude, fCity.longitude) ? Number(fCity.longitude) : 110.4203;

      const baseCoords = resolveFleetBaseCoords(f.base_location, fCityName, fCityLat, fCityLng, idx);

      points.push({
        id: `fleet-${f.id}`,
        type: "fleet_base",
        title: `Pangkalan: ${f.base_location || "Posko Siaga Armada"}`,
        subtitle: `Truk ${f.plate_number} (${f.owner_institution || "BPBD"}) • Kapasitas: ${(
          f.capacity_liter || 0
        ).toLocaleString("id-ID")} L • Status: ${f.status}`,
        latitude: baseCoords[0],
        longitude: baseCoords[1],
        status: f.status,
        cityName: fCityName,
        detailUrl: `${basePath}/fleets`,
        meta: {
          plate_number: f.plate_number,
          owner_institution: f.owner_institution,
          base_location: f.base_location,
          capacity_liter: f.capacity_liter,
          status: f.status,
        },
      });
    });

    // 4. Tambahkan Prediksi Risiko Kekeringan Wilayah (Desa / Kelurahan) - Hanya daerah potensi tinggi dan kritis (hanya dari kota non-terhapus)
    const droughtPredictionsList: Record<string, unknown>[] = [];
    (dpRes.data || []).filter((dp) => nonDeletedCityIds.has(dp.city_id)).forEach((dp) => {
      droughtPredictionsList.push({
        ...dp,
        city_name: cityMap.get(dp.city_id) || "Kota Operasional",
        latitude: Number(dp.latitude),
        longitude: Number(dp.longitude),
      });

      const isHighOrCritical =
        dp.risk_level === "darurat" ||
        dp.risk_level === "tinggi" ||
        dp.risk_level === "kritis" ||
        Number(dp.probability_7d || 0) >= 60;

      if (isHighOrCritical && isValidCoord(dp.latitude, dp.longitude)) {
        points.push({
          id: `drought-pred-${dp.id}`,
          type: "drought_prediction",
          title: dp.village_name,
          subtitle: `Peluang: ${dp.probability_7d}% (7 Hari) • ${dp.water_source_dependency}`,
          latitude: Number(dp.latitude),
          longitude: Number(dp.longitude),
          status: dp.risk_level,
          cityName: cityMap.get(dp.city_id) || "Kota",
          detailUrl: `${basePath}/map`,
          meta: {
            predictionId: dp.id,
            probability_7d: dp.probability_7d,
            probability_14d: dp.probability_14d,
            probability_21d: dp.probability_21d,
            risk_level: dp.risk_level,
            verification_status: dp.verification_status || "menunggu_verifikasi",
            water_source_dependency: dp.water_source_dependency,
            days_without_rain: dp.days_without_rain,
            citizen_reports_count: dp.citizen_reports_count,
            rainfall_anomaly_percent: dp.rainfall_anomaly_percent,
            shallow_well_dependency_percent: dp.shallow_well_dependency_percent,
            factor_hth_percent: dp.factor_hth_percent,
            factor_reports_percent: dp.factor_reports_percent,
            factor_dependency_percent: dp.factor_dependency_percent,
            factor_rainfall_anomaly_percent: dp.factor_rainfall_anomaly_percent,
          },
        });
      }
    });

    // Tentukan pusat peta (center), zoom, dan batas wilayah (maxBounds)
    let center: [number, number] = [-2.5, 118.0]; // Default pusat Indonesia
    let zoom = 5;
    let minZoom = 4;
    const maxZoom = 18;
    let bounds: [[number, number], [number, number]] = INDONESIA_BOUNDS;
    let maxBounds: [[number, number], [number, number]] = INDONESIA_BOUNDS;
    const isCityRestricted = Boolean(targetCityId);

    if (targetCityId) {
      const currentCity = cities.find((c) => c.id === targetCityId);
      let centerLat: number | null = null;
      let centerLng: number | null = null;

      if (currentCity && isValidCoord(currentCity.latitude, currentCity.longitude)) {
        centerLat = Number(currentCity.latitude);
        centerLng = Number(currentCity.longitude);
      } else if (points.length > 0) {
        centerLat = points[0].latitude;
        centerLng = points[0].longitude;
      } else if (currentCity) {
        const cityNameLower = currentCity.name.toLowerCase();
        for (const [key, coords] of Object.entries(KNOWN_CITY_COORDINATES)) {
          if (cityNameLower.includes(key)) {
            centerLat = coords[0];
            centerLng = coords[1];
            break;
          }
        }
      }

      if (centerLat === null || centerLng === null) {
        centerLat = -6.9932; // Default Semarang
        centerLng = 110.4203;
      }

      // Hitung bounding box khusus kota admin tersebut
      const allLats = [centerLat, ...points.map((p) => p.latitude)];
      const allLngs = [centerLng, ...points.map((p) => p.longitude)];
      const minLat = Math.min(...allLats);
      const maxLat = Math.max(...allLats);
      const minLng = Math.min(...allLngs);
      const maxLng = Math.max(...allLngs);

      // Berikan padding area sekitar 15-20 km agar mencakup seluruh batas administratif kota
      const deltaLat = Math.max((maxLat - minLat) * 0.35, 0.15);
      const deltaLng = Math.max((maxLng - minLng) * 0.35, 0.18);

      const cityBounds: [[number, number], [number, number]] = [
        [minLat - deltaLat, minLng - deltaLng],
        [maxLat + deltaLat, maxLng + deltaLng],
      ];

      center = [centerLat, centerLng];
      zoom = 12;
      minZoom = 11; // Batasi zoom-out agar admin tidak bisa keluar dari wilayah kotanya
      bounds = cityBounds;
      maxBounds = cityBounds;
    } else {
      // Superadmin cakupan nasional (dibatasi hanya wilayah Indonesia)
      center = [-2.5, 118.0];
      zoom = 5;
      minZoom = 4; // Batasi zoom-out agar superadmin tidak melihat seluruh dunia
      bounds = INDONESIA_BOUNDS;
      maxBounds = INDONESIA_BOUNDS;
    }

    const currentCityName = targetCityId
      ? cityMap.get(targetCityId) || auth.cityName || "Kota Operasional"
      : "Nasional (Seluruh Kota)";

    return NextResponse.json({
      points,
      totalWithCoordinates: points.length,
      totalWithoutCoordinates,
      center,
      zoom,
      minZoom,
      maxZoom,
      bounds,
      maxBounds,
      isCityRestricted,
      cityName: currentCityName,
      cities: auth.isSuperadmin ? cities.filter((c) => !c.deleted_at) : [],
      droughtPredictions: droughtPredictionsList,
    });
  } catch (error: unknown) {
    console.error("Gagal mengambil data peta:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat peta operasional.",
      },
      { status: 500 }
    );
  }
}
