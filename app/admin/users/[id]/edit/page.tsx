export const instant = false;

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/requireRole";
import { EditUserForm } from "@/components/admin/EditUserForm";

export const metadata: Metadata = {
  title: "Edit Pengguna — TIRTAKu",
  description: "Formulir perbaruan data akun pengguna.",
};

export default async function AdminEditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("admin");
  const { id } = await params;

  return <EditUserForm userId={id} />;
}
