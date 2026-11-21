export const instant = false;

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/requireRole";
import { SuperadminCreateUserForm } from "@/components/superadmin/SuperadminCreateUserForm";

export const metadata: Metadata = {
  title: "Tambah Pengguna Operasional — TIRTAKu",
  description: "Formulir pendaftaran akun operasional tingkat nasional.",
};

export default async function SuperadminNewUserPage() {
  await requireRole("superadmin");

  return <SuperadminCreateUserForm />;
}
