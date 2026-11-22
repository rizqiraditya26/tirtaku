export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { FleetsManagement } from "@/components/fleets/FleetsManagement";

export default async function AdminFleetsPage() {
  const user = await requireRole("admin");

  return (
    <FleetsManagement
      role="admin"
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
