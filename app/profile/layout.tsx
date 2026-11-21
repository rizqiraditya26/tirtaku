export const instant = false;

import { requireActiveUser } from "@/lib/auth/requireRole";
import { AppShell } from "@/components/shell/AppShell";

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireActiveUser();

  return <AppShell user={user}>{children}</AppShell>;
}
