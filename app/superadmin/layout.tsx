export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { AppShell } from "@/components/shell/AppShell";

export default async function SuperadminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole("superadmin");

  return <AppShell user={user}>{children}</AppShell>;
}
