export const instant = false;

import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/auth/requireRole";

export default async function ReportRootDetailPage() {
  const user = await requireActiveUser();
  if (user.role === "driver") {
    redirect("/driver");
  }
  // Halaman view digantikan oleh modal pada daftar laporan
  redirect(`/${user.role}/reports`);
}
