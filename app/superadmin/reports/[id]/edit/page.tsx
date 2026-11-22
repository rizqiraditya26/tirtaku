export const instant = false;

import { requireRole } from "@/lib/auth/requireRole";
import { EditReportForm } from "@/components/reports/EditReportForm";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function SuperadminEditReportPage({ params }: PageProps) {
  await requireRole("superadmin");
  const { id } = await params;

  return <EditReportForm id={id} role="superadmin" />;
}
