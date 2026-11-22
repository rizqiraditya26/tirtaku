export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { EditReportForm } from "@/components/reports/EditReportForm";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditReportPage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  return <EditReportForm id={id} role="admin" />;
}
