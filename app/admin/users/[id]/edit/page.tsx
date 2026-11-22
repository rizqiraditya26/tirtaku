export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function AdminEditUserPage() {
  await requireRole("admin");
  redirect("/admin/users");
}
