export const instant = false;

import { Suspense } from "react";
import { requireRole } from "@/lib/auth/requireRole";
import { SuperadminDashboardShell } from "@/components/superadmin/SuperadminDashboardShell";

async function SuperadminAuthGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole("superadmin");

  return (
    <SuperadminDashboardShell user={user}>
      {children}
    </SuperadminDashboardShell>
  );
}

export default function SuperadminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
          <div className="animate-pulse text-sm text-slate-400">
            Memverifikasi hak akses Superadmin Nasional...
          </div>
        </div>
      }
    >
      <SuperadminAuthGate>{children}</SuperadminAuthGate>
    </Suspense>
  );
}
