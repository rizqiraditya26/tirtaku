export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { SuperadminUsersManagement } from "@/components/superadmin/SuperadminUsersManagement";

export default async function SuperadminUsersPage() {
  await requireRole("superadmin");

  return <SuperadminUsersManagement />;
}
