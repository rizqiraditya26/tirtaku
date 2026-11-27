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
  organization_unit?: string | null;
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
  organization_unit?: string | null;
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

// Sesuai check constraint migrasi revisi v4:
// Kondisi fisik/ketersediaan terpadu sumber air ('belum_diketahui', 'normal', 'waspada', 'kritis', 'aman')
// Status verifikasi petugas dipisah ke verification_status ('menunggu_verifikasi', 'terverifikasi')
export type WaterSourceStatus =
  | "belum_diketahui"
  | "normal"
  | "waspada"
  | "kritis"
  | "aman"
  | "menunggu_verifikasi";

export type WaterSourceVerificationStatus =
  | "menunggu_verifikasi"
  | "terverifikasi";

export type RawWaterSource =
  | "air_permukaan"
  | "mata_air"
  | "sumur_bor"
  | "lainnya";

// Alias kompatibilitas
export type WaterSourceType = RawWaterSource;

export interface WaterSource {
  id: string;
  city_id: string;
  city_name?: string;
  name: string;
  raw_water_source: RawWaterSource;
  // Fallback field untuk kompatibilitas transisi
  type?: RawWaterSource;
  status: WaterSourceStatus;
  verification_status: WaterSourceVerificationStatus;
  deleted_at?: string | null;
  capacity_liter?: number | null;
  current_volume_liter?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  created_at?: string;
  updated_at?: string;
  // Metadata ringkasan kondisi ketersediaan dari view water_source_availability_summary
  availability_condition?: AvailabilityCondition;
  active_parameter_count?: number;
  measured_parameter_count?: number;
  latest_measured_at?: string | null;
}

export const RAW_WATER_SOURCES: {
  value: RawWaterSource;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    value: "air_permukaan",
    label: "Air Permukaan (Sungai / IPA)",
    description: "Olahan IPA PDAM (Kaligarang / Kudu) dari sungai atau bendungan",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    value: "mata_air",
    label: "Mata Air Alami Pegunungan",
    description: "Mata air alami perbukitan selatan (Moedal, Ancar, Kalidoh, Seleses)",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    value: "sumur_bor",
    label: "Air Tanah Dalam (Sumur Artetis)",
    description: "Pengeboran akuifer dalam / Deep Well PDAM",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  {
    value: "lainnya",
    label: "Sumber Lainnya / Campuran",
    description: "Pasokan air bersih lainnya yang telah melalui uji kelayakan konsumsi",
    badgeClass: "bg-slate-50 text-slate-700 border-slate-200",
  },
];

// Alias kompatibilitas
export const WATER_SOURCE_TYPES = RAW_WATER_SOURCES;

