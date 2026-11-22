import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
} from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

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
 * GET /api/reports/[id]
 * Mengambil detail laporan kekeringan tunggal.
 */
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: rawReport, error: fetchError } = await supabaseAdmin
    .from("drought_reports")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !rawReport) {
    return NextResponse.json(
      { error: "Laporan kekeringan tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  // Verifikasi cakupan kota
  if (!auth.isSuperadmin && rawReport.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Laporan berada di luar wilayah penugasan kota Anda." },
      { status: 403 }
    );
  }

  // Ambil nama kota
  let cityName = "Kota Tidak Diketahui";
  const { data: cityData } = await supabaseAdmin
    .from("cities")
    .select("name")
    .eq("id", rawReport.city_id)
    .maybeSingle();

  if (cityData?.name) {
    cityName = cityData.name;
  }

  // Cek apakah laporan terhubung dengan penugasan distribusi aktif/riwayat
  const { count: linkedDistributionsCount } = await supabaseAdmin
    .from("distributions")
    .select("id", { count: "exact", head: true })
    .eq("report_id", id);

  const report: DroughtReport = {
    id: rawReport.id,
    city_id: rawReport.city_id,
    city_name: cityName,
    reporter_name: rawReport.reporter_name || null,
    reporter_phone: rawReport.reporter_phone || null,
    severity: rawReport.severity as DroughtReportSeverity,
    status: rawReport.status as DroughtReportStatus,
    description: rawReport.description || null,
    latitude: rawReport.latitude !== null ? Number(rawReport.latitude) : null,
    longitude: rawReport.longitude !== null ? Number(rawReport.longitude) : null,
    address: rawReport.address || null,
    created_at: rawReport.created_at,
    updated_at: rawReport.updated_at,
  };

  return NextResponse.json({
    report,
    isLinkedToDistribution: (linkedDistributionsCount || 0) > 0,
    linkedDistributionsCount: linkedDistributionsCount || 0,
    canDelete: auth.isSuperadmin || auth.isAdmin,
  });
}

/**
 * PATCH /api/reports/[id]
 * Memperbarui data laporan kekeringan (kontak, alamat, keparahan, status, koordinat).
 *
 * Otorisasi:
 * - Superadmin: seluruh kota.
 * - Admin & Officer: kota penugasan sendiri.
 * - Driver: ditolak 403.
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("drought_reports")
    .select("id, city_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Laporan kekeringan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk laporan di luar kota Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const updatePayload: Record<string, unknown> = {};

    // Larang pengubahan city_id
    if (body.city_id !== undefined && body.city_id !== existing.city_id) {
      return NextResponse.json(
        { error: "Wilayah kota pada laporan tidak dapat dipindahkan setelah dicatat." },
        { status: 400 }
      );
    }

    // Nama Pelapor
    if (body.reporter_name !== undefined) {
      updatePayload.reporter_name =
        typeof body.reporter_name === "string" && body.reporter_name.trim().length > 0
          ? body.reporter_name.trim()
          : null;
    }

    // Nomor Telepon Pelapor
    if (body.reporter_phone !== undefined) {
      updatePayload.reporter_phone =
        typeof body.reporter_phone === "string" && body.reporter_phone.trim().length > 0
          ? body.reporter_phone.trim()
          : null;
    }

    // Alamat
    if (body.address !== undefined) {
      const cleanAddr = typeof body.address === "string" ? body.address.trim() : "";
      if (!cleanAddr || cleanAddr.length < 3) {
        return NextResponse.json(
          { error: "Alamat laporan wajib diisi minimal 3 karakter." },
          { status: 400 }
        );
      }
      updatePayload.address = cleanAddr;
    }

    // Deskripsi
    if (body.description !== undefined) {
      updatePayload.description =
        typeof body.description === "string" && body.description.trim().length > 0
          ? body.description.trim()
          : null;
    }

    // Severity
    if (body.severity !== undefined) {
      if (!VALID_SEVERITIES.includes(body.severity)) {
        return NextResponse.json(
          { error: "Tingkat keparahan tidak valid. Pilihan: rendah, sedang, tinggi, darurat." },
          { status: 400 }
        );
      }
      updatePayload.severity = body.severity;
    }

    // Status
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json(
          { error: "Status laporan tidak valid. Pilihan: menunggu, diverifikasi, ditangani, selesai." },
          { status: 400 }
        );
      }
      updatePayload.status = body.status;
    }

    // Koordinat
    if (body.latitude !== undefined || body.longitude !== undefined) {
      const latVal = body.latitude;
      const longVal = body.longitude;

      const hasLat = latVal !== null && latVal !== undefined && latVal !== "";
      const hasLong = longVal !== null && longVal !== undefined && longVal !== "";

      if (hasLat !== hasLong) {
        return NextResponse.json(
          { error: "Koordinat Latitude dan Longitude harus diisi berpasangan atau keduanya dikosongkan." },
          { status: 400 }
        );
      }

      if (hasLat && hasLong) {
        const latNum = Number(latVal);
        const longNum = Number(longVal);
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
        updatePayload.latitude = latNum;
        updatePayload.longitude = longNum;
      } else {
        updatePayload.latitude = null;
        updatePayload.longitude = null;
      }
    }

    updatePayload.updated_at = new Date().toISOString();

    const { data: updatedReport, error: updateError } = await supabaseAdmin
      .from("drought_reports")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (updateError || !updatedReport) {
      console.error("Gagal memperbarui laporan kekeringan:", updateError);
      return NextResponse.json(
        { error: updateError?.message || "Gagal memperbarui data laporan." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Data laporan kekeringan berhasil diperbarui.",
      report: updatedReport,
    });
  } catch (err) {
    console.error("Error pada PATCH /api/reports/[id]:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memperbarui data." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/reports/[id]
 * Menghapus laporan kekeringan.
 *
 * Aturan Otorisasi (task.md §4 & §6 Tahap 6):
 * - HANYA Superadmin dan Admin yang diizinkan menghapus.
 * - Officer DITOLAK (403 Forbidden).
 * - Driver DITOLAK (403 Forbidden).
 * - Relasi ke distributions.report_id otomatis menjadi NULL sesuai FK ON DELETE SET NULL.
 */
export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Hanya Superadmin dan Admin
  if (!auth.isSuperadmin && !auth.isAdmin) {
    return NextResponse.json(
      { error: "Akses ditolak: Petugas (Officer) tidak berwenang menghapus laporan kekeringan. Hanya Admin dan Superadmin yang dapat menghapus." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("drought_reports")
    .select("id, city_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Laporan kekeringan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk laporan di luar kota Anda." },
      { status: 403 }
    );
  }

  const { error: deleteError } = await supabaseAdmin
    .from("drought_reports")
    .delete()
    .eq("id", id);

  if (deleteError) {
    console.error("Gagal menghapus laporan kekeringan:", deleteError);
    return NextResponse.json(
      { error: deleteError.message || "Gagal menghapus laporan kekeringan dari basis data." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: "Laporan kekeringan berhasil dihapus dari sistem.",
  });
}
