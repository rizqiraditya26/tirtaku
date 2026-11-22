export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function SuperadminNewUserPage() {
  await requireRole("superadmin");
  redirect("/superadmin/users");
}
