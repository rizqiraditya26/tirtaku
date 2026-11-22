export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { ReportDetailView } from "@/components/reports/ReportDetailView";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminReportDetailPage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <ReportDetailView id={id} role="admin" />;
}
