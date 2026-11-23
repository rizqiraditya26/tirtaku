"use client";

import type {
  NationalDashboardStats,
  MapPoint,
  City,
  CityOperationalSummary,
} from "@/types/database";

interface NationalDashboardClientProps {
  stats: NationalDashboardStats;
  cities: City[];
  mapPoints: MapPoint[];
  userName: string;
  citySummaries: CityOperationalSummary[];
}

export function NationalDashboardClient({}: NationalDashboardClientProps) {
  return (
    <div className="space-y-6">
      {/* Konten dashboard nasional telah dikosongkan */}
    </div>
  );
}
