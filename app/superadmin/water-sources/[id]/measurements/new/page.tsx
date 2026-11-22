export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { NewMeasurementRecordPage } from "@/components/water-sources/NewMeasurementRecordPage";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperadminNewMeasurementPage({ params }: PageProps) {
  await requireRole("superadmin");
  const { id } = await params;

  return <NewMeasurementRecordPage id={id} role="superadmin" />;
}
