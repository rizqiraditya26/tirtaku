import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/water-sources/[id]/status-history
 * Mengambil riwayat perubahan status operasional sumber air dari tabel water_source_status_history.
 * - Superadmin: seluruh kota
 * - Admin & Officer: hanya sumber air di kotanya sendiri
 * - Driver: DITOLAK (403)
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

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Sopir tidak berwenang mengakses riwayat status sumber air." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Verifikasi keberadaan sumber air & batas wilayah
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Ambil riwayat perubahan status operasional
  const { data: history, error: historyError } = await supabaseAdmin
    .from("water_source_status_history")
    .select(`
      id,
      water_source_id,
      old_status,
      new_status,
      changed_by,
      change_note,
      changed_at,
      changer:profiles!changed_by (
        full_name,
        role
      )
    `)
    .eq("water_source_id", id)
    .order("changed_at", { ascending: false });

  if (historyError) {
    console.error("Gagal mengambil riwayat status sumber air:", historyError);
    return NextResponse.json(
      { error: "Gagal memuat riwayat status operasional dari database." },
      { status: 500 }
    );
  }

  const formattedHistory = (history || []).map((h) => {
    // Tangani bentuk relasi changer baik berupa objek tunggal atau array
    const changerObj = Array.isArray(h.changer) ? h.changer[0] : h.changer;
    return {
      id: h.id,
      water_source_id: h.water_source_id,
      old_status: h.old_status,
      new_status: h.new_status,
      changed_by: h.changed_by,
      changed_by_name: changerObj?.full_name || "Petugas Sistem",
      changed_by_role: changerObj?.role || null,
      change_note: h.change_note || null,
      changed_at: h.changed_at,
    };
  });

  return NextResponse.json({
    success: true,
    history: formattedHistory,
  });
}
