export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { ReportsManagement } from "@/components/reports/ReportsManagement";

export default async function OfficerReportsPage() {
  const user = await requireRole("officer");

  return (
    <ReportsManagement
      role="officer"
      currentCityName={user.city_name || "Kota Operasional"}
    />
  );
}
