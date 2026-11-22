export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminEditReportPage({ params }: PageProps) {
  await requireRole("admin");
  const { id } = await params;

  // Laporan hanya bisa dilihat dan diverifikasi (tidak ada edit manual untuk pengujian)
  redirect(`/admin/reports/${id}`);
}
