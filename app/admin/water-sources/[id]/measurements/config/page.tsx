export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { MeasurementConfigPage } from "@/components/water-sources/MeasurementConfigPage";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminMeasurementConfigRoute({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <MeasurementConfigPage id={id} role="admin" />;
}
