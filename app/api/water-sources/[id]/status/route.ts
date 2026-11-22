import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { WaterSourceStatus } from "@/types/database";
import { WATER_SOURCE_STATUSES } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_STATUSES: WaterSourceStatus[] = [
  "menunggu_verifikasi",
  "aman",
  "waspada",
  "kritis",
];

/**
 * POST /api/water-sources/[id]/status
 * Mengubah status operasional sumber air menggunakan RPC change_water_source_operational_status.
 * Sesuai aturan arsitektur TIRTAKu:
 * 1. Alasan perubahan (change_note) wajib diisi (1 - 1000 karakter).
 * 2. Perubahan dicatat otomatis ke dalam tabel water_source_status_history.
 * 3. Jika sumber air sedang digunakan distribusi aktif, perubahan selain "aman" akan ditolak.
 * 4. Driver ditolak 403; Admin & Officer dibatasi pada kotanya sendiri; Superadmin lintas kota.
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
      { error: "Akses ditolak: Sopir tidak berwenang mengubah status operasional sumber air." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Verifikasi keberadaan sumber air & batas wilayah
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, status, city_id")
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

  // 2. Parse payload request
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const { new_status, change_note } = body;

  // 3. Validasi status baru
  if (!new_status || typeof new_status !== "string") {
    return NextResponse.json(
      { error: "Status operasional baru wajib dipilih." },
      { status: 400 }
    );
  }

  if (!VALID_STATUSES.includes(new_status as WaterSourceStatus)) {
    return NextResponse.json(
      {
        error: `Status "${new_status}" tidak valid. Pilihan status yang diperbolehkan: ${VALID_STATUSES.join(
          ", "
        )}.`,
      },
      { status: 400 }
    );
  }

  if (new_status === waterSource.status) {
    return NextResponse.json(
      { error: `Status sumber air saat ini sudah berstatus "${new_status}".` },
      { status: 400 }
    );
  }

  // 4. Validasi alasan perubahan (wajib diisi sesuai RPC)
  if (!change_note || typeof change_note !== "string") {
    return NextResponse.json(
      { error: "Alasan perubahan status operasional wajib diisi." },
      { status: 400 }
    );
  }

  const trimmedNote = change_note.trim();
  if (trimmedNote.length === 0) {
    return NextResponse.json(
      { error: "Alasan perubahan status tidak boleh hanya berupa spasi kosong." },
      { status: 400 }
    );
  }

  if (trimmedNote.length > 1000) {
    return NextResponse.json(
      { error: "Alasan perubahan status operasional maksimal 1000 karakter." },
      { status: 400 }
    );
  }

  // 5. Eksekusi RPC change_water_source_operational_status
  // Menggunakan supabase client terautentikasi agar auth.uid() terbaca di dalam RPC
  const supabase = await createClient();
  const { error: rpcError } = await supabase.rpc(
    "change_water_source_operational_status",
    {
      p_water_source_id: id,
      p_new_status: new_status,
      p_change_note: trimmedNote,
    }
  );

  if (rpcError) {
    console.error("Gagal mengeksekusi RPC change_water_source_operational_status:", rpcError);

    // Tangani penolakan trigger distribusi aktif
    if (
      rpcError.message.includes("distribusi aktif") ||
      rpcError.message.includes("protect_active_water_source_status")
    ) {
      return NextResponse.json(
        {
          error:
            "Status sumber air tidak dapat diubah selama masih digunakan dalam penugasan distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error:
          rpcError.message ||
          "Gagal memperbarui status operasional sumber air di database.",
      },
      { status: 400 }
    );
  }

  const newStatusLabel =
    WATER_SOURCE_STATUSES.find((s) => s.value === new_status)?.label || new_status;

  return NextResponse.json({
    success: true,
    message: `Status operasional sumber air berhasil diubah menjadi "${newStatusLabel}".`,
    old_status: waterSource.status,
    new_status,
  });
}
