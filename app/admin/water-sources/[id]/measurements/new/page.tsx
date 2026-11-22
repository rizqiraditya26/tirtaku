export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { NewMeasurementRecordPage } from "@/components/water-sources/NewMeasurementRecordPage";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminNewMeasurementPage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <NewMeasurementRecordPage id={id} role="admin" />;
}
