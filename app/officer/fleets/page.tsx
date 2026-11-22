export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { FleetsManagement } from "@/components/fleets/FleetsManagement";

export default async function OfficerFleetsPage() {
  const user = await requireRole("officer");

  return (
    <FleetsManagement
      role="officer"
      currentCityName={user.city_name || "Kota Penugasan"}
    />
  );
}
