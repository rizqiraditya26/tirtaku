import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AnalyticsData } from "@/types/database";

/**
 * GET /api/analytics
 * Mengambil ringkasan statistik dan tren aktual untuk modul Analitik:
 * - Tren Laporan per tanggal dibuat (created_at)
 * - Tren Distribusi per tanggal jadwal (scheduled_date) dan status
 * - Total volume rencana vs aktual
 * - Komposisi status sumber air, armada, laporan, dan distribusi saat ini
 * Strictly data-driven: tidak membuat tren historis tanpa data riwayat di database.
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

    // Ambil info kota
    const { data: citiesData } = await supabaseAdmin
      .from("cities")
      .select("id, name, province, is_active, deleted_at");

    const cities = citiesData || [];
    const cityMap = new Map(cities.map((c) => [c.id, c.name]));

    // Query Laporan Kekeringan
    let drQuery = supabaseAdmin
      .from("drought_reports")
      .select("id, severity, status, created_at, city_id");
    if (targetCityId) drQuery = drQuery.eq("city_id", targetCityId);

    // Query Distribusi Air
    let distQuery = supabaseAdmin
      .from("water_distributions")
      .select("id, status, scheduled_date, volume_liter, actual_volume_liter, created_at, city_id");
    if (targetCityId) distQuery = distQuery.eq("city_id", targetCityId);

    // Query Sumber Air (aktif)
    let wsQuery = supabaseAdmin
      .from("water_sources")
      .select("id, status, verification_status, city_id")
      .is("deleted_at", null);
    if (targetCityId) wsQuery = wsQuery.eq("city_id", targetCityId);

    // Query View Kondisi Pengukuran
    let condQuery = supabaseAdmin
      .from("water_source_availability_summary")
      .select("water_source_id, overall_condition, city_id")
      .is("deleted_at", null);
    if (targetCityId) condQuery = condQuery.eq("city_id", targetCityId);

    // Query Armada (aktif)
    let flQuery = supabaseAdmin
      .from("fleets")
      .select("id, status, city_id")
      .is("deleted_at", null);
    if (targetCityId) flQuery = flQuery.eq("city_id", targetCityId);

    const [drRes, distRes, wsRes, condRes, flRes] = await Promise.all([
      drQuery,
      distQuery,
      wsQuery,
      condQuery,
      flQuery,
    ]);

    const reports = drRes.data || [];
    const distributions = distRes.data || [];
    const waterSources = wsRes.data || [];
    const conditions = condRes.data || [];
    const fleets = flRes.data || [];

    // 1. Tren Laporan per Tanggal Dibuat (created_at)
    const reportDateMap = new Map<string, number>();
    reports.forEach((r) => {
      if (r.created_at) {
        const d = r.created_at.split("T")[0];
        reportDateMap.set(d, (reportDateMap.get(d) || 0) + 1);
      }
    });

    const sortedReportDates = Array.from(reportDateMap.keys()).sort();
    const reportsTrend = sortedReportDates.map((date) => ({
      date,
      count: reportDateMap.get(date) || 0,
    }));

    // 2. Tren Distribusi per Tanggal Jadwal (scheduled_date) & Status
    const distDateMap = new Map<
      string,
      { dijadwalkan: number; proses: number; selesai: number; dibatalkan: number }
    >();

    distributions.forEach((d) => {
      const date = d.scheduled_date || d.created_at?.split("T")[0] || "Unknown";
      if (!distDateMap.has(date)) {
        distDateMap.set(date, { dijadwalkan: 0, proses: 0, selesai: 0, dibatalkan: 0 });
      }
      const entry = distDateMap.get(date)!;
      if (d.status === "dijadwalkan") entry.dijadwalkan++;
      else if (d.status === "proses") entry.proses++;
      else if (d.status === "selesai") entry.selesai++;
      else if (d.status === "dibatalkan") entry.dibatalkan++;
    });

    const sortedDistDates = Array.from(distDateMap.keys()).sort();
    const distributionsTrend = sortedDistDates.map((date) => ({
      date,
      ...distDateMap.get(date)!,
    }));

    // 3. Komposisi Sumber Air
    const wsComp = {
      status: { aman: 0, waspada: 0, kritis: 0, menunggu_verifikasi: 0 },
      condition: { normal: 0, waspada: 0, kritis: 0, belum_diketahui: 0 },
    };

    waterSources.forEach((ws) => {
      if (ws.status === "aman") wsComp.status.aman++;
      else if (ws.status === "waspada") wsComp.status.waspada++;
      else if (ws.status === "kritis") wsComp.status.kritis++;

      if (ws.verification_status === "menunggu") {
        wsComp.status.menunggu_verifikasi++;
      }
    });

    conditions.forEach((c) => {
      if (c.overall_condition === "normal") wsComp.condition.normal++;
      else if (c.overall_condition === "waspada") wsComp.condition.waspada++;
      else if (c.overall_condition === "kritis") wsComp.condition.kritis++;
      else wsComp.condition.belum_diketahui++;
    });

    // 4. Komposisi Armada
    const flComp = { tersedia: 0, bertugas: 0, pemeliharaan: 0 };
    fleets.forEach((f) => {
      if (f.status === "tersedia") flComp.tersedia++;
      else if (f.status === "bertugas") flComp.bertugas++;
      else if (f.status === "pemeliharaan") flComp.pemeliharaan++;
    });

    // 5. Komposisi Severity Laporan
    const drSevComp = { darurat: 0, tinggi: 0, sedang: 0, rendah: 0 };
    reports.forEach((r) => {
      if (r.severity === "darurat") drSevComp.darurat++;
      else if (r.severity === "tinggi") drSevComp.tinggi++;
      else if (r.severity === "sedang") drSevComp.sedang++;
      else if (r.severity === "rendah") drSevComp.rendah++;
    });

    // 6. Komposisi Status Distribusi
    const distStatComp = { dijadwalkan: 0, proses: 0, selesai: 0, dibatalkan: 0 };
    let totalPlannedVolume = 0;
    let totalActualVolume = 0;

    distributions.forEach((d) => {
      if (d.status === "dijadwalkan") distStatComp.dijadwalkan++;
      else if (d.status === "proses") distStatComp.proses++;
      else if (d.status === "selesai") distStatComp.selesai++;
      else if (d.status === "dibatalkan") distStatComp.dibatalkan++;

      // Pengiriman yang dibatalkan tidak dihitung ke volume rencana
      if (d.volume_liter && d.status !== "dibatalkan") {
        totalPlannedVolume += Number(d.volume_liter);
      }
      if (d.actual_volume_liter && d.status === "selesai") {
        totalActualVolume += Number(d.actual_volume_liter);
      }
    });

    const cityName = targetCityId
      ? cityMap.get(targetCityId) || auth.cityName || "Kota Operasional"
      : "Nasional (Seluruh Wilayah)";

    const analytics: AnalyticsData = {
      cityName,
      isNational: auth.isSuperadmin && !targetCityId,
      reportsTrend,
      distributionsTrend,
      waterSourcesComposition: wsComp,
      fleetsComposition: flComp,
      reportsSeverityComposition: drSevComp,
      distributionsStatusComposition: distStatComp,
      volumeComparison: {
        planned: totalPlannedVolume,
        actual: totalActualVolume,
      },
    };

    return NextResponse.json({
      analytics,
      cities: auth.isSuperadmin ? cities.filter((c) => !c.deleted_at) : [],
    });
  } catch (error: unknown) {
    console.error("Gagal mengambil data analitik:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat data analitik.",
      },
      { status: 500 }
    );
  }
}
