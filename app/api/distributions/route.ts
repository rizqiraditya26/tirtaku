import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  WaterDistribution,
  DistributionStatus,
} from "@/types/database";

/**
 * GET /api/distributions
 * Mengambil daftar distribusi air bersih sesuai hak akses peran:
 * - Driver: hanya melihat distribusi miliknya sendiri (driver_id = auth.uid).
 * - Admin & Officer: cakupan kota penugasan.
 * - Superadmin: cakupan nasional, dapat memfilter per kota.
 */
export async function GET(request: NextRequest) {
  const auth = await verifyOperationalApi({ allowDriver: true });
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const statusFilter = searchParams.get("status");
  const driverFilter = searchParams.get("driver_id");
  const dateFilter = searchParams.get("date");
  const cityFilter = searchParams.get("city_id");

  const supabaseAdmin = createAdminClient();

  // Tentukan scope kota
  let targetCityId: string | null = null;
  if (!auth.isSuperadmin) {
    targetCityId = auth.cityId || null;
  } else if (cityFilter && cityFilter !== "all") {
    targetCityId = cityFilter;
  }

  try {
    // 1. Ambil data kota untuk Superadmin
    let cities: { id: string; name: string; province: string }[] = [];
    if (auth.isSuperadmin) {
      const { data: citiesData } = await supabaseAdmin
        .from("cities")
        .select("id, name, province")
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("name", { ascending: true });
      cities = citiesData || [];
    }

    // 2. Query Utama Distribusi
    let query = supabaseAdmin
      .from("distributions")
      .select("*")
      .order("scheduled_date", { ascending: false })
      .order("created_at", { ascending: false });

    // Scope role
    if (auth.isDriver) {
      query = query.eq("driver_id", auth.user.id);
    } else if (targetCityId) {
      query = query.eq("city_id", targetCityId);
    }

    // Filter status
    if (statusFilter && statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    // Filter driver
    if (driverFilter && driverFilter !== "all" && !auth.isDriver) {
      query = query.eq("driver_id", driverFilter);
    }

    // Filter tanggal
    if (dateFilter) {
      query = query.eq("scheduled_date", dateFilter);
    }

    const { data: distributionsData, error: distError } = await query;
    if (distError) {
      console.error("Gagal mengambil data distribusi:", distError);
      return NextResponse.json(
        { error: "Gagal mengambil daftar distribusi air." },
        { status: 500 }
      );
    }

    const allRawDistributions = distributionsData || [];

    // Kumpulkan ID relasi untuk join manual yang konsisten & efisien
    const cityIds = Array.from(new Set(allRawDistributions.map((d) => d.city_id).filter(Boolean)));
    const driverIds = Array.from(new Set(allRawDistributions.map((d) => d.driver_id).filter(Boolean)));
    const fleetIds = Array.from(new Set(allRawDistributions.map((d) => d.fleet_id).filter(Boolean)));
    const waterSourceIds = Array.from(new Set(allRawDistributions.map((d) => d.water_source_id).filter(Boolean)));
    const reportIds = Array.from(new Set(allRawDistributions.map((d) => d.report_id).filter(Boolean)));
    const creatorIds = Array.from(new Set(allRawDistributions.map((d) => d.created_by).filter(Boolean)));

    const [
      citiesRes,
      driversRes,
      fleetsRes,
      sourcesRes,
      reportsRes,
      creatorsRes,
    ] = await Promise.all([
      cityIds.length > 0
        ? supabaseAdmin.from("cities").select("id, name").in("id", cityIds).is("deleted_at", null)
        : Promise.resolve({ data: [] }),
      driverIds.length > 0
        ? supabaseAdmin.from("profiles").select("id, full_name, phone").in("id", driverIds)
        : Promise.resolve({ data: [] }),
      fleetIds.length > 0
        ? supabaseAdmin.from("fleets").select("id, plate_number, capacity_liter").in("id", fleetIds)
        : Promise.resolve({ data: [] }),
      waterSourceIds.length > 0
        ? supabaseAdmin.from("water_sources").select("id, name, status").in("id", waterSourceIds)
        : Promise.resolve({ data: [] }),
      reportIds.length > 0
        ? supabaseAdmin.from("drought_reports").select("id, reporter_name, address").in("id", reportIds)
        : Promise.resolve({ data: [] }),
      creatorIds.length > 0
        ? supabaseAdmin.from("profiles").select("id, full_name").in("id", creatorIds)
        : Promise.resolve({ data: [] }),
    ]);

    const nonDeletedCityIds = new Set((citiesRes.data || []).map((c) => c.id));
    const rawDistributions = (distributionsData || []).filter((d) => nonDeletedCityIds.has(d.city_id));

    const cityMap = new Map((citiesRes.data || []).map((c) => [c.id, c.name]));
    const driverMap = new Map((driversRes.data || []).map((d) => [d.id, d]));
    const fleetMap = new Map((fleetsRes.data || []).map((f) => [f.id, f]));
    const sourceMap = new Map((sourcesRes.data || []).map((s) => [s.id, s.name]));
    const reportMap = new Map((reportsRes.data || []).map((r) => [r.id, r]));
    const creatorMap = new Map((creatorsRes.data || []).map((c) => [c.id, c.full_name]));

    // Format & gabungkan data
    let distributions: WaterDistribution[] = rawDistributions.map((d) => {
      const driver = d.driver_id ? driverMap.get(d.driver_id) : undefined;
      const fleet = d.fleet_id ? fleetMap.get(d.fleet_id) : undefined;
      const report = d.report_id ? reportMap.get(d.report_id) : undefined;

      return {
        id: d.id,
        city_id: d.city_id,
        city_name: cityMap.get(d.city_id) || "Kota",
        driver_id: d.driver_id,
        driver_name: driver?.full_name || null,
        driver_phone: driver?.phone || null,
        fleet_id: d.fleet_id,
        fleet_plate_number: fleet?.plate_number || null,
        fleet_capacity_liter: fleet?.capacity_liter ? Number(fleet.capacity_liter) : null,
        water_source_id: d.water_source_id,
        water_source_name: d.water_source_id ? sourceMap.get(d.water_source_id) || null : null,
        report_id: d.report_id,
        report_reporter_name: report?.reporter_name || null,
        report_address: report?.address || null,
        target_name: d.target_name,
        target_address: d.target_address || null,
        volume_liter: Number(d.volume_liter),
        actual_volume_liter: d.actual_volume_liter !== null ? Number(d.actual_volume_liter) : null,
        status: d.status as DistributionStatus,
        latitude: d.latitude !== null ? Number(d.latitude) : null,
        longitude: d.longitude !== null ? Number(d.longitude) : null,
        scheduled_date: d.scheduled_date || undefined,
        notes: d.notes || null,
        distributed_at: d.distributed_at || null,
        created_by: d.created_by,
        created_by_name: d.created_by ? creatorMap.get(d.created_by) || null : null,
        created_at: d.created_at,
        updated_at: d.updated_at,
      };
    });

    // Filter teks pencarian di memory
    if (search) {
      distributions = distributions.filter((d) => {
        return (
          d.target_name.toLowerCase().includes(search) ||
          (d.target_address && d.target_address.toLowerCase().includes(search)) ||
          (d.driver_name && d.driver_name.toLowerCase().includes(search)) ||
          (d.fleet_plate_number && d.fleet_plate_number.toLowerCase().includes(search)) ||
          (d.water_source_name && d.water_source_name.toLowerCase().includes(search))
        );
      });
    }

    // Hitung ringkasan statistik
    let totalPlannedVolume = 0;
    let totalActualVolume = 0;
    const summary = {
      total: rawDistributions.length,
      menunggu_verifikasi: 0,
      dijadwalkan: 0,
      proses: 0,
      selesai: 0,
      dibatalkan: 0,
      totalPlannedVolume: 0,
      totalActualVolume: 0,
    };

    rawDistributions.forEach((d) => {
      if (d.status === "menunggu_verifikasi") summary.menunggu_verifikasi++;
      else if (d.status === "dijadwalkan") summary.dijadwalkan++;
      else if (d.status === "proses") summary.proses++;
      else if (d.status === "selesai") summary.selesai++;
      else if (d.status === "dibatalkan") summary.dibatalkan++;

      // Pengiriman yang dibatalkan tidak dihitung ke total rencana
      if (d.volume_liter && d.status !== "dibatalkan") {
        totalPlannedVolume += Number(d.volume_liter);
      }
      if (d.actual_volume_liter && d.status === "selesai") {
        totalActualVolume += Number(d.actual_volume_liter);
      }
    });

    summary.totalPlannedVolume = totalPlannedVolume;
    summary.totalActualVolume = totalActualVolume;

    // 3. Jika bukan driver, siapkan entitas relasi aktif untuk form tambah distribusi
    let availableDrivers: { id: string; full_name: string; phone: string | null; city_id: string; is_busy?: boolean }[] = [];
    let availableFleets: { id: string; plate_number: string; capacity_liter: number; city_id: string; owner_institution: string | null; is_busy?: boolean }[] = [];
    let availableWaterSources: { id: string; name: string; city_id: string; status: string }[] = [];
    let availableReports: { id: string; reporter_name: string; address: string; city_id: string }[] = [];
    let droughtPredictions: { id: string; village_name: string; district_name: string | null; latitude: number; longitude: number; probability_7d: number; risk_level: string; city_id: string }[] = [];

    if (!auth.isDriver) {
      // Driver aktif di kota (atau nasional jika superadmin)
      let drvQuery = supabaseAdmin
        .from("profiles")
        .select("id, full_name, phone, city_id")
        .eq("role", "driver")
        .eq("is_active", true);
      if (targetCityId) drvQuery = drvQuery.eq("city_id", targetCityId);
      const { data: allDrivers } = await drvQuery;

      // Ambil daftar driver yang sedang memiliki penugasan aktif (dijadwalkan atau proses)
      const { data: activeDistDrivers } = await supabaseAdmin
        .from("distributions")
        .select("driver_id")
        .in("status", ["dijadwalkan", "proses"])
        .not("driver_id", "is", null);
      const busyDriverIds = new Set((activeDistDrivers || []).map((x) => x.driver_id));

      availableDrivers = (allDrivers || []).map((d) => ({
        id: d.id,
        full_name: d.full_name,
        phone: d.phone,
        city_id: d.city_id,
        is_busy: busyDriverIds.has(d.id),
      }));

      // Armada tangki aktif di kota (belum terhapus)
      let fltQuery = supabaseAdmin
        .from("fleets")
        .select("id, plate_number, capacity_liter, city_id, owner_institution, status")
        .is("deleted_at", null);
      if (targetCityId) fltQuery = fltQuery.eq("city_id", targetCityId);
      const { data: allFleets } = await fltQuery;

      const { data: activeDistFleets } = await supabaseAdmin
        .from("distributions")
        .select("fleet_id")
        .in("status", ["dijadwalkan", "proses"])
        .not("fleet_id", "is", null);
      const busyFleetIds = new Set((activeDistFleets || []).map((x) => x.fleet_id));

      availableFleets = (allFleets || []).map((f) => ({
        id: f.id,
        plate_number: f.plate_number,
        capacity_liter: Number(f.capacity_liter),
        city_id: f.city_id,
        owner_institution: f.owner_institution,
        is_busy: busyFleetIds.has(f.id) || f.status !== "tersedia",
      }));

      // Prediksi Kekeringan untuk dropdown target tujuan (hanya yang sudah terverifikasi, tertinggi di urutan pertama, abaikan yang terhapus)
      let predQuery = supabaseAdmin
        .from("drought_predictions")
        .select("id, village_name, district_name, latitude, longitude, probability_7d, risk_level, city_id, verification_status")
        .is("deleted_at", null)
        .order("probability_7d", { ascending: false });
      if (targetCityId) predQuery = predQuery.eq("city_id", targetCityId);
      const { data: rawAllPreds } = await predQuery;

      // Hanya prediksi yang berstatus 'terverifikasi' yang boleh dijadikan sasaran distribusi
      const allPreds = (rawAllPreds || []).filter(
        (p) => p.verification_status === "terverifikasi"
      );

      // Deduplikasi data wilayah desa/kelurahan (case-insensitive)
      const seenLocs = new Set<string>();
      const uniquePreds: typeof allPreds = [];
      for (const p of allPreds || []) {
        const key = `${(p.village_name || "").trim().toLowerCase()}|${(p.district_name || "").trim().toLowerCase()}`;
        if (!seenLocs.has(key)) {
          seenLocs.add(key);
          uniquePreds.push(p);
        }
      }

      droughtPredictions = uniquePreds.map((p) => ({
        id: p.id,
        village_name: p.village_name,
        district_name: p.district_name || null,
        latitude: Number(p.latitude),
        longitude: Number(p.longitude),
        probability_7d: Number(p.probability_7d),
        risk_level: p.risk_level,
        city_id: p.city_id,
      }));

      // Sumber air berstatus aman atau normal di kota
      let srcQuery = supabaseAdmin
        .from("water_sources")
        .select("id, name, city_id, status")
        .in("status", ["aman", "normal"])
        .is("deleted_at", null);
      if (targetCityId) srcQuery = srcQuery.eq("city_id", targetCityId);
      const { data: allSources } = await srcQuery;
      availableWaterSources = allSources || [];

      // Laporan kekeringan terverifikasi di kota
      let repQuery = supabaseAdmin
        .from("drought_reports")
        .select("id, reporter_name, address, city_id")
        .eq("status", "terverifikasi");
      if (targetCityId) repQuery = repQuery.eq("city_id", targetCityId);
      const { data: allReports } = await repQuery;
      availableReports = allReports || [];
    }

    return NextResponse.json({
      distributions,
      summary,
      cities,
      availableDrivers,
      availableFleets,
      availableWaterSources,
      availableReports,
      droughtPredictions,
      isSuperadmin: auth.isSuperadmin,
      isAdmin: auth.isAdmin,
      isOfficer: auth.isOfficer,
      isDriver: auth.isDriver,
      userCityId: auth.cityId,
    });
  } catch (err: unknown) {
    console.error("Gagal proses API distributions GET:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan sistem." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/distributions
 * Membuat penugasan jadwal distribusi air baru (status awal 'dijadwalkan').
 *
 * Aturan Otorisasi & Validasi:
 * - Driver DITOLAK (403). Hanya Admin, Officer, Superadmin.
 * - city_id wajib valid dan aktif (Superadmin memilih, Admin/Officer otomatis dari profil).
 * - driver_id wajib pengemudi aktif, satu kota, dan belum memiliki distribusi aktif.
 * - fleet_id wajib armada berstatus 'tersedia', tidak terhapus, satu kota, dan belum memiliki distribusi aktif.
 * - water_source_id wajib sumber air berstatus 'aman', tidak terhapus, dan satu kota.
 * - report_id (opsional) wajib laporan terverifikasi dan satu kota.
 * - volume_liter wajib angka positif > 0.
 * - Koordinat latitude dan longitude bersifat opsional berpasangan.
 * - Setelah distribusi tersimpan, status armada otomatis disinkronkan menjadi 'bertugas'.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Pengemudi tidak berhak membuat jadwal distribusi
  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi tidak memiliki wewenang membuat jadwal distribusi." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      city_id,
      target_name,
      target_address,
      volume_liter,
      scheduled_date,
      driver_id,
      fleet_id,
      water_source_id,
      report_id,
      latitude,
      longitude,
      notes,
    } = body;

    const supabaseAdmin = createAdminClient();

    // 1. Tentukan & verifikasi targetCityId
    let targetCityId: string;
    if (auth.isSuperadmin) {
      if (!city_id || typeof city_id !== "string") {
        return NextResponse.json(
          { error: "Wilayah kota wajib dipilih untuk penjadwalan distribusi." },
          { status: 400 }
        );
      }
      targetCityId = city_id;
    } else {
      if (!auth.cityId) {
        return NextResponse.json(
          { error: "Profil akun tidak memiliki penugasan wilayah kota yang sah." },
          { status: 403 }
        );
      }
      targetCityId = auth.cityId;
    }

    // Verifikasi kota aktif dan belum dihapus
    const { data: cityData } = await supabaseAdmin
      .from("cities")
      .select("id, is_active, deleted_at")
      .eq("id", targetCityId)
      .maybeSingle();

    if (!cityData || !cityData.is_active || cityData.deleted_at !== null) {
      return NextResponse.json(
        { error: "Kota yang dipilih tidak aktif atau telah dihapus." },
        { status: 400 }
      );
    }

    // 2. Validasi Nama Target Tujuan & Alamat
    const cleanTargetName = typeof target_name === "string" ? target_name.trim() : "";
    if (!cleanTargetName || cleanTargetName.length < 3) {
      return NextResponse.json(
        { error: "Nama target tujuan distribusi wajib diisi minimal 3 karakter." },
        { status: 400 }
      );
    }

    const cleanTargetAddress =
      typeof target_address === "string" && target_address.trim().length > 0
        ? target_address.trim()
        : null;

    // 3. Validasi Volume Rencana
    const volNum = Number(volume_liter);
    if (isNaN(volNum) || volNum <= 0) {
      return NextResponse.json(
        { error: "Volume rencana distribusi air wajib berupa angka positif lebih dari 0 liter." },
        { status: 400 }
      );
    }

    // 4. Validasi Tanggal Jadwal (Opsional saat menunggu_verifikasi)
    let cleanDate: string | null = null;
    if (scheduled_date && typeof scheduled_date === "string") {
      const parsedDate = new Date(scheduled_date);
      if (!isNaN(parsedDate.getTime())) {
        cleanDate = scheduled_date;
      }
    }

    // 5. Validasi Driver
    if (!driver_id || typeof driver_id !== "string") {
      return NextResponse.json(
        { error: "Pengemudi (Driver) wajib dipilih untuk penugasan distribusi." },
        { status: 400 }
      );
    }

    const { data: driverProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, role, city_id, is_active, full_name")
      .eq("id", driver_id)
      .maybeSingle();

    if (!driverProfile) {
      return NextResponse.json(
        { error: "Pengemudi yang dipilih tidak ditemukan dalam sistem." },
        { status: 400 }
      );
    }

    if (driverProfile.role !== "driver") {
      return NextResponse.json(
        { error: "Pengguna yang dipilih bukan akun pengemudi (driver)." },
        { status: 400 }
      );
    }

    if (!driverProfile.is_active) {
      return NextResponse.json(
        { error: `Pengemudi ${driverProfile.full_name} berstatus nonaktif.` },
        { status: 400 }
      );
    }

    if (driverProfile.city_id !== targetCityId) {
      return NextResponse.json(
        { error: "Pengemudi harus berasal dari kota yang sama dengan distribusi." },
        { status: 400 }
      );
    }

    // 6. Validasi Armada (Fleet)
    if (!fleet_id || typeof fleet_id !== "string") {
      return NextResponse.json(
        { error: "Armada tangki air wajib dipilih untuk penugasan distribusi." },
        { status: 400 }
      );
    }

    const { data: fleetData } = await supabaseAdmin
      .from("fleets")
      .select("id, plate_number, city_id, status, capacity_liter, deleted_at")
      .eq("id", fleet_id)
      .maybeSingle();

    if (!fleetData) {
      return NextResponse.json(
        { error: "Armada yang dipilih tidak ditemukan." },
        { status: 400 }
      );
    }

    if (fleetData.deleted_at !== null) {
      return NextResponse.json(
        { error: `Armada ${fleetData.plate_number} telah dinonaktifkan (terhapus).` },
        { status: 400 }
      );
    }

    if (fleetData.city_id !== targetCityId) {
      return NextResponse.json(
        { error: "Armada harus berasal dari kota yang sama dengan distribusi." },
        { status: 400 }
      );
    }

    // Catatan: Pada status menunggu_verifikasi, armada dan driver yang sama dapat dipilih oleh jadwal lain
    // dan kapasitas armada diperbolehkan di bawah volume target realisasi (multi-ritase).

    // 7. Validasi Sumber Air
    if (!water_source_id || typeof water_source_id !== "string") {
      return NextResponse.json(
        { error: "Sumber air pengambilan wajib dipilih." },
        { status: 400 }
      );
    }

    const { data: sourceData } = await supabaseAdmin
      .from("water_sources")
      .select("id, name, city_id, status, deleted_at")
      .eq("id", water_source_id)
      .maybeSingle();

    if (!sourceData) {
      return NextResponse.json(
        { error: "Sumber air yang dipilih tidak ditemukan." },
        { status: 400 }
      );
    }

    if (sourceData.deleted_at !== null) {
      return NextResponse.json(
        { error: `Sumber air ${sourceData.name} telah dihapus.` },
        { status: 400 }
      );
    }

    if (sourceData.city_id !== targetCityId) {
      return NextResponse.json(
        { error: "Sumber air harus berasal dari kota yang sama dengan wilayah distribusi." },
        { status: 400 }
      );
    }

    if (!["aman", "normal"].includes(sourceData.status)) {
      return NextResponse.json(
        {
          error: `Sumber air '${sourceData.name}' berstatus '${sourceData.status}'. Hanya sumber air dengan status 'aman' atau 'normal' yang dapat digunakan untuk distribusi air bersih.`,
        },
        { status: 400 }
      );
    }

    // 8. Validasi Laporan Kekeringan (Opsional)
    let cleanReportId: string | null = null;
    if (report_id && typeof report_id === "string" && report_id.trim()) {
      cleanReportId = report_id.trim();
      const { data: reportData } = await supabaseAdmin
        .from("drought_reports")
        .select("id, city_id, status")
        .eq("id", cleanReportId)
        .maybeSingle();

      if (!reportData) {
        return NextResponse.json(
          { error: "Laporan kekeringan yang ditautkan tidak ditemukan." },
          { status: 400 }
        );
      }

      if (reportData.city_id !== targetCityId) {
        return NextResponse.json(
          { error: "Laporan kekeringan harus berasal dari kota yang sama dengan distribusi." },
          { status: 400 }
        );
      }
    }

    // 9. Validasi Koordinat Lokasi (Opsional Berpasangan)
    let latNum: number | null = null;
    let lngNum: number | null = null;
    const hasLat = latitude !== undefined && latitude !== null && latitude !== "";
    const hasLng = longitude !== undefined && longitude !== null && longitude !== "";

    if (hasLat || hasLng) {
      if (!hasLat || !hasLng) {
        return NextResponse.json(
          { error: "Koordinat latitude dan longitude target distribusi harus diisi berpasangan." },
          { status: 400 }
        );
      }
      latNum = Number(latitude);
      lngNum = Number(longitude);
      if (isNaN(latNum) || latNum < -90 || latNum > 90) {
        return NextResponse.json(
          { error: "Latitude harus berupa angka antara -90 dan 90." },
          { status: 400 }
        );
      }
      if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
        return NextResponse.json(
          { error: "Longitude harus berupa angka antara -180 dan 180." },
          { status: 400 }
        );
      }
    }

    const cleanNotes = typeof notes === "string" && notes.trim() ? notes.trim() : null;

    // 10. Simpan Distribusi (Status Awal 'menunggu_verifikasi')
    const { data: newDistribution, error: insertError } = await supabaseAdmin
      .from("distributions")
      .insert({
        city_id: targetCityId,
        target_name: cleanTargetName,
        target_address: cleanTargetAddress,
        volume_liter: volNum,
        status: "menunggu_verifikasi",
        scheduled_date: cleanDate,
        driver_id: driver_id,
        fleet_id: fleet_id,
        water_source_id: water_source_id,
        report_id: cleanReportId,
        latitude: latNum,
        longitude: lngNum,
        notes: cleanNotes,
        created_by: auth.user.id,
      })
      .select()
      .single();

    if (insertError || !newDistribution) {
      console.error("Gagal insert distribusi:", insertError);
      return NextResponse.json(
        { error: insertError?.message || "Gagal membuat draft distribusi air." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        message: "Rute distribusi baru berhasil dibuat dan menunggu verifikasi.",
        distribution: newDistribution,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("Gagal proses API distributions POST:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan sistem." },
      { status: 500 }
    );
  }
}
