export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { CreateWaterSourceForm } from "@/components/water-sources/CreateWaterSourceForm";

export default async function SuperadminCreateWaterSourcePage() {
  await requireRole("superadmin");

  return <CreateWaterSourceForm role="superadmin" />;
}
