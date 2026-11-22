export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { FleetsManagement } from "@/components/fleets/FleetsManagement";

export default async function SuperadminFleetsPage() {
  await requireRole("superadmin");

  return <FleetsManagement role="superadmin" />;
}
