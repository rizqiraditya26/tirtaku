import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedUser } from "./requireRole";

export interface SuperadminApiAuthResult {
  authorized: boolean;
  errorResponse?: { message: string; status: number };
  superadminUser?: AuthenticatedUser;
}

/**
 * Memvalidasi hak akses Superadmin untuk API Route Handlers.
 *
 * Pemeriksaan yang dilakukan:
 * 1. Memeriksa sesi dan token pengguna via Supabase getClaims().
 * 2. Mengambil profil dari database (sumber kebenaran role).
 * 3. Memastikan profil ada dan is_active bernilai true.
 * 4. Memastikan role pemanggil adalah 'superadmin'.
 * 5. Memastikan cakupan akses berskala nasional (tidak terikat kota tertentu).
 */
export async function verifySuperadminApi(): Promise<SuperadminApiAuthResult> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData) {
    return {
      authorized: false,
      errorResponse: {
        message: "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
        status: 401,
      },
    };
  }

  const userId = claimsData.claims.sub;
  const email = (claimsData.claims.email as string) ?? "";

  // 1. Ambil profil menggunakan client terautentikasi
  let { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, full_name, city_id")
    .eq("id", userId)
    .maybeSingle();

  // Jika belum ditemukan melalui user client, coba periksa via supabaseAdmin
  if (!profile) {
    const supabaseAdmin = createAdminClient();
    const adminRes = await supabaseAdmin
      .from("profiles")
      .select("role, is_active, full_name, city_id")
      .eq("id", userId)
      .maybeSingle();

    if (adminRes.data) {
      profile = adminRes.data;
      profileError = null;
    } else if (adminRes.error && !profileError) {
      profileError = adminRes.error;
    }
  }

  if (profileError) {
    return {
      authorized: false,
      errorResponse: {
        message: `Izin akses database ditolak (${profileError.message}).`,
        status: 403,
      },
    };
  }

  if (!profile) {
    return {
      authorized: false,
      errorResponse: {
        message: "Profil akun tidak ditemukan dalam sistem.",
        status: 403,
      },
    };
  }

  if (!profile.is_active) {
    return {
      authorized: false,
      errorResponse: {
        message: "Akun Anda berstatus nonaktif. Akses ditolak.",
        status: 403,
      },
    };
  }

  if (profile.role !== "superadmin") {
    return {
      authorized: false,
      errorResponse: {
        message: "Akses ditolak. Fitur ini hanya dapat diakses oleh Superadmin Nasional.",
        status: 403,
      },
    };
  }

  return {
    authorized: true,
    superadminUser: {
      id: userId,
      email,
      role: "superadmin",
      full_name: profile.full_name,
      city_id: profile.city_id,
    },
  };
}
