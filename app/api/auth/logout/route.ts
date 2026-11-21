import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/logout
 * Menghapus sesi autentikasi Supabase dan cookie sesi dari server.
 */
export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.json({
    success: true,
    message: "Sesi berhasil dihapus.",
  });
}
