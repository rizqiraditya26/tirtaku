import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DroughtPredictionVerificationStatus } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/drought-predictions/[id]/verification
 * Verifikasi atau tolak laporan prediksi kekeringan.
 * Wewenang: Superadmin, Admin, dan Officer (Office).
 * Driver ditolak (403).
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

  // Driver dilarang melakukan verifikasi
  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi (Driver) tidak berwenang memverifikasi data prediksi." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  let body: {
    status?: DroughtPredictionVerificationStatus;
    note?: string;
    verify?: boolean;
  } = {};

  try {
    body = await request.json();
  } catch {
    // Body opsional
  }

  // Tentukan target status
  let targetStatus: DroughtPredictionVerificationStatus = "terverifikasi";
  if (body.status) {
    if (["menunggu_verifikasi", "terverifikasi", "ditolak"].includes(body.status)) {
      targetStatus = body.status;
    } else {
      return NextResponse.json(
        { error: "Status verifikasi tidak valid. Pilihan: menunggu_verifikasi, terverifikasi, ditolak." },
        { status: 400 }
      );
    }
  } else if (body.verify !== undefined) {
    targetStatus = body.verify ? "terverifikasi" : "menunggu_verifikasi";
  }

  const note = typeof body.note === "string" ? body.note.trim() : null;

  try {
    const supabaseAdmin = createAdminClient();

    // 1. Cek keberadaan data dan hak akses kota
    const { data: existing, error: checkErr } = await supabaseAdmin
      .from("drought_predictions")
      .select("id, city_id, village_name, verification_status")
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (checkErr || !existing) {
      return NextResponse.json(
        { error: "Data prediksi kekeringan tidak ditemukan atau telah dihapus." },
        { status: 404 }
      );
    }

    // Superadmin boleh seluruh kota; Admin dan Officer dibatasi kotanya sendiri
    if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki wewenang pada data di luar kota operasional Anda." },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const updateData: Record<string, unknown> = {
      verification_status: targetStatus,
      verified_by: targetStatus === "menunggu_verifikasi" ? null : auth.user.id,
      verified_at: targetStatus === "menunggu_verifikasi" ? null : nowIso,
      verification_notes: note,
      updated_at: nowIso,
    };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("drought_predictions")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (updateErr) {
      console.error("Gagal memperbarui status verifikasi drought prediction:", updateErr);
      return NextResponse.json(
        { error: `Gagal memperbarui status verifikasi: ${updateErr.message}` },
        { status: 500 }
      );
    }

    const statusMessage =
      targetStatus === "terverifikasi"
        ? "Laporan prediksi kekeringan berhasil diverifikasi dan masuk dalam perhitungan operasional."
        : targetStatus === "ditolak"
        ? "Laporan prediksi kekeringan ditolak dan tidak dimasukkan ke dalam perhitungan."
        : "Verifikasi dibatalkan; laporan kembali berstatus menunggu verifikasi.";

    return NextResponse.json({
      success: true,
      prediction: updated,
      verification_status: targetStatus,
      message: statusMessage,
    });
  } catch (err: unknown) {
    console.error("Error pada verifikasi prediksi kekeringan:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}
