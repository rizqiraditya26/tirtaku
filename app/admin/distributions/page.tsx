export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DistributionsManagement } from "@/components/distributions/DistributionsManagement";

export default async function AdminDistributionsPage() {
  const user = await requireRole("admin");

  return (
    <DistributionsManagement
      role="admin"
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
