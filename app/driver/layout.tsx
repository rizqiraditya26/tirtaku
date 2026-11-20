export const instant = false;

import { Suspense } from "react";
import { requireRole } from "@/lib/auth/requireRole";

async function DriverAuthGate({ children }: { children: React.ReactNode }) {
  await requireRole("driver");
  return <>{children}</>;
}

export default function DriverLayout({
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
      <DriverAuthGate>{children}</DriverAuthGate>
    </Suspense>
  );
}
