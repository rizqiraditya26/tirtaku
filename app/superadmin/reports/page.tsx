export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { ReportsManagement } from "@/components/reports/ReportsManagement";

export default async function SuperadminReportsPage() {
  await requireRole("superadmin");

  return <ReportsManagement role="superadmin" />;
}
