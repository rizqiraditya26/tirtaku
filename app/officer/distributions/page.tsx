export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DistributionsManagement } from "@/components/distributions/DistributionsManagement";

export default async function OfficerDistributionsPage() {
  const user = await requireRole("officer");

  return (
    <DistributionsManagement
      role="officer"
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
