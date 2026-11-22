export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateWaterSourceForm } from "@/components/water-sources/CreateWaterSourceForm";

export default async function AdminCreateWaterSourcePage() {
  const user = await requireRole("admin");

  return (
    <CreateWaterSourceForm
      role="admin"
      currentCityId={user.city_id}
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
