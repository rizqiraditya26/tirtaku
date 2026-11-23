export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { AnalyticsClient } from "@/components/analytics/AnalyticsClient";

export default async function OfficerAnalyticsPage() {
  await requireRole("officer");

  return <AnalyticsClient role="officer" />;
}
