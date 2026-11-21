export const instant = false;

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_REDIRECT } from "@/types/database";
import type { UserRole } from "@/types/database";

/**
 * Root page — / 
 * Redirect ke dashboard sesuai role jika sudah login,
 * atau ke /login jika belum.
 */
export default async function RootPage() {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  if (!claimsData) {
    redirect("/login");
  }

  const userId = claimsData.claims.sub;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    redirect("/login");
  }

  const destination = ROLE_REDIRECT[profile.role as UserRole];
  if (!destination) {
    redirect("/login");
  }

  redirect(destination);
}
