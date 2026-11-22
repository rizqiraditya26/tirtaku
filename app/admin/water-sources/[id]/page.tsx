export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { WaterSourceDetailView } from "@/components/water-sources/WaterSourceDetailView";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminWaterSourceDetailPage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <WaterSourceDetailView id={id} role="admin" />;
}
