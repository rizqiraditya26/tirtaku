export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { ReportDetailView } from "@/components/reports/ReportDetailView";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperadminReportDetailPage({ params }: PageProps) {
  await requireRole("superadmin");
  const { id } = await params;

  return <ReportDetailView id={id} role="superadmin" />;
}
