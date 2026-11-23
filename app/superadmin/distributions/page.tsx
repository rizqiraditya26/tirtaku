export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DistributionsManagement } from "@/components/distributions/DistributionsManagement";

export default async function SuperadminDistributionsPage() {
  await requireRole("superadmin");

  return <DistributionsManagement role="superadmin" currentCityName="Nasional" />;
}
