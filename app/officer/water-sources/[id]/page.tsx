export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { WaterSourceDetailView } from "@/components/water-sources/WaterSourceDetailView";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OfficerWaterSourceDetailPage({ params }: PageProps) {
  await requireRole("officer");
  const { id } = await params;

  return <WaterSourceDetailView id={id} role="officer" />;
}
