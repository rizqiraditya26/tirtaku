export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { WaterSourcesManagement } from "@/components/water-sources/WaterSourcesManagement";

export default async function AdminWaterSourcesPage() {
  const user = await requireRole("admin");

  return (
    <WaterSourcesManagement
      role="admin"
      currentCityName={user.city_name || "Kota Operasional"}
    />
  );
}
