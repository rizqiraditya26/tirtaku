export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { AnalyticsClient } from "@/components/analytics/AnalyticsClient";

export default async function AdminAnalyticsPage() {
  await requireRole("admin");

  return <AnalyticsClient role="admin" />;
}
