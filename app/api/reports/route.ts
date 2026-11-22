import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
  City,
} from "@/types/database";

const VALID_SEVERITIES: DroughtReportSeverity[] = [
  "rendah",
  "sedang",
  "tinggi",
  "darurat",
];

const VALID_STATUSES: DroughtReportStatus[] = [
  "menunggu",
  "diverifikasi",
  "ditangani",
  "selesai",
];

/**
 * GET /api/reports
 * Mengambil daftar laporan kekeringan (aduan WhatsApp) sesuai batasan peran.
 *
 * Aturan Otorisasi & Scope (design.md §5.7 & task.md §4):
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
  const severityFilter = searchParams.get("severity");
  const statusFilter = searchParams.get("status");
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

  if (severityFilter && severityFilter !== "all" && VALID_SEVERITIES.includes(severityFilter as DroughtReportSeverity)) {
    query = query.eq("severity", severityFilter);
  }

  if (statusFilter && statusFilter !== "all" && VALID_STATUSES.includes(statusFilter as DroughtReportStatus)) {
    query = query.eq("status", statusFilter);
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
    .order("name", { ascending: true });

  const cityMap = new Map<string, string>();
  const activeCities: City[] = [];

  (citiesData || []).forEach((c) => {
    cityMap.set(c.id, c.name);
    if (c.is_active && c.deleted_at === null) {
      activeCities.push(c as City);
    }
  });

  // 3. Mapping laporan
  let reports: DroughtReport[] = (rawReports || []).map((r) => ({
    id: r.id,
    city_id: r.city_id,
    city_name: cityMap.get(r.city_id) || "Kota Tidak Diketahui",
    reporter_name: r.reporter_name || null,
    reporter_phone: r.reporter_phone || null,
    severity: r.severity as DroughtReportSeverity,
    status: r.status as DroughtReportStatus,
    description: r.description || null,
    latitude: r.latitude !== null ? Number(r.latitude) : null,
    longitude: r.longitude !== null ? Number(r.longitude) : null,
    address: r.address || null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  // 4. Filter teks pencarian jika ada
  if (search) {
    reports = reports.filter((r) => {
      const matchName = r.reporter_name?.toLowerCase().includes(search) ?? false;
      const matchPhone = r.reporter_phone?.toLowerCase().includes(search) ?? false;
      const matchAddress = r.address?.toLowerCase().includes(search) ?? false;
      const matchDesc = r.description?.toLowerCase().includes(search) ?? false;
      const matchCity = r.city_name?.toLowerCase().includes(search) ?? false;
      return matchName || matchPhone || matchAddress || matchDesc || matchCity;
    });
  }

  // 5. Hitung metrik ringkasan (KPI summary)
  let statsQuery = supabaseAdmin.from("drought_reports").select("status, severity");
  if (targetCityId) {
    statsQuery = statsQuery.eq("city_id", targetCityId);
  }
  const { data: statsData } = await statsQuery;

  const summary = {
    total: statsData?.length || 0,
    menunggu: 0,
    diverifikasi: 0,
    ditangani: 0,
    selesai: 0,
    darurat: 0,
  };

  (statsData || []).forEach((item) => {
    if (item.status === "menunggu") summary.menunggu++;
    else if (item.status === "diverifikasi") summary.diverifikasi++;
    else if (item.status === "ditangani") summary.ditangani++;
    else if (item.status === "selesai") summary.selesai++;

    if (item.severity === "darurat") summary.darurat++;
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
 * Mencatat laporan aduan warga manual dari WhatsApp (Tahap 6).
 *
 * Aturan Otorisasi & Scope:
 * - Superadmin: dapat memilih kota aktif tujuan.
 * - Admin & Officer: kota otomatis ditentukan server dari profil penugasan.
 * - Driver: ditolak 403.
 *
 * Batasan Teknis & Integritas Schema (task.md §3.4 & §6 Tahap 6):
 * - Field yang disimpan HANYA: reporter_name, reporter_phone, severity, status, description, address, latitude, longitude; city_id dari server.
 * - DILARANG menyimpan kolom kategori/channel/priority/region/attachment karena belum ada di schema database.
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
      severity,
      status,
      description,
      address,
      latitude,
      longitude,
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

    // 2. Validasi Severity
    const cleanSeverity = (severity || "sedang") as DroughtReportSeverity;
    if (!VALID_SEVERITIES.includes(cleanSeverity)) {
      return NextResponse.json(
        { error: "Tingkat keparahan (severity) tidak valid. Pilihan: rendah, sedang, tinggi, darurat." },
        { status: 400 }
      );
    }

    // 3. Validasi Status (Default: menunggu)
    const cleanStatus = (status || "menunggu") as DroughtReportStatus;
    if (!VALID_STATUSES.includes(cleanStatus)) {
      return NextResponse.json(
        { error: "Status laporan tidak valid. Pilihan: menunggu, diverifikasi, ditangani, selesai." },
        { status: 400 }
      );
    }

    // 4. Validasi Alamat (wajib ada informasi lokasi)
    const cleanAddress = typeof address === "string" ? address.trim() : "";
    if (!cleanAddress || cleanAddress.length < 3) {
      return NextResponse.json(
        { error: "Alamat atau keterangan lokasi kekeringan wajib diisi minimal 3 karakter." },
        { status: 400 }
      );
    }

    // 5. Validasi Nama Pelapor & Telepon opsional
    const cleanReporterName =
      typeof reporter_name === "string" && reporter_name.trim().length > 0
        ? reporter_name.trim()
        : null;

    const cleanReporterPhone =
      typeof reporter_phone === "string" && reporter_phone.trim().length > 0
        ? reporter_phone.trim()
        : null;

    const cleanDescription =
      typeof description === "string" && description.trim().length > 0
        ? description.trim()
        : null;

    // 6. Validasi Koordinat GPS (harus berpasangan atau keduanya null)
    let parsedLat: number | null = null;
    let parsedLong: number | null = null;

    const hasLat = latitude !== undefined && latitude !== null && latitude !== "";
    const hasLong = longitude !== undefined && longitude !== null && longitude !== "";

    if (hasLat !== hasLong) {
      return NextResponse.json(
        { error: "Koordinat Latitude dan Longitude harus diisi berpasangan atau keduanya dikosongkan." },
        { status: 400 }
      );
    }

    if (hasLat && hasLong) {
      const latNum = Number(latitude);
      const longNum = Number(longitude);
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
      parsedLat = latNum;
      parsedLong = longNum;
    }

    // 7. Simpan laporan ke database
    const { data: newReport, error: insertError } = await supabaseAdmin
      .from("drought_reports")
      .insert({
        city_id: targetCityId,
        reporter_name: cleanReporterName,
        reporter_phone: cleanReporterPhone,
        severity: cleanSeverity,
        status: cleanStatus,
        description: cleanDescription,
        address: cleanAddress,
        latitude: parsedLat,
        longitude: parsedLong,
      })
      .select()
      .single();

    if (insertError || !newReport) {
      console.error("Gagal menambahkan laporan kekeringan:", insertError);
      return NextResponse.json(
        { error: insertError?.message || "Gagal menyimpan laporan kekeringan ke basis data." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Laporan kekeringan (catatan manual WhatsApp) berhasil dicatat ke dalam sistem.",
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
