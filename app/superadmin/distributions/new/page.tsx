export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateDistributionForm } from "@/components/distributions/CreateDistributionForm";

export default async function SuperadminCreateDistributionPage() {
  await requireRole("superadmin");

  return <CreateDistributionForm role="superadmin" currentCityName="Nasional" />;
}
