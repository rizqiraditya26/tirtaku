export type UserRole = "superadmin" | "admin" | "officer" | "driver";

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  city_id: string | null;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface City {
  id: string;
  name: string;
  province?: string | null;
  is_active: boolean;
  deleted_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface CityListItem extends City {
  adminCount: number;
  officerCount: number;
  driverCount: number;
  waterSourceCount: number;
  droughtReportCount: number;
  fleetCount: number;
  activeDistributionsCount: number;
  totalDistributionsCount: number;
}

export interface UserListItem {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  city_id: string | null;
  city_name?: string | null;
  is_active: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
  last_sign_in_at?: string | null;
}

export const ROLE_REDIRECT: Record<UserRole, string> = {
  superadmin: "/superadmin",
  admin: "/admin",
  officer: "/officer",
  driver: "/driver",
};

export const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: "Superadmin",
  admin: "Administrator",
  officer: "Petugas (Officer)",
  driver: "Pengemudi (Driver)",
};

// ==========================================
// Tipe Data Modul Nasional (Superadmin)
// ==========================================

// Empat status sesuai check constraint migration dan task.md §3.3.
// "menunggu_verifikasi" adalah status awal wajib untuk sumber air baru.
export type WaterSourceStatus = "menunggu_verifikasi" | "aman" | "waspada" | "kritis";
export type WaterSourceType = "waduk" | "mata_air" | "sumur_bor" | "sungai";

export interface WaterSource {
  id: string;
  city_id: string;
  city_name?: string;
  name: string;
  type: WaterSourceType;
  status: WaterSourceStatus;
  capacity_liter: number;
  current_volume_liter: number;
  latitude: number;
  longitude: number;
  address?: string | null;
  created_at?: string;
}

export type DroughtReportSeverity = "rendah" | "sedang" | "tinggi" | "darurat";
export type DroughtReportStatus = "menunggu" | "diverifikasi" | "ditangani" | "selesai";

export interface DroughtReport {
  id: string;
  city_id: string;
  city_name?: string;
  reporter_name?: string | null;
  reporter_phone?: string | null;
  severity: DroughtReportSeverity;
  status: DroughtReportStatus;
  description?: string | null;
  latitude: number;
  longitude: number;
  address?: string | null;
  created_at?: string;
}

export type FleetStatus = "tersedia" | "bertugas" | "pemeliharaan";

export interface FleetVehicle {
  id: string;
  city_id: string;
  city_name?: string;
  plate_number: string;
  vehicle_type?: string;
  capacity_liter: number;
  status: FleetStatus;
  created_at?: string;
}

export type DistributionStatus = "dijadwalkan" | "proses" | "selesai" | "dibatalkan";

export interface WaterDistribution {
  id: string;
  city_id: string;
  city_name?: string;
  driver_id?: string | null;
  driver_name?: string | null;
  fleet_id?: string | null;
  fleet_plate_number?: string | null;
  target_name: string;
  target_address?: string | null;
  volume_liter: number;
  // Wajib diisi (> 0) sebelum status dapat berubah menjadi "selesai". task.md §3.6
  actual_volume_liter?: number | null;
  status: DistributionStatus;
  latitude: number;
  longitude: number;
  scheduled_date?: string;
  notes?: string | null;
  distributed_at?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface NationalDashboardStats {
  totalCities: number;
  activeAdmins: number;
  activeOfficers: number;
  activeDrivers: number;
  droughtReports: {
    total: number;
    menunggu: number;
    diverifikasi: number;
    ditangani: number;
    selesai: number;
  };
  waterSources: {
    total: number;
    aman: number;
    waspada: number;
    kritis: number;
  };
  fleets: {
    total: number;
    tersedia: number;
    bertugas: number;
    pemeliharaan: number;
  };
  distributions: {
    total: number;
    dijadwalkan: number;
    proses: number;
    selesai: number;
    totalPlannedVolume?: number;
    totalActualVolume?: number;
  };
  totalPlannedVolume?: number;
  totalActualVolume?: number;
}

export interface CityOperationalSummary {
  id: string;
  name: string;
  province: string | null | undefined;
  is_active: boolean;
  deleted_at?: string | null;
  activeAdmins: number;
  activeOfficers: number;
  activeDrivers: number;
  waterSourcesCount: number;
  droughtReportsCount: number;
  fleetsCount: number;
  activeDistributionsCount: number;
  completedDistributionsCount: number;
  totalPlannedVolume: number;
  totalActualVolume: number;
}

export type MapPointType = "water_source" | "drought_report" | "distribution";

export interface MapPoint {
  id: string;
  type: MapPointType;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  status: string;
  cityName: string;
  detailUrl?: string;
  meta: Record<string, string | number | null | undefined>;
}
