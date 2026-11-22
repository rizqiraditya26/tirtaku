export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { WaterSourcesManagement } from "@/components/water-sources/WaterSourcesManagement";

export default async function SuperadminWaterSourcesPage() {
  await requireRole("superadmin");

  return <WaterSourcesManagement role="superadmin" currentCityName="Nasional" />;
}
