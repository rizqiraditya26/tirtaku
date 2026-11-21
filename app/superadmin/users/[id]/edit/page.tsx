export const instant = false;

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/requireRole";
import { SuperadminEditUserForm } from "@/components/superadmin/SuperadminEditUserForm";

export const metadata: Metadata = {
  title: "Edit Pengguna Operasional — TIRTAKu",
  description: "Formulir perbaruan akun pengguna operasional tingkat nasional.",
};

export default async function SuperadminEditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("superadmin");
  const { id } = await params;

  return <SuperadminEditUserForm userId={id} />;
}
