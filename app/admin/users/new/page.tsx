export const instant = false;

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/requireRole";
import { CreateUserForm } from "@/components/admin/CreateUserForm";

export const metadata: Metadata = {
  title: "Tambah Pengguna — TIRTAKu",
  description: "Formulir pendaftaran akun petugas atau pengemudi armada air bersih.",
};

export default async function AdminNewUserPage() {
  await requireRole("admin");

  return <CreateUserForm />;
}
