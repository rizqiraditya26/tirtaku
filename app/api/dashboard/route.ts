import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CityDashboardStats } from "@/types/database";

/**
 * GET /api/dashboard
 * Endpoint agregasi metrik operasional untuk Dashboard Kota (Admin & Officer).
 * Menggunakan view ringkasan water_source_availability_summary dan data aktual DB.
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

    // Tentukan city_id
    const { searchParams } = new URL(request.url);
    const requestedCityId = searchParams.get("city_id");

    let targetCityId = auth.cityId;
    if (auth.isSuperadmin) {
      targetCityId = requestedCityId || auth.cityId;
    }

    if (!targetCityId) {
      return NextResponse.json(
        { error: "Kota operasional belum dikonfigurasi untuk akun ini." },
        { status: 400 }
      );
    }

    // Ambil info kota
    const { data: cityData } = await supabaseAdmin
      .from("cities")
      .select("id, name, province")
      .eq("id", targetCityId)
      .single();

    const cityName = cityData?.name || auth.cityName || "Kota Operasional";
    const province = cityData?.province || null;

    // Ambil seluruh data kota secara paralel
    const [
      sourcesRes,
      conditionSummariesRes,
      reportsRes,
      fleetsRes,
      distributionsRes,
      driversRes,
      predictionsRes,
    ] = await Promise.all([
      // 1. Sumber Air (aktif, belum dihapus)
      supabaseAdmin
        .from("water_sources")
        .select("id, name, raw_water_source, status, verification_status, deleted_at")
        .eq("city_id", targetCityId)
        .is("deleted_at", null),

      // 2. Kondisi ketersediaan dari view ringkasan
      supabaseAdmin
        .from("water_source_availability_summary")
        .select("water_source_id, overall_condition, active_parameter_count, measured_parameter_count")
        .eq("city_id", targetCityId)
        .is("deleted_at", null),

      // 3. Laporan Kekeringan
      supabaseAdmin
        .from("drought_reports")
        .select("id, reporter_name, address, severity, status, created_at")
        .eq("city_id", targetCityId)
        .order("created_at", { ascending: false }),

      // 4. Armada Truk Tangki (aktif, belum dihapus)
      supabaseAdmin
        .from("fleets")
        .select("id, plate_number, capacity_liter, status, deleted_at")
        .eq("city_id", targetCityId)
        .is("deleted_at", null),

      // 5. Distribusi Air
      supabaseAdmin
        .from("distributions")
        .select("id, target_name, target_address, scheduled_date, volume_liter, actual_volume_liter, status, driver_id, fleet_id, created_at")
        .eq("city_id", targetCityId)
        .order("scheduled_date", { ascending: false }),

      // 6. Profil Pengemudi (untuk resolusi nama pada penugasan aktif)
      supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .eq("city_id", targetCityId)
        .eq("role", "driver"),

      // 7. Prediksi Risiko Kekeringan Desa / Kelurahan
      supabaseAdmin
        .from("drought_predictions")
        .select("id, village_name, district_name, risk_level, probability_7d, days_without_rain, verification_status")
        .eq("city_id", targetCityId)
        .is("deleted_at", null),
    ]);

    const waterSources = sourcesRes.data || [];
    const conditionSummaries = conditionSummariesRes.data || [];
    const reports = reportsRes.data || [];
    const fleets = fleetsRes.data || [];
    const distributions = distributionsRes.data || [];
    const drivers = driversRes.data || [];
    const rawPredictions = predictionsRes?.data || [];

    // Hanya prediksi yang sudah terverifikasi yang masuk ke perhitungan desa kritis
    const criticalPredictions = rawPredictions.filter(
      (p) =>
        p.verification_status === "terverifikasi" &&
        (p.risk_level === "darurat" ||
          p.risk_level === "tinggi" ||
          Number(p.probability_7d || 0) >= 60)
    );
    const criticalVillagesCount = criticalPredictions.length;

    const driverMap = new Map(drivers.map((d) => [d.id, d.full_name]));
    const fleetMap = new Map(fleets.map((f) => [f.id, f.plate_number]));
    const conditionMap = new Map(
      conditionSummaries.map((c) => [c.water_source_id, c.overall_condition])
    );

    // Agregasi Sumber Air
    const wsMetrics = {
      total: waterSources.length,
      aman: 0,
      waspada: 0,
      kritis: 0,
      menunggu_verifikasi: 0,
      measurementCondition: {
        normal: 0,
        waspada: 0,
        kritis: 0,
        belum_diketahui: 0,
      },
    };

    waterSources.forEach((ws) => {
      const st = ws.status;
      if (st === "aman") wsMetrics.aman++;
      else if (st === "waspada") wsMetrics.waspada++;
      else if (st === "kritis") wsMetrics.kritis++;

      if (ws.verification_status === "menunggu") {
        wsMetrics.menunggu_verifikasi++;
      }

      const cond = conditionMap.get(ws.id);
      if (cond === "normal") wsMetrics.measurementCondition.normal++;
      else if (cond === "waspada") wsMetrics.measurementCondition.waspada++;
      else if (cond === "kritis") wsMetrics.measurementCondition.kritis++;
      else wsMetrics.measurementCondition.belum_diketahui++;
    });

    // Agregasi Laporan Kekeringan
    const drMetrics = {
      total: reports.length,
      menunggu: 0,
      diverifikasi: 0,
      ditangani: 0,
      selesai: 0,
      severity: {
        darurat: 0,
        tinggi: 0,
        sedang: 0,
        rendah: 0,
      },
    };

    reports.forEach((r) => {
      if (r.status === "menunggu") drMetrics.menunggu++;
      else if (r.status === "diverifikasi") drMetrics.diverifikasi++;
      else if (r.status === "ditangani") drMetrics.ditangani++;
      else if (r.status === "selesai") drMetrics.selesai++;

      if (r.severity === "darurat") drMetrics.severity.darurat++;
      else if (r.severity === "tinggi") drMetrics.severity.tinggi++;
      else if (r.severity === "sedang") drMetrics.severity.sedang++;
      else if (r.severity === "rendah") drMetrics.severity.rendah++;
    });

    // Agregasi Armada
    const flMetrics = {
      total: fleets.length,
      tersedia: 0,
      bertugas: 0,
      pemeliharaan: 0,
    };

    fleets.forEach((f) => {
      if (f.status === "tersedia") flMetrics.tersedia++;
      else if (f.status === "bertugas") flMetrics.bertugas++;
      else if (f.status === "pemeliharaan") flMetrics.pemeliharaan++;
    });

    // Agregasi Distribusi
    let totalPlannedVolume = 0;
    let totalActualVolume = 0;
    const distMetrics = {
      total: distributions.length,
      menunggu_verifikasi: 0,
      dijadwalkan: 0,
      proses: 0,
      selesai: 0,
      dibatalkan: 0,
      totalPlannedVolume: 0,
      totalActualVolume: 0,
    };

    distributions.forEach((d) => {
      if (d.status === "menunggu_verifikasi") distMetrics.menunggu_verifikasi++;
      else if (d.status === "dijadwalkan") distMetrics.dijadwalkan++;
      else if (d.status === "proses") distMetrics.proses++;
      else if (d.status === "selesai") distMetrics.selesai++;
      else if (d.status === "dibatalkan") distMetrics.dibatalkan++;

      // Pengiriman yang dibatalkan atau belum diverifikasi tidak dihitung ke total rencana
      if (d.volume_liter && d.status !== "dibatalkan" && d.status !== "menunggu_verifikasi") {
        totalPlannedVolume += Number(d.volume_liter);
      }
      if (d.actual_volume_liter && d.status === "selesai") {
        totalActualVolume += Number(d.actual_volume_liter);
      }
    });

    distMetrics.totalPlannedVolume = totalPlannedVolume;
    distMetrics.totalActualVolume = totalActualVolume;

    // Recent Reports (maks 5)
    const recentReports = reports.slice(0, 5).map((r) => ({
      id: r.id,
      reporter_name: r.reporter_name || "Masyarakat",
      address: r.address || "Alamat tidak dicantumkan",
      severity: r.severity,
      status: r.status,
      created_at: r.created_at,
    }));

    // Sumber air butuh perhatian (waspada, kritis, atau belum verifikasi)
    const attentionWaterSources = waterSources
      .filter(
        (ws) =>
          ws.status === "waspada" ||
          ws.status === "kritis" ||
          ws.verification_status === "menunggu" ||
          conditionMap.get(ws.id) === "waspada" ||
          conditionMap.get(ws.id) === "kritis"
      )
      .slice(0, 5)
      .map((ws) => ({
        id: ws.id,
        name: ws.name,
        raw_water_source: ws.raw_water_source || "air_permukaan",
        type: ws.raw_water_source || "air_permukaan",
        status: ws.status,
        overall_condition: conditionMap.get(ws.id) || "belum_diketahui",
      }));

    // Distribusi Aktif (dijadwalkan atau proses)
    const activeDistributions = distributions
      .filter((d) => d.status === "dijadwalkan" || d.status === "proses")
      .slice(0, 5)
      .map((d) => ({
        id: d.id,
        target_name: d.target_name,
        target_address: d.target_address,
        scheduled_date: d.scheduled_date,
        status: d.status,
        driver_name: d.driver_id ? driverMap.get(d.driver_id) || "Driver" : null,
        fleet_plate_number: d.fleet_id ? fleetMap.get(d.fleet_id) || "Truk" : null,
        volume_liter: Number(d.volume_liter) || 0,
      }));

    const stats: CityDashboardStats = {
      cityName,
      province,
      criticalVillagesCount,
      waterSources: wsMetrics,
      droughtReports: drMetrics,
      fleets: flMetrics,
      distributions: distMetrics,
      recentReports,
      attentionWaterSources,
      activeDistributions,
    };

    return NextResponse.json({ stats });
  } catch (error: unknown) {
    console.error("Gagal mengambil metrik dashboard kota:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat data dashboard.",
      },
      { status: 500 }
    );
  }
}
