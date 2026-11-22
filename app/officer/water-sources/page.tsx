export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { WaterSourcesManagement } from "@/components/water-sources/WaterSourcesManagement";

export default async function OfficerWaterSourcesPage() {
  const user = await requireRole("officer");

  return (
    <WaterSourcesManagement
      role="officer"
      currentCityName={user.city_name || "Kota Operasional"}
    />
  );
}
