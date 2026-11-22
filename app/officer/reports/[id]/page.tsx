export const instant = false;

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/requireRole";

export default async function OfficerReportDetailPage() {
  await requireRole("officer");
  // Halaman view digantikan oleh modal pada daftar laporan
  redirect("/officer/reports");
}
