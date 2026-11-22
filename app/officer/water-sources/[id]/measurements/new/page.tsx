export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { NewMeasurementRecordPage } from "@/components/water-sources/NewMeasurementRecordPage";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OfficerNewMeasurementPage({ params }: PageProps) {
  await requireRole("officer");
  const { id } = await params;

  return <NewMeasurementRecordPage id={id} role="officer" />;
}
