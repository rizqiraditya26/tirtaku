export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function SuperadminReportDetailPage() {
  await requireRole("superadmin");
  // Halaman view digantikan oleh modal pada daftar laporan
  redirect("/superadmin/reports");
}