export const WATER_SOURCE_STATUSES: {
  value: WaterSourceStatus;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "belum_diketahui",
    label: "Belum Diketahui",
    description: "Kondisi ketersediaan belum memiliki pembacaan pengukuran.",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    bgLightClass: "bg-slate-500",
    textClass: "text-slate-700",
  },
  {
    value: "normal",
    label: "Normal",
    description: "Kondisi hasil pengukuran berada dalam batas aman ketersediaan air.",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    bgLightClass: "bg-blue-500",
    textClass: "text-blue-700",
  },
  {
    value: "aman",
    label: "Aman",
    description:
      "Kualitas dan debit air terverifikasi layak. Siap digunakan untuk penugasan distribusi aktif.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
  {
    value: "waspada",
    label: "Waspada",
    description:
      "Debit atau kondisi fisik air mengalami penurunan. Perlu pengawasan ketat dan dilarang untuk distribusi.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "kritis",
    label: "Kritis",
    description:
      "Sumber air mengalami kekeringan ekstrem atau pencemaran. Dilarang keras digunakan untuk distribusi.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
  {
    value: "menunggu_verifikasi",
    label: "Menunggu Verifikasi",
    description: "Status administratif awal sebelum diverifikasi petugas.",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    bgLightClass: "bg-slate-400",
    textClass: "text-slate-600",
  },
];

export const WATER_SOURCE_VERIFICATION_STATUSES: {
  value: WaterSourceVerificationStatus;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "menunggu_verifikasi",
    label: "Menunggu Verifikasi",
    description:
      "Pengukuran atau perubahan kondisi baru belum diverifikasi kelayakannya oleh petugas.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "terverifikasi",
    label: "Terverifikasi",
    description: "Kondisi fisik dan kelayakan sumber air telah diverifikasi oleh petugas.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
];

// ==========================================
// Tipe Data Pengukuran Sumber Air (Tahap 5A)
// ==========================================

export type MeasurementParameter =
  | "volume"
  | "depth_to_water"
  | "water_level"
  | "discharge";

export type MeasurementUnit =
  | "liter"
  | "cm"
  | "m"
  | "liter_per_second"
  | "m3_per_second";

export type ThresholdDirection = "lower_is_worse" | "higher_is_worse";

export interface WaterSourceMeasurementConfig {
  id: string;
  water_source_id: string;
  parameter: MeasurementParameter;
  unit: MeasurementUnit;
  threshold_direction: ThresholdDirection;
  warning_threshold: number | null;
  critical_threshold: number | null;
  is_active: boolean;
  has_readings?: boolean;
  created_at: string;
  updated_at: string;
}

// Pemetaan parameter yang diizinkan untuk fasilitas bak reservoir (fokus pada Ketinggian Muka Air / TMA)
export const SOURCE_TYPE_PARAMETERS: Record<string, MeasurementParameter[]> = {
  air_permukaan: ["water_level"],
  mata_air: ["water_level"],
  sumur_bor: ["water_level"],
  lainnya: ["water_level"],
  // Kompatibilitas transisi tipe lama
  tandon: ["water_level"],
  sumur_bor_lama: ["water_level"],
  sungai: ["water_level"],
  danau: ["water_level"],
  waduk: ["water_level"],
  mata_air_lama: ["water_level"],
};

// Pemetaan satuan yang diizinkan untuk setiap parameter
export const PARAMETER_UNITS: Record<MeasurementParameter, MeasurementUnit[]> = {
  volume: ["liter"],
  depth_to_water: ["cm", "m"],
  water_level: ["cm", "m"],
  discharge: ["liter_per_second", "m3_per_second"],
};

// Arah threshold baku per parameter (sesuai check constraint migration)
export const PARAMETER_DIRECTIONS: Record<MeasurementParameter, ThresholdDirection> = {
  volume: "lower_is_worse",
  water_level: "lower_is_worse",
  discharge: "lower_is_worse",
  depth_to_water: "higher_is_worse",
};

export const MEASUREMENT_PARAMETERS_INFO: Record<
  MeasurementParameter,
  {
    label: string;
    description: string;
    directionLabel: string;
    directionExplanation: string;
  }
> = {
  volume: {
    label: "Volume Air",
    description: "Total volume cadangan air tersimpan",
    directionLabel: "Semakin rendah semakin buruk (lower is worse)",
    directionExplanation:
      "Kondisi memburuk jika volume air menurun di bawah ambang waspada dan kritis.",
  },
  depth_to_water: {
    label: "Kedalaman Muka Air Tanah",
    description: "Jarak dari permukaan tanah ke permukaan air sumur",
    directionLabel: "Semakin tinggi semakin buruk (higher is worse)",
    directionExplanation:
      "Kondisi memburuk jika jarak muka air semakin dalam menjauhi permukaan tanah.",
  },
  water_level: {
    label: "Ketinggian Muka Air",
    description: "Tinggi elevasi permukaan air terhadap titik acuan",
    directionLabel: "Semakin rendah semakin buruk (lower is worse)",
    directionExplanation:
      "Kondisi memburuk jika ketinggian muka air menyusut/surut di bawah ambang.",
  },
  discharge: {
    label: "Debit Aliran Air",
    description: "Laju volume keluaran aliran air per satuan waktu",
    directionLabel: "Semakin rendah semakin buruk (lower is worse)",
    directionExplanation:
      "Kondisi memburuk jika debit aliran mengecil di bawah ambang.",
  },
};

export const MEASUREMENT_UNITS_LABEL: Record<MeasurementUnit, string> = {
  liter: "Liter (L)",
  cm: "Sentimeter (cm)",
  m: "Meter (m)",
  liter_per_second: "Liter/detik (L/s)",
  m3_per_second: "Meter kubik/detik (m³/s)",
};

export type AvailabilityCondition =
  | "belum_diketahui"
  | "normal"
  | "waspada"
  | "kritis";

export interface WaterSourceReading {
  id: string;
  water_source_id: string;
  measurement_config_id: string;
  measured_value: number;
  availability_condition: AvailabilityCondition;
  measured_at: string;
  recorded_by: string;
  recorded_by_name?: string | null;
  notes?: string | null;
  created_at: string;
  parameter?: MeasurementParameter;
  unit?: MeasurementUnit;
}

export const AVAILABILITY_CONDITIONS: {
  value: AvailabilityCondition;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "belum_diketahui",
    label: "Belum Diketahui",
    description: "Ambang batas belum dikonfigurasi atau belum ada pembacaan.",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    bgLightClass: "bg-slate-500",
    textClass: "text-slate-700",
  },
  {
    value: "normal",
    label: "Normal",
    description: "Nilai pengukuran dalam batas aman ketersediaan air.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
  {
    value: "waspada",
    label: "Waspada",
    description: "Nilai pengukuran menyentuh atau melewati ambang batas waspada.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "kritis",
    label: "Kritis",
    description: "Nilai pengukuran menyentuh atau melewati ambang batas kritis.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
];

export interface WaterSourceAvailabilitySummary {
  water_source_id: string;
  city_id: string;
  water_source_name?: string;
  raw_water_source?: RawWaterSource;
  water_source_type?: RawWaterSource;
  verification_status?: WaterSourceVerificationStatus;
  deleted_at?: string | null;
  active_parameter_count: number;
  measured_parameter_count: number;
  latest_measured_at: string | null;
  overall_condition: AvailabilityCondition;
}

export interface WaterSourceStatusHistory {
  id: string;
  water_source_id: string;
  old_status: string;
  new_status: string;
  changed_by: string;
  changed_by_name?: string | null;
  changed_by_role?: string | null;
  change_note: string | null;
  changed_at: string;
}

export type DroughtReportSeverity = "rendah" | "sedang" | "tinggi" | "darurat";
export type WaterDischargeCondition = "kecil" | "sedang" | "besar";
export type DroughtReportStatus = "menunggu_verifikasi" | "terverifikasi" | "ditolak";

export interface DroughtReport {
  id: string;
  city_id: string;
  city_name?: string;
  reporter_name: string;
  reporter_phone: string;
  address: string;
  water_discharge_condition: WaterDischargeCondition;
  description?: string | null;
  status: DroughtReportStatus;
  severity?: DroughtReportSeverity;
  latitude?: number | null;
  longitude?: number | null;
  created_at?: string;
  updated_at?: string;
}

export const WATER_DISCHARGE_CONDITIONS: {
  value: WaterDischargeCondition;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "kecil",
    label: "Kecil",
    description: "Debit air yang keluar sangat kecil atau hanya menetes.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
  {
    value: "sedang",
    label: "Sedang",
    description: "Debit air mengalir sedang namun terbatas / tidak mencukupi normal.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "besar",
    label: "Besar",
    description: "Debit air yang keluar besar / mencukupi.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
];

export const DROUGHT_REPORT_SEVERITIES: {
  value: DroughtReportSeverity;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "rendah",
    label: "Rendah",
    description: "Kekurangan air ringan, warga masih memiliki cadangan terbatas.",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    bgLightClass: "bg-blue-500",
    textClass: "text-blue-700",
  },
  {
    value: "sedang",
    label: "Sedang",
    description: "Kekurangan air mulai berdampak, membutuhkan suplai air bersih berkala.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "tinggi",
    label: "Tinggi",
    description: "Kekeringan parah, cadangan air warga habis, membutuhkan distribusi mendesak.",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    bgLightClass: "bg-orange-500",
    textClass: "text-orange-700",
  },
  {
    value: "darurat",
    label: "Darurat",
    description: "Krisis air kritis mengancam sanitasi dan konsumsi dasar warga.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
];

export const DROUGHT_REPORT_STATUSES: {
  value: DroughtReportStatus;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "menunggu_verifikasi",
    label: "Menunggu Verifikasi",
    description: "Laporan baru masuk dan menunggu pemeriksaan/verifikasi oleh petugas.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "terverifikasi",
    label: "Terverifikasi",
    description: "Laporan telah diverifikasi kebenarannya oleh petugas.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
  {
    value: "ditolak",
    label: "Ditolak",
    description: "Laporan ditolak setelah peninjauan oleh petugas.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
];

export type FleetStatus = "tersedia" | "bertugas" | "pemeliharaan";

export interface FleetVehicle {
  id: string;
  city_id: string;
  city_name?: string;
  plate_number: string;
  capacity_liter: number;
  owner_institution?: string | null;
  base_location?: string | null;
  fuel_capacity_liter?: number | null;
  current_fuel_liter?: number | null;
  fuel_consumption_per_km?: number | null;
  status: FleetStatus;
  deleted_at?: string | null;
  created_at?: string;
  updated_at?: string;
  active_task?: {
    distribution_id: string;
    target_name: string;
    target_address?: string | null;
    driver_name?: string | null;
    status: string;
  } | null;
}

export const FLEET_STATUSES: {
  value: FleetStatus;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "tersedia",
    label: "Tersedia",
    description: "Armada siap ditugaskan untuk distribusi air bersih.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
  {
    value: "bertugas",
    label: "Bertugas",
    description: "Armada sedang aktif dalam penugasan distribusi air.",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    bgLightClass: "bg-blue-500",
    textClass: "text-blue-700",
  },
  {
    value: "pemeliharaan",
    label: "Pemeliharaan",
    description: "Armada sedang dalam perbaikan atau perawatan rutin.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
];

export interface FleetDriverInfo {
  id: string;
  city_id: string;
  city_name?: string;
  full_name: string;
  phone_number: string | null;
  organization_unit: string | null;
  is_active: boolean;
  active_task?: {
    distribution_id: string;
    target_name: string;
    target_address?: string | null;
    fleet_plate_number?: string | null;
    status: string;
  } | null;
}

export type DistributionStatus = "menunggu_verifikasi" | "dijadwalkan" | "proses" | "selesai" | "dibatalkan";

export interface WaterDistribution {
  id: string;
  city_id: string;
  city_name?: string;
  driver_id?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  fleet_id?: string | null;
  fleet_plate_number?: string | null;
  fleet_capacity_liter?: number | null;
  water_source_id?: string | null;
  water_source_name?: string | null;
  report_id?: string | null;
  report_reporter_name?: string | null;
  report_address?: string | null;
  target_name: string;
  target_address?: string | null;
  volume_liter: number;
  // Wajib diisi (> 0) sebelum status dapat berubah menjadi "selesai". task.md §3.6
  actual_volume_liter?: number | null;
  status: DistributionStatus;
  latitude?: number | null;
  longitude?: number | null;
  scheduled_date?: string | null;
  notes?: string | null;
  distributed_at?: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface NationalDashboardStats {
  totalCities: number;
  criticalVillagesCount?: number;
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
    menunggu_verifikasi?: number;
    dijadwalkan: number;
    proses: number;
    selesai: number;
    dibatalkan?: number;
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

export type MapPointType = "city" | "water_source" | "drought_report" | "distribution" | "fleet_base" | "drought_prediction";

export type DroughtRiskLevel = "rendah" | "sedang" | "tinggi" | "darurat";

export type DroughtPredictionVerificationStatus =
  | "menunggu_verifikasi"
  | "terverifikasi"
  | "ditolak";

export const DROUGHT_PREDICTION_VERIFICATION_STATUSES: {
  value: DroughtPredictionVerificationStatus;
  label: string;
  description: string;
  badgeClass: string;
  bgLightClass: string;
  textClass: string;
}[] = [
  {
    value: "menunggu_verifikasi",
    label: "Menunggu Verifikasi",
    description: "Laporan prediksi baru belum diverifikasi kelayakannya oleh admin/petugas.",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    bgLightClass: "bg-amber-500",
    textClass: "text-amber-700",
  },
  {
    value: "terverifikasi",
    label: "Terverifikasi",
    description: "Parameter dan kondisi risiko wilayah telah diverifikasi dan masuk dalam perhitungan operasional.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    bgLightClass: "bg-emerald-500",
    textClass: "text-emerald-700",
  },
  {
    value: "ditolak",
    label: "Ditolak",
    description: "Data laporan prediksi tidak valid atau ditolak oleh petugas.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    bgLightClass: "bg-rose-500",
    textClass: "text-rose-700",
  },
];

export interface DroughtPrediction {
  id: string;
  city_id: string;
  city_name?: string;
  village_name: string;
  district_name?: string | null;
  water_source_dependency: string;
  latitude: number;
  longitude: number;
  days_without_rain: number;
  citizen_reports_count: number;
  rainfall_anomaly_percent: number;
  shallow_well_dependency_percent: number;
  probability_7d: number;
  probability_14d: number;
  probability_21d: number;
  factor_hth_percent: number;
  factor_reports_percent: number;
  factor_dependency_percent: number;
  factor_rainfall_anomaly_percent: number;
  risk_level: DroughtRiskLevel;
  verification_status?: DroughtPredictionVerificationStatus;
  verified_by?: string | null;
  verified_at?: string | null;
  verification_notes?: string | null;
  model_name: string;
  pr_auc: number;
  notes?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface MapPoint {
  id: string;
  type: MapPointType;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  status: string;
  cityName: string;
  cityId?: string;
  detailUrl?: string;
  meta: Record<string, string | number | null | undefined>;
}

export interface CityDashboardStats {
  cityName: string;
  province?: string | null;
  criticalVillagesCount?: number;
  waterSources: {
    total: number;
    aman: number;
    waspada: number;
    kritis: number;
    menunggu_verifikasi: number;
    measurementCondition: {
      normal: number;
      waspada: number;
      kritis: number;
      belum_diketahui: number;
    };
  };
  droughtReports: {
    total: number;
    menunggu: number;
    diverifikasi: number;
    ditangani: number;
    selesai: number;
    severity: {
      darurat: number;
      tinggi: number;
      sedang: number;
      rendah: number;
    };
  };
  fleets: {
    total: number;
    tersedia: number;
    bertugas: number;
    pemeliharaan: number;
  };
  distributions: {
    total: number;
    menunggu_verifikasi?: number;
    dijadwalkan: number;
    proses: number;
    selesai: number;
    dibatalkan: number;
    totalPlannedVolume: number;
    totalActualVolume: number;
  };
  recentReports: Array<{
    id: string;
    reporter_name: string;
    address: string;
    severity: string;
    status: string;
    created_at: string;
  }>;
  attentionWaterSources: Array<{
    id: string;
    name: string;
    type: string;
    status: string;
    overall_condition?: string;
  }>;
  activeDistributions: Array<{
    id: string;
    target_name: string;
    target_address: string | null;
    scheduled_date: string;
    status: string;
    driver_name: string | null;
    fleet_plate_number: string | null;
    volume_liter: number;
  }>;
}
