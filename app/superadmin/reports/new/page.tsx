export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateReportForm } from "@/components/reports/CreateReportForm";

export default async function SuperadminCreateReportPage() {
  await requireRole("superadmin");

  return <CreateReportForm role="superadmin" />;
}
