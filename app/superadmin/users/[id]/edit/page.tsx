export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function SuperadminEditUserPage() {
  await requireRole("superadmin");
  redirect("/superadmin/users");
}
