export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateWaterSourceForm } from "@/components/water-sources/CreateWaterSourceForm";

export default async function OfficerCreateWaterSourcePage() {
  const user = await requireRole("officer");

  return (
    <CreateWaterSourceForm
      role="officer"
      currentCityId={user.city_id}
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
