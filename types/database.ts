export type UserRole = "admin" | "officer" | "driver";

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  city_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const ROLE_REDIRECT: Record<UserRole, string> = {
  admin: "/admin",
  officer: "/officer",
  driver: "/driver",
};
