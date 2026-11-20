import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";
import { ROLE_REDIRECT } from "@/types/database";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  full_name: string | null;
  city_id: string | null;
}

/**
 * Memverifikasi sesi pengguna dan mengambil profil dari database.
 *
 * - Jika belum login → redirect ke /login
 * - Jika profil tidak ditemukan atau akun tidak aktif → redirect ke /login
 * - Jika role tidak dikenali → redirect ke /login
 * - Jika role tidak sesuai dengan requiredRole → redirect ke dashboard role miliknya
 *
 * @param requiredRole Role yang dibutuhkan untuk mengakses halaman ini
 * @returns Data pengguna yang sudah terverifikasi
 */
export async function requireRole(
  requiredRole: UserRole
): Promise<AuthenticatedUser> {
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
    .select("role, is_active, full_name, city_id")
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
  if (role !== requiredRole) {
    // Arahkan ke dashboard sesuai role miliknya
    redirect(ROLE_REDIRECT[role]);
  }

  return {
    id: userId,
    email,
    role,
    full_name: profile.full_name,
    city_id: profile.city_id,
  };
}
