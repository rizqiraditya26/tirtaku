export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { ReportsManagement } from "@/components/reports/ReportsManagement";

export default async function AdminReportsPage() {
  const user = await requireRole("admin");

  return (
    <ReportsManagement
      role="admin"
      currentCityName={user.city_name || "Kota Operasional"}
    />
  );
}
