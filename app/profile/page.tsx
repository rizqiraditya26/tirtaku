export const instant = false;

import { requireActiveUser } from "@/lib/auth/requireRole";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ProfileView } from "@/components/profile/ProfileView";

export default async function ProfilePage() {
  const user = await requireActiveUser();
  const supabase = await createClient();

  // Ambil detail profil lengkap secara defensif
  let profileData: {
    id?: string;
    full_name?: string | null;
    phone?: string | null;
    role?: string;
    city_id?: string | null;
    is_active?: boolean;
    created_at?: string;
    updated_at?: string;
  } | null = null;

  try {
    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, phone, role, city_id, is_active, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle();
    profileData = data;
  } catch {
    // Fallback jika PostgREST client gagal
  }

  if (!profileData) {
    try {
      const supabaseAdmin = createAdminClient();
      const adminRes = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, phone, role, city_id, is_active, created_at, updated_at")
        .eq("id", user.id)
        .maybeSingle();
      profileData = adminRes.data;
    } catch {
      // Abaikan error fallback
    }
  }

  let cityName: string | null = user.city_name || null;
  if (user.role === "superadmin") {
    cityName = "Nasional";
  } else if (!cityName && profileData?.city_id) {
    try {
      const { data: cityData } = await supabase
        .from("cities")
        .select("name")
        .eq("id", profileData.city_id)
        .maybeSingle();
      cityName = cityData?.name ?? null;
    } catch {
      cityName = null;
    }
  }

  const nowIso = new Date().toISOString();
  const profileDetail = {
    id: user.id,
    email: user.email,
    full_name: profileData?.full_name ?? user.full_name ?? "",
    phone: profileData?.phone ?? user.phone ?? null,
    role: profileData?.role ?? user.role,
    city_id: profileData?.city_id ?? user.city_id,
    city_name: cityName,
    is_active: profileData?.is_active ?? true,
    created_at: profileData?.created_at || nowIso,
    updated_at: profileData?.updated_at || nowIso,
  };

  return (
    <ProfileView initialUser={user} profileDetail={profileDetail} />
  );
}
