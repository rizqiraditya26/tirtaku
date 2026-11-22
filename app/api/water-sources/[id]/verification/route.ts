import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createClient } from "@/lib/supabase/server";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/water-sources/[id]/verification
 * Melakukan verifikasi atau pembatalan verifikasi sumber air oleh Petugas/Admin/Superadmin.
 * Menggunakan RPC public.toggle_water_source_verification.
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

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi tidak memiliki wewenang verifikasi sumber air." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  let body: { verify?: boolean; note?: string } = {};
  try {
    body = await request.json();
  } catch {
    // Body opsional, default verify true jika kosong
  }

  const verify = body.verify !== undefined ? Boolean(body.verify) : true;
  const note = typeof body.note === "string" ? body.note.trim() : null;

  try {
    const supabase = await createClient();

    const { error: rpcError } = await supabase.rpc(
      "toggle_water_source_verification",
      {
        p_water_source_id: id,
        p_verify: verify,
        p_note: note,
      }
    );

    if (rpcError) {
      console.error("Gagal menjalankan toggle_water_source_verification:", rpcError);
      return NextResponse.json(
        { error: rpcError.message || "Gagal mengubah status verifikasi sumber air." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      verification_status: verify ? "terverifikasi" : "menunggu_verifikasi",
      message: verify
        ? "Sumber air berhasil diverifikasi kelayakannya."
        : "Verifikasi kelayakan sumber air berhasil dibatalkan.",
    });
  } catch (err: unknown) {
    console.error("Error pada toggle verifikasi:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat mengubah status verifikasi." },
      { status: 500 }
    );
  }
}
