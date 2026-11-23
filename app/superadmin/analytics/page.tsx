export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { AnalyticsClient } from "@/components/analytics/AnalyticsClient";

export default async function SuperadminAnalyticsPage() {
  await requireRole("superadmin");

  return <AnalyticsClient role="superadmin" />;
}
