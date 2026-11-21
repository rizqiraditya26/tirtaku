export const instant = false;

import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/requireRole";
import { CitiesManagement } from "@/components/superadmin/CitiesManagement";

export const metadata: Metadata = {
  title: "Daftar Wilayah Kota — Superadmin TIRTAKu",
  description: "Kelola wilayah operasional BPBD dan status aktif kota di seluruh Indonesia.",
};

export default async function SuperadminCitiesPage() {
  await requireRole("superadmin");

  return <CitiesManagement />;
}
