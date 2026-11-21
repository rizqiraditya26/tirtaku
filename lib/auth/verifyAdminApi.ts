import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedUser } from "./requireRole";

export interface AdminApiAuthResult {
  authorized: boolean;
  errorResponse?: { message: string; status: number };
  adminUser?: AuthenticatedUser;
  cityId?: string | null;
}

/**
 * Memvalidasi hak akses Admin untuk API Route Handlers.
 *
 * Pemeriksaan yang dilakukan:
 * 1. Memeriksa sesi dan token pengguna via Supabase getClaims().
 * 2. Mengambil profil dari database menggunakan Supabase Admin client.
 * 3. Memastikan profil ada dan is_active bernilai true.
 * 4. Memastikan role pemanggil adalah 'admin'.
 * 5. Menolak admin tanpa city_id. city_id tidak pernah diisi otomatis.
 * 6. Memastikan kota yang ditugaskan ada dan cities.is_active = true.
 */
export async function verifyAdminApi(): Promise<AdminApiAuthResult> {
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

  // 1. Ambil profil menggunakan client terautentikasi (role: authenticated)
  // yang sudah memiliki grant SELECT di database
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
        message: `Izin akses database ditolak (${profileError.message}). Jalankan: GRANT ALL ON TABLE profiles TO service_role; di SQL Editor Supabase.`,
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

  if (profile.role !== "admin") {
    return {
      authorized: false,
      errorResponse: {
        message: "Akses ditolak. Fitur ini hanya dapat diakses oleh Administrator.",
        status: 403,
      },
    };
  }

  // 5. Admin tanpa penugasan kota ditolak. city_id tidak diubah otomatis.
  const cityId = profile.city_id;

  if (!cityId) {
    return {
      authorized: false,
      errorResponse: {
        message:
          "Akun Administrator tidak memiliki penugasan wilayah kota operasional. Akses ditolak.",
        status: 403,
      },
    };
  }

  // 6. Validasi status operasional kota di tabel cities (cities.is_active = true AND cities.deleted_at IS NULL)
  // supabaseAdmin dibuat di sini, setelah seluruh validasi awal selesai.
  const supabaseAdmin = createAdminClient();
  const { data: cityData, error: cityError } = await supabaseAdmin
    .from("cities")
    .select("id, name, is_active, deleted_at")
    .eq("id", cityId)
    .maybeSingle();

  if (cityError || !cityData) {
    return {
      authorized: false,
      errorResponse: {
        message:
          "Wilayah operasional kota tidak ditemukan dalam sistem. Akses ditolak.",
        status: 403,
      },
    };
  }

  if (!cityData.is_active || cityData.deleted_at !== null) {
    return {
      authorized: false,
      errorResponse: {
        message: `Wilayah operasional ${cityData.name} saat ini berstatus nonaktif atau telah dihapus. Akses akun Administrator ditangguhkan.`,
        status: 403,
      },
    };
  }

  return {
    authorized: true,
    adminUser: {
      id: userId,
      email,
      role: "admin",
      full_name: profile.full_name,
      city_id: cityId,
    },
    cityId,
  };
}
