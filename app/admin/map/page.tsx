export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DroughtPredictionMapClient } from "@/components/map/DroughtPredictionMapClient";

export default async function AdminMapPage() {
  await requireRole("admin");

  return <DroughtPredictionMapClient role="admin" />;
}
