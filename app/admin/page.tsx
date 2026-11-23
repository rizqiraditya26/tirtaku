export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CityDashboardClient } from "@/components/dashboard/CityDashboardClient";

export default async function AdminPage() {
  const user = await requireRole("admin");

  return (
    <CityDashboardClient
      role="admin"
      userName={user.full_name || user.email}
      cityName={user.city_name || "Kota Operasional"}
    />
  );
}
