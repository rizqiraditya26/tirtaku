export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DroughtPredictionMapClient } from "@/components/map/DroughtPredictionMapClient";

export default async function SuperadminMapPage() {
  await requireRole("superadmin");

  return <DroughtPredictionMapClient role="superadmin" />;
}
