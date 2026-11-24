import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * PUT /api/drought-predictions/[id]
 * Memperbarui parameter prediksi kelurahan (HTH, Laporan Warga, Anomali Hujan, Ketergantungan Sumur).
 * Database trigger otomatis mengkalkulasi ulang probabilitas dan faktor SHAP.
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi (Driver) tidak berwenang mengedit data prediksi." },
      { status: 403 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();

    // 1. Cek keberadaan data dan hak akses kota
    const { data: existing, error: checkErr } = await supabaseAdmin
      .from("drought_predictions")
      .select("id, city_id, village_name")
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (checkErr || !existing) {
      return NextResponse.json(
        { error: "Data prediksi wilayah tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki wewenang pada data di kota ini." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.village_name !== undefined) updateData.village_name = String(body.village_name).trim();
    if (body.district_name !== undefined) updateData.district_name = body.district_name ? String(body.district_name).trim() : null;
    if (body.water_source_dependency !== undefined) updateData.water_source_dependency = String(body.water_source_dependency).trim();
    if (body.notes !== undefined) updateData.notes = body.notes ? String(body.notes).trim() : null;
    if (body.verification_status !== undefined) {
      if (["menunggu_verifikasi", "terverifikasi", "ditolak"].includes(body.verification_status)) {
        updateData.verification_status = body.verification_status;
        updateData.verified_by = body.verification_status === "menunggu_verifikasi" ? null : auth.user.id;
        updateData.verified_at = body.verification_status === "menunggu_verifikasi" ? null : new Date().toISOString();
      }
    }
    if (body.verification_notes !== undefined) {
      updateData.verification_notes = body.verification_notes ? String(body.verification_notes).trim() : null;
    }

    if (body.latitude !== undefined) {
      const lat =
        typeof body.latitude === "string"
          ? parseFloat(body.latitude.replace(",", ".").trim())
          : Number(body.latitude);
      if (!isNaN(lat) && lat >= -90 && lat <= 90) updateData.latitude = lat;
    }
    if (body.longitude !== undefined) {
      const lng =
        typeof body.longitude === "string"
          ? parseFloat(body.longitude.replace(",", ".").trim())
          : Number(body.longitude);
      if (!isNaN(lng) && lng >= -180 && lng <= 180) updateData.longitude = lng;
    }

    // Parameter perhitungan
    if (body.days_without_rain !== undefined && body.days_without_rain !== null) {
      const parsedHth = parseInt(String(body.days_without_rain), 10);
      updateData.days_without_rain = isNaN(parsedHth) ? 0 : Math.max(0, parsedHth);
    }
    if (body.citizen_reports_count !== undefined && body.citizen_reports_count !== null) {
      const parsedReports = parseInt(String(body.citizen_reports_count), 10);
      updateData.citizen_reports_count = isNaN(parsedReports) ? 0 : Math.max(0, parsedReports);
    }
    if (body.rainfall_anomaly_percent !== undefined && body.rainfall_anomaly_percent !== null) {
      const parsedRainfall = parseFloat(String(body.rainfall_anomaly_percent).replace(",", "."));
      updateData.rainfall_anomaly_percent = isNaN(parsedRainfall) ? 0 : parsedRainfall;
    }
    if (body.shallow_well_dependency_percent !== undefined && body.shallow_well_dependency_percent !== null) {
      const parsedWell = parseFloat(String(body.shallow_well_dependency_percent).replace(",", "."));
      updateData.shallow_well_dependency_percent = isNaN(parsedWell)
        ? 0
        : Math.min(100, Math.max(0, parsedWell));
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("drought_predictions")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (updateErr) {
      console.error("Gagal update drought prediction:", updateErr);
      return NextResponse.json(
        { error: `Gagal memperbarui data prediksi: ${updateErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      prediction: updated,
      message: "Parameter prediksi kekeringan berhasil diperbarui dan dikalkulasi ulang.",
    });
  } catch (err: unknown) {
    console.error("Error updating drought prediction:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/drought-predictions/[id]
 * Menghapus data wilayah (soft delete).
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Hanya admin dan superadmin yang boleh menghapus
  if (auth.user.role !== "admin" && auth.user.role !== "superadmin") {
    return NextResponse.json(
      { error: "Akses ditolak: Hanya Admin dan Superadmin yang dapat menghapus data prediksi." },
      { status: 403 }
    );
  }

  try {
    const supabaseAdmin = createAdminClient();

    const { data: existing, error: checkErr } = await supabaseAdmin
      .from("drought_predictions")
      .select("id, city_id")
      .eq("id", id)
      .is("deleted_at", null)
      .single();

    if (checkErr || !existing) {
      return NextResponse.json(
        { error: "Data prediksi tidak ditemukan atau telah dihapus." },
        { status: 404 }
      );
    }

    if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
      return NextResponse.json(
        { error: "Akses ditolak: Anda tidak memiliki wewenang pada data di kota ini." },
        { status: 403 }
      );
    }

    const { error: delErr } = await supabaseAdmin
      .from("drought_predictions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);

    if (delErr) {
      console.error("Gagal menghapus drought prediction:", delErr);
      return NextResponse.json(
        { error: `Gagal menghapus data: ${delErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Data wilayah berhasil dihapus.",
    });
  } catch (err: unknown) {
    console.error("Error deleting drought prediction:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}
