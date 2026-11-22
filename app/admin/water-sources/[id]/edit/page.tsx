export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { EditWaterSourceForm } from "@/components/water-sources/EditWaterSourceForm";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditWaterSourcePage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <EditWaterSourceForm id={id} role="admin" />;
}
