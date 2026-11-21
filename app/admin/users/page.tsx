export const instant = false;

import type { Metadata } from "next";
import { UsersManagement } from "@/components/admin/UsersManagement";

export const metadata: Metadata = {
  title: "Manajemen Pengguna — TIRTAKu",
  description: "Kelola akun petugas dan pengemudi armada air bersih TIRTAKu Kota Semarang.",
};

export default function AdminUsersPage() {
  return <UsersManagement />;
}
