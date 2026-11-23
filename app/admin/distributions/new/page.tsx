export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateDistributionForm } from "@/components/distributions/CreateDistributionForm";

export default async function AdminCreateDistributionPage() {
  const user = await requireRole("admin");

  return (
    <CreateDistributionForm
      role="admin"
      currentCityId={user.city_id}
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
