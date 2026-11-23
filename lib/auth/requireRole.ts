import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/database";
import { ROLE_REDIRECT } from "@/types/database";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  phone?: string | null;
  city_id: string | null;
  city_name?: string | null;
}

/**
 * Memverifikasi bahwa request berasal dari pengguna dengan sesi valid.
 * Hanya memeriksa: sesi valid → profil ada.
 * Tidak memeriksa is_active, role, atau status kota.
 * Gunakan untuk halaman publik-dengan-sesi seperti reset-password.
 */
export const requireUser = cache(async (): Promise<AuthenticatedUser> => {
  await connection();

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData) {
    redirect("/login");
  }

  const userId = claimsData.claims.sub;
  const email = (claimsData.claims.email as string) ?? "";

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, full_name, phone, city_id")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    redirect("/login");
  }

  return {
    id: userId,
    email,
    role: profile.role as UserRole,
    full_name: profile.full_name,
    phone: profile.phone ?? null,
    city_id: profile.city_id,
  };
});

/**
 * Memverifikasi sesi valid DAN profil is_active = true.
 * Tidak memeriksa role spesifik atau status kota.
 * Gunakan untuk halaman yang boleh diakses semua role aktif (misal /profile).
 */
export const requireActiveUser = cache(async (): Promise<AuthenticatedUser> => {
  await connection();

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  if (claimsError || !claimsData) {
    redirect("/login");
  }

  const userId = claimsData.claims.sub;
  const email = (claimsData.claims.email as string) ?? "";

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active, full_name, phone, city_id")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    redirect("/login");
  }

  if (!profile.is_active) {
    redirect("/login");
  }

  let cityName: string | null = null;
  if (profile.role === "superadmin") {
    cityName = "Nasional";
  } else if (profile.city_id) {
    const { data: cityData } = await supabase
      .from("cities")
      .select("name")
      .eq("id", profile.city_id)
      .maybeSingle();
    cityName = cityData?.name ?? null;
  }

  return {
    id: userId,
    email,
    role: profile.role as UserRole,
    full_name: profile.full_name,
    phone: profile.phone ?? null,
    city_id: profile.city_id,
    city_name: cityName,
  };
});

/**
 * Logika internal verifikasi role yang di-memoize per-request menggunakan React cache.
 */
const checkRoleInternal = cache(
  async (requiredRoleKey: string): Promise<AuthenticatedUser> => {
    // Sinyal ke Next.js bahwa pembacaan auth dilakukan di request time
    await connection();

    const supabase = await createClient();

    // 1. Verifikasi sesi — getClaims() memvalidasi JWT claims
    const { data: claimsData, error: claimsError } =
      await supabase.auth.getClaims();

    if (claimsError || !claimsData) {
      redirect("/login");
    }

    const userId = claimsData.claims.sub;
    const email = (claimsData.claims.email as string) ?? "";

    // 2. Ambil profil dari database (sumber kebenaran role)
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active, full_name, phone, city_id")
      .eq("id", userId)
      .maybeSingle();

    if (profileError || !profile) {
      redirect("/login");
    }

    // 3. Periksa status aktif
    if (!profile.is_active) {
      redirect("/login");
    }

    // 4. Validasi role
    const role = profile.role as UserRole;
    if (!ROLE_REDIRECT[role]) {
      redirect("/login");
    }

    // 5. Periksa kesesuaian role dengan halaman yang diakses
    const allowedRoles = requiredRoleKey.split(",") as UserRole[];

    if (!allowedRoles.includes(role)) {
      // Arahkan ke dashboard sesuai role miliknya
      redirect(ROLE_REDIRECT[role]);
    }

    // 6. Validasi status operasional wilayah kota untuk non-superadmin (admin, officer, driver)
    const cityId = profile.city_id;
    let resolvedCityName: string | null = role === "superadmin" ? "Nasional" : null;

    if (role !== "superadmin") {
      if (!cityId) {
        redirect("/login");
      }

      const supabaseAdmin = createAdminClient();

      const { data: cityData, error: cityError } = await supabaseAdmin
        .from("cities")
        .select("id, name, is_active, deleted_at")
        .eq("id", cityId)
        .maybeSingle();

      if (cityError || !cityData || !cityData.is_active || cityData.deleted_at !== null) {
        // Wilayah kota nonaktif, terhapus (soft delete), atau tidak ditemukan
        redirect("/login");
      }

      resolvedCityName = cityData.name;
    }

    return {
      id: userId,
      email,
      role,
      full_name: profile.full_name,
      phone: profile.phone ?? null,
      city_id: cityId,
      city_name: resolvedCityName,
    };
  }
);

/**
 * Memverifikasi sesi pengguna dan mengambil profil dari database.
 * Di-memoize otomatis sehingga pemanggilan berulang di layout dan page dalam satu request
 * tidak mengulang query jaringan ke Supabase.
 *
 * @param requiredRole Role tunggal atau array role yang diizinkan untuk mengakses halaman ini
 * @returns Data pengguna yang sudah terverifikasi
 */
export async function requireRole(
  requiredRole: UserRole | UserRole[]
): Promise<AuthenticatedUser> {
  const allowedRoles = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
  const requiredRoleKey = [...allowedRoles].sort().join(",");
  return checkRoleInternal(requiredRoleKey);
}
