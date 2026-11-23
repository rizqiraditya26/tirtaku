export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateDistributionForm } from "@/components/distributions/CreateDistributionForm";

export default async function OfficerCreateDistributionPage() {
  const user = await requireRole("officer");

  return (
    <CreateDistributionForm
      role="officer"
      currentCityId={user.city_id}
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
