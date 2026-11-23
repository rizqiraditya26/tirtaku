export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { DriverTasksList } from "@/components/driver/DriverTasksList";

export default async function DriverTasksPage() {
  await requireRole("driver");

  return <DriverTasksList />;
}
