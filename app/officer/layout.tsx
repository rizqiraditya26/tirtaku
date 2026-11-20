export const instant = false;

import { Suspense } from "react";
import { requireRole } from "@/lib/auth/requireRole";

async function OfficerAuthGate({ children }: { children: React.ReactNode }) {
  await requireRole("officer");
  return <>{children}</>;
}

export default function OfficerLayout({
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
      <OfficerAuthGate>{children}</OfficerAuthGate>
    </Suspense>
  );
}
