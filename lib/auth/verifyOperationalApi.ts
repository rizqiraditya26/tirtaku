import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthenticatedUser } from "./requireRole";
import type { UserRole } from "@/types/database";

export interface OperationalApiAuthResult {
  authorized: boolean;
  errorResponse?: { message: string; status: number };
  user?: AuthenticatedUser;
  cityId?: string | null;
  cityName?: string | null;
  role?: UserRole;
  isSuperadmin: boolean;
  isAdmin: boolean;
  isOfficer: boolean;
  isDriver?: boolean;
}

/**
 * Memvalidasi hak akses peran operasional (Superadmin, Admin, Officer, atau Driver opsional) untuk API Route Handlers.
 *
 * Aturan verifikasi:
 * 1. Memeriksa sesi dan token via getClaims().
 * 2. Mengambil profil dari database profiles (sumber kebenaran role).
 * 3. Memastikan profil aktif (is_active = true).
 * 4. Memastikan role pemanggil salah satu dari: 'superadmin', 'admin', 'officer' (atau 'driver' jika allowDriver = true).
 * 5. Untuk admin, officer, dan driver: wajib memiliki penugasan city_id, dan kota harus berstatus
 *    aktif serta belum dihapus (cities.is_active = true AND cities.deleted_at IS NULL).
 * 6. Untuk superadmin: memiliki cakupan nasional (cityId null atau opsional filter).
 */
export async function verifyOperationalApi(options?: {
  allowDriver?: boolean;
}): Promise<OperationalApiAuthResult> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message: "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
        status: 401,
      },
    };
  }

  const userId = claimsData.claims.sub;
  const email = (claimsData.claims.email as string) ?? "";

  // 1. Ambil profil pengguna
  let { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, full_name, phone, city_id")
    .eq("id", userId)
    .maybeSingle();

  if (!profile) {
    const supabaseAdmin = createAdminClient();
    const adminRes = await supabaseAdmin
      .from("profiles")
      .select("role, is_active, full_name, phone, city_id")
      .eq("id", userId)
      .maybeSingle();

    if (adminRes.data) {
      profile = adminRes.data;
      profileError = null;
    } else if (adminRes.error && !profileError) {
      profileError = adminRes.error;
    }
  }

  if (profileError || !profile) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message: "Profil akun tidak ditemukan dalam sistem.",
        status: 403,
      },
    };
  }

  if (!profile.is_active) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message: "Akun Anda berstatus nonaktif. Akses ditolak.",
        status: 403,
      },
    };
  }

  const role = profile.role as UserRole;
  const isSuperadmin = role === "superadmin";
  const isAdmin = role === "admin";
  const isOfficer = role === "officer";
  const isDriver = role === "driver";

  const isRoleAllowed =
    isSuperadmin || isAdmin || isOfficer || (options?.allowDriver && isDriver);

  if (!isRoleAllowed) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message:
          "Akses ditolak. Fitur operasional ini hanya dapat diakses oleh Administrator, Petugas, atau Superadmin.",
        status: 403,
      },
    };
  }

  // Jika Superadmin, cakupan nasional
  if (isSuperadmin) {
    return {
      authorized: true,
      isSuperadmin: true,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      role: "superadmin",
      cityId: null,
      cityName: "Nasional",
      user: {
        id: userId,
        email,
        role: "superadmin",
        full_name: profile.full_name,
        phone: profile.phone ?? null,
        city_id: null,
        city_name: "Nasional",
      },
    };
  }

  // Untuk Admin, Officer, dan Driver: wajib ada city_id yang valid & aktif
  const cityId = profile.city_id;
  if (!cityId) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message:
          "Akun operasional tidak memiliki penugasan wilayah kota. Akses ditolak.",
        status: 403,
      },
    };
  }

  const supabaseAdmin = createAdminClient();
  const { data: cityData, error: cityError } = await supabaseAdmin
    .from("cities")
    .select("id, name, is_active, deleted_at")
    .eq("id", cityId)
    .maybeSingle();

  if (cityError || !cityData) {
    return {
      authorized: false,
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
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
      isSuperadmin: false,
      isAdmin: false,
      isOfficer: false,
      isDriver: false,
      errorResponse: {
        message: `Wilayah operasional ${cityData.name} saat ini berstatus nonaktif atau telah dihapus. Akses operasional ditangguhkan.`,
        status: 403,
      },
    };
  }

  return {
    authorized: true,
    isSuperadmin: false,
    isAdmin,
    isOfficer,
    isDriver,
    role,
    cityId,
    cityName: cityData.name,
    user: {
      id: userId,
      email,
      role,
      full_name: profile.full_name,
      phone: profile.phone ?? null,
      city_id: cityId,
      city_name: cityData.name,
    },
  };
}
