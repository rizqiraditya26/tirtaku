export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { MeasurementConfigPage } from "@/components/water-sources/MeasurementConfigPage";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OfficerMeasurementConfigRoute({ params }: PageProps) {
  await requireRole("officer");
  const { id } = await params;

  return <MeasurementConfigPage id={id} role="officer" />;
}
