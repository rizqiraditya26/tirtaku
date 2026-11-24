import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
  WaterDischargeCondition,
  City,
} from "@/types/database";

const VALID_STATUSES: DroughtReportStatus[] = [
  "menunggu_verifikasi",
  "terverifikasi",
  "ditolak",
];

const VALID_DISCHARGES: WaterDischargeCondition[] = [
  "kecil",
  "sedang",
  "besar",
];

/**
 * GET /api/reports
 * Mengambil daftar laporan kekeringan (aduan warga) sesuai batasan peran.
 *
 * Scope:
 * - Superadmin: cakupan nasional seluruh kota aktif, dapat memfilter per kota.
 * - Admin & Officer: cakupan kota penugasan sendiri secara ketat.
 * - Driver: ditolak 403.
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
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const statusFilter = searchParams.get("status");
  const dischargeFilter = searchParams.get("discharge");
  const cityFilter = searchParams.get("city_id");

  const supabaseAdmin = createAdminClient();

  // Tentukan scope kota
  let targetCityId: string | null = null;
  if (!auth.isSuperadmin) {
    targetCityId = auth.cityId || null;
  } else if (cityFilter && cityFilter !== "all") {
    targetCityId = cityFilter;
  }

  // 1. Query Laporan
  let query = supabaseAdmin
    .from("drought_reports")
    .select("*")
    .order("created_at", { ascending: false });

  if (targetCityId) {
    query = query.eq("city_id", targetCityId);
  }

  if (statusFilter && statusFilter !== "all" && VALID_STATUSES.includes(statusFilter as DroughtReportStatus)) {
    query = query.eq("status", statusFilter);
  }

  if (dischargeFilter && dischargeFilter !== "all" && VALID_DISCHARGES.includes(dischargeFilter as WaterDischargeCondition)) {
    query = query.eq("water_discharge_condition", dischargeFilter);
  }

  const { data: rawReports, error: reportsError } = await query;

  if (reportsError) {
    console.error("Gagal mengambil data laporan kekeringan:", reportsError);
    return NextResponse.json(
      { error: "Gagal memuat daftar laporan kekeringan dari basis data." },
      { status: 500 }
    );
  }

  // 2. Ambil daftar kota untuk mapping nama kota dan filter Superadmin
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at")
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

  // 3. Mapping laporan (hanya dari kota non-terhapus)
  let reports: DroughtReport[] = (rawReports || [])
    .filter((r) => nonDeletedCityIds.has(r.city_id))
    .map((r) => ({
    id: r.id,
    city_id: r.city_id,
    city_name: cityMap.get(r.city_id) || "Kota Tidak Diketahui",
    reporter_name: r.reporter_name || "-",
    reporter_phone: r.reporter_phone || "-",
    address: r.address || "-",
    water_discharge_condition: (r.water_discharge_condition as WaterDischargeCondition) || "sedang",
    description: r.description || null,
    status: (r.status as DroughtReportStatus) || "menunggu_verifikasi",
    severity: r.severity as DroughtReportSeverity,
    latitude: r.latitude !== null ? Number(r.latitude) : null,
    longitude: r.longitude !== null ? Number(r.longitude) : null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  // 4. Filter teks pencarian jika ada
  if (search) {
    reports = reports.filter((r) => {
      const matchName = r.reporter_name.toLowerCase().includes(search);
      const matchPhone = r.reporter_phone.toLowerCase().includes(search);
      const matchAddress = r.address.toLowerCase().includes(search);
      const matchDesc = r.description?.toLowerCase().includes(search) ?? false;
      const matchCity = r.city_name?.toLowerCase().includes(search) ?? false;
      return matchName || matchPhone || matchAddress || matchDesc || matchCity;
    });
  }

  // 5. Hitung metrik ringkasan (KPI summary - hanya dari kota non-terhapus)
  let statsQuery = supabaseAdmin.from("drought_reports").select("status, water_discharge_condition, city_id");
  if (targetCityId) {
    statsQuery = statsQuery.eq("city_id", targetCityId);
  }
  const { data: rawStatsData } = await statsQuery;
  const statsData = (rawStatsData || []).filter((r) => nonDeletedCityIds.has(r.city_id));

  const summary = {
    total: statsData?.length || 0,
    menunggu_verifikasi: 0,
    terverifikasi: 0,
    ditolak: 0,
    debit_kecil: 0,
    debit_sedang: 0,
    debit_besar: 0,
  };

  (statsData || []).forEach((item) => {
    if (item.status === "menunggu_verifikasi") summary.menunggu_verifikasi++;
    else if (item.status === "terverifikasi") summary.terverifikasi++;
    else if (item.status === "ditolak") summary.ditolak++;

    if (item.water_discharge_condition === "kecil") summary.debit_kecil++;
    else if (item.water_discharge_condition === "sedang") summary.debit_sedang++;
    else if (item.water_discharge_condition === "besar") summary.debit_besar++;
  });

  return NextResponse.json({
    reports,
    summary,
    cities: auth.isSuperadmin ? activeCities : [],
    isSuperadmin: auth.isSuperadmin,
    userCityId: auth.cityId,
  });
}

/**
 * POST /api/reports
 * Mencatat laporan aduan warga (Form Sederhana Pengujian).
 *
 * Input:
 * - reporter_name: Wajib
 * - reporter_phone: Wajib
 * - address: Wajib
 * - water_discharge_condition: Wajib ('kecil' | 'sedang' | 'besar')
 * - description: Opsional
 * - city_id: Wajib untuk superadmin, otomatis dari profile untuk admin/officer.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const supabaseAdmin = createAdminClient();

  try {
    const body = await request.json();
    const {
      reporter_name,
      reporter_phone,
      address,
      water_discharge_condition,
      description,
      city_id,
    } = body;

    // 1. Tentukan & verifikasi city_id
    let targetCityId: string;
    if (auth.isSuperadmin) {
      if (!city_id || typeof city_id !== "string") {
        return NextResponse.json(
          { error: "Wilayah kota wajib dipilih untuk pencatatan laporan." },
          { status: 400 }
        );
      }
      targetCityId = city_id;
    } else {
      if (!auth.cityId) {
        return NextResponse.json(
          { error: "Profil Anda tidak memiliki penugasan wilayah kota yang sah." },
          { status: 403 }
        );
      }
      targetCityId = auth.cityId;
    }

    // Verifikasi kota aktif dan belum terhapus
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

    // 2. Validasi Nama Pelapor (Wajib)
    const cleanReporterName = typeof reporter_name === "string" ? reporter_name.trim() : "";
    if (!cleanReporterName) {
      return NextResponse.json(
        { error: "Nama pelapor wajib diisi." },
        { status: 400 }
      );
    }

    // 3. Validasi Nomor Telepon (Wajib)
    const cleanReporterPhone = typeof reporter_phone === "string" ? reporter_phone.trim() : "";
    if (!cleanReporterPhone) {
      return NextResponse.json(
        { error: "Nomor telepon pelapor wajib diisi." },
        { status: 400 }
      );
    }

    // 4. Validasi Alamat Lengkap (Wajib)
    const cleanAddress = typeof address === "string" ? address.trim() : "";
    if (!cleanAddress || cleanAddress.length < 3) {
      return NextResponse.json(
        { error: "Alamat lengkap lokasi aduan wajib diisi minimal 3 karakter." },
        { status: 400 }
      );
    }

    // 5. Validasi Kondisi Debit Air (Wajib: kecil, sedang, besar)
    const cleanDischarge = (water_discharge_condition || "").trim().toLowerCase() as WaterDischargeCondition;
    if (!VALID_DISCHARGES.includes(cleanDischarge)) {
      return NextResponse.json(
        { error: "Kondisi debit air wajib dipilih. Pilihan: kecil, sedang, besar." },
        { status: 400 }
      );
    }

    // 6. Deskripsi (Opsional)
    const cleanDescription =
      typeof description === "string" && description.trim().length > 0
        ? description.trim()
        : null;

    // 7. Simpan laporan ke database
    const { data: newReport, error: insertError } = await supabaseAdmin
      .from("drought_reports")
      .insert({
        city_id: targetCityId,
        reporter_name: cleanReporterName,
        reporter_phone: cleanReporterPhone,
        address: cleanAddress,
        water_discharge_condition: cleanDischarge,
        description: cleanDescription,
        status: "menunggu_verifikasi",
        severity: "sedang",
      })
      .select()
      .single();

    if (insertError || !newReport) {
      console.error("Gagal menambahkan laporan aduan:", insertError);
      return NextResponse.json(
        { error: insertError?.message || "Gagal menyimpan laporan ke basis data." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Laporan aduan berhasil dicatat ke dalam sistem dengan status Menunggu Verifikasi.",
        report: newReport,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Error pada POST /api/reports:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memproses data laporan." },
      { status: 500 }
    );
  }
}
