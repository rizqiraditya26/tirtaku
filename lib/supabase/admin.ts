import "server-only";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

/**
 * Membuat client Supabase dengan kewenangan service_role (Admin API).
 *
 * PENTING:
 * - Hanya boleh digunakan di server (Server Components, Route Handlers, Server Actions).
 * - Menggunakan SUPABASE_SERVICE_ROLE_KEY untuk bypass RLS dan mengakses Auth Admin API.
 * - Jangan pernah mengekspor atau memanggil fungsi ini di sisi client / browser.
 * - Setiap pemanggilan membuat instance baru agar tidak ada state yang bocor
 *   antar-request di lingkungan serverless/edge.
 */
export function createAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi di environment variables."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
