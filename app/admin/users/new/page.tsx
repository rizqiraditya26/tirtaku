export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function AdminNewUserPage() {
  await requireRole("admin");
  redirect("/admin/users");
}
