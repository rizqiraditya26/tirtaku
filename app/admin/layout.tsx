export const instant = false;

import { Suspense } from "react";
import { requireRole } from "@/lib/auth/requireRole";
import { AdminDashboardShell } from "@/components/admin/AdminDashboardShell";

async function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const user = await requireRole("admin");

  return (
    <AdminDashboardShell user={user}>
      {children}
    </AdminDashboardShell>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="animate-pulse text-sm text-gray-500">
            Memverifikasi akses...
          </div>
        </div>
      }
    >
      <AdminAuthGate>{children}</AdminAuthGate>
    </Suspense>
  );
}
