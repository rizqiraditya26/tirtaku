export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CityDashboardClient } from "@/components/dashboard/CityDashboardClient";

export default async function OfficerPage() {
  const user = await requireRole("officer");

  return (
    <CityDashboardClient
      role="officer"
      userName={user.full_name || user.email}
      cityName={user.city_name || "Kota Operasional"}
    />
  );
}
