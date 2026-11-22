import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DroughtReportStatus } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_STATUSES: DroughtReportStatus[] = [
  "menunggu_verifikasi",
  "terverifikasi",
  "ditolak",
];

/**
 * POST /api/reports/[id]/status
 * Pengubahan cepat status laporan kekeringan (Verifikasi / Tolak oleh petugas).
 */
export async function POST(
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

  const { data: report, error: fetchError } = await supabaseAdmin
    .from("drought_reports")
    .select("id, city_id, status")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !report) {
    return NextResponse.json(
      { error: "Laporan kekeringan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && report.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk laporan di luar kota Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { status: newStatus } = body;

    if (!newStatus || !VALID_STATUSES.includes(newStatus as DroughtReportStatus)) {
      return NextResponse.json(
        { error: "Status laporan tidak valid. Pilihan: menunggu_verifikasi, terverifikasi, ditolak." },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("drought_reports")
      .update({
        status: newStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updateError) {
      console.error("Gagal mengubah status laporan:", updateError);
      return NextResponse.json(
        { error: updateError.message || "Gagal memperbarui status laporan." },
        { status: 500 }
      );
    }

    const labelStatus =
      newStatus === "terverifikasi"
        ? "Terverifikasi"
        : newStatus === "ditolak"
        ? "Ditolak"
        : "Menunggu Verifikasi";

    return NextResponse.json({
      success: true,
      message: `Status laporan aduan berhasil diubah menjadi "${labelStatus}".`,
      status: newStatus,
    });
  } catch (err) {
    console.error("Error pada POST /api/reports/[id]/status:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}
