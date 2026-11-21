export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { AppShell } from "@/components/shell/AppShell";

export default async function DriverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole("driver");

  return <AppShell user={user}>{children}</AppShell>;
}
