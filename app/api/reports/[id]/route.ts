import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
  WaterDischargeCondition,
} from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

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
    reporter_name: rawReport.reporter_name || "-",
    reporter_phone: rawReport.reporter_phone || "-",
    address: rawReport.address || "-",
    water_discharge_condition: (rawReport.water_discharge_condition as WaterDischargeCondition) || "sedang",
    severity: rawReport.severity as DroughtReportSeverity,
    status: (rawReport.status as DroughtReportStatus) || "menunggu_verifikasi",
    description: rawReport.description || null,
    latitude: rawReport.latitude !== null ? Number(rawReport.latitude) : null,
    longitude: rawReport.longitude !== null ? Number(rawReport.longitude) : null,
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
 * Memperbarui data laporan kekeringan jika diperlukan.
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
      const cleanName = typeof body.reporter_name === "string" ? body.reporter_name.trim() : "";
      if (!cleanName) {
        return NextResponse.json(
          { error: "Nama pelapor wajib diisi." },
          { status: 400 }
        );
      }
      updatePayload.reporter_name = cleanName;
    }

    // Nomor Telepon Pelapor
    if (body.reporter_phone !== undefined) {
      const cleanPhone = typeof body.reporter_phone === "string" ? body.reporter_phone.trim() : "";
      if (!cleanPhone) {
        return NextResponse.json(
          { error: "Nomor telepon pelapor wajib diisi." },
          { status: 400 }
        );
      }
      updatePayload.reporter_phone = cleanPhone;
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

    // Kondisi Debit Air
    if (body.water_discharge_condition !== undefined) {
      const cleanDischarge = (body.water_discharge_condition || "").trim().toLowerCase() as WaterDischargeCondition;
      if (!VALID_DISCHARGES.includes(cleanDischarge)) {
        return NextResponse.json(
          { error: "Kondisi debit air tidak valid. Pilihan: kecil, sedang, besar." },
          { status: 400 }
        );
      }
      updatePayload.water_discharge_condition = cleanDischarge;
    }

    // Deskripsi
    if (body.description !== undefined) {
      updatePayload.description =
        typeof body.description === "string" && body.description.trim().length > 0
          ? body.description.trim()
          : null;
    }

    // Status
    if (body.status !== undefined) {
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json(
          { error: "Status laporan tidak valid. Pilihan: menunggu_verifikasi, terverifikasi, ditolak." },
          { status: 400 }
        );
      }
      updatePayload.status = body.status;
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
 * Laporan dilarang dihapus: laporan hanya dapat dilihat dan diverifikasi.
 */
export async function DELETE() {
  return NextResponse.json(
    {
      error:
        "Laporan aduan tidak diizinkan untuk dihapus. Laporan hanya dapat dilihat dan diverifikasi.",
    },
    { status: 403 }
  );
}
