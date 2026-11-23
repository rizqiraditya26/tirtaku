"use client";

import type { CityDashboardStats } from "@/types/database";

interface CityDashboardClientProps {
  role: "admin" | "officer" | "superadmin";
  initialStats?: CityDashboardStats | null;
  userName?: string;
  cityName?: string;
}

export function CityDashboardClient({}: CityDashboardClientProps) {
  return (
    <div className="space-y-6">
      {/* Konten dashboard telah dikosongkan */}
    </div>
  );
}
