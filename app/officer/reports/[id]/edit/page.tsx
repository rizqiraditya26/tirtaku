export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { EditReportForm } from "@/components/reports/EditReportForm";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OfficerEditReportPage({ params }: PageProps) {
  await requireRole("officer");
  const { id } = await params;

  return <EditReportForm id={id} role="officer" />;
}
