export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function AdminReportDetailPage() {
  await requireRole("admin");
  // Halaman view digantikan oleh modal pada daftar laporan
  redirect("/admin/reports");
}
