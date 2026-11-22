export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OfficerEditReportPage({ params }: PageProps) {
  await requireRole("officer");
  const { id } = await params;

  // Laporan hanya bisa dilihat dan diverifikasi (tidak ada edit manual untuk pengujian)
  redirect(`/officer/reports/${id}`);
}
