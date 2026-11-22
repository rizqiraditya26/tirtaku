import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createClient } from "@/lib/supabase/server";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/water-sources/[id]/restore
 * Memulihkan sumber air yang telah di-soft delete (khusus Superadmin).
 * Menggunakan RPC public.restore_water_source.
 */
export async function POST(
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

  if (!auth.isSuperadmin) {
    return NextResponse.json(
      { error: "Akses ditolak: Hanya Superadmin yang berwenang memulihkan sumber air terhapus." },
      { status: 403 }
    );
  }

  const { id } = await context.params;

  try {
    const supabase = await createClient();

    const { error: rpcError } = await supabase.rpc("restore_water_source", {
      p_water_source_id: id,
    });

    if (rpcError) {
      console.error("Gagal menjalankan restore_water_source:", rpcError);
      return NextResponse.json(
        { error: rpcError.message || "Gagal memulihkan sumber air." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Sumber air berhasil dipulihkan dari daftar terhapus.",
    });
  } catch (err: unknown) {
    console.error("Error pada restore sumber air:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memulihkan sumber air." },
      { status: 500 }
    );
  }
}
