"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Plus,
  Search,
  RefreshCw,
  Eye,
  XCircle,
  CheckCircle2,
  AlertTriangle,
  X,
  Building2,
  User,
  Truck,
  Waves,
  Calendar,
  MapPin,
  FileText,
  Phone,
  Droplets,
  RotateCcw,
  Check,
  Clock,
  MessageSquare,
} from "lucide-react";
import type {
  WaterDistribution,
  City,
} from "@/types/database";

interface DistributionsManagementProps {
  role: "superadmin" | "admin" | "officer";
  currentCityName?: string;
}

interface SummaryData {
  total: number;
  menunggu_verifikasi: number;
  dijadwalkan: number;
  proses: number;
  selesai: number;
  dibatalkan: number;
  totalPlannedVolume: number;
  totalActualVolume: number;
}

interface AvailableDriver {
  id: string;
  full_name: string;
  phone: string | null;
  city_id: string;
  is_busy?: boolean;
}

interface AvailableFleet {
  id: string;
  plate_number: string;
  capacity_liter: number;
  city_id: string;
  owner_institution: string | null;
  is_busy?: boolean;
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  } catch {
    return dateStr;
  }
}

function formatDateOnly(dateStr?: string | null) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function DistributionsManagement({
  role,
}: DistributionsManagementProps) {
  const isSuperadmin = role === "superadmin";
  const basePath = isSuperadmin
    ? "/superadmin"
    : role === "officer"
    ? "/officer"
    : "/admin";

  const [distributions, setDistributions] = useState<WaterDistribution[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    total: 0,
    menunggu_verifikasi: 0,
    dijadwalkan: 0,
    proses: 0,
    selesai: 0,
    dibatalkan: 0,
    totalPlannedVolume: 0,
    totalActualVolume: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);
  const [availableFleets, setAvailableFleets] = useState<AvailableFleet[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal View Detail
  const [viewingDist, setViewingDist] = useState<WaterDistribution | null>(null);

  // Modal Verifikasi & Penjadwalan (Points 4 & 5)
  const [schedulingDist, setSchedulingDist] = useState<WaterDistribution | null>(null);
  const [scheduleDate, setScheduleDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [scheduleDriverId, setScheduleDriverId] = useState<string>("");
  const [scheduleFleetId, setScheduleFleetId] = useState<string>("");
  const [scheduleNotes, setScheduleNotes] = useState<string>("");
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [isScheduling, startScheduleTransition] = useTransition();

  // Modal Batalkan Distribusi
  const [distToCancel, setDistToCancel] = useState<WaterDistribution | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isCancelling, startCancelTransition] = useTransition();

  const fetchDistributions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dateFilter) params.set("date", dateFilter);
      if (driverFilter !== "all") params.set("driver_id", driverFilter);
      if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

      const res = await fetch(`/api/distributions?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data distribusi air.");
      }

      setDistributions(data.distributions || []);
      if (data.summary) setSummary(data.summary);
      if (data.availableDrivers) setAvailableDrivers(data.availableDrivers);
      if (data.availableFleets) setAvailableFleets(data.availableFleets);
      if (data.cities) setCities(data.cities);
    } catch (err: unknown) {
      console.error("Gagal mengambil data distribusi:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, dateFilter, driverFilter, cityFilter, isSuperadmin]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (dateFilter) params.set("date", dateFilter);
        if (driverFilter !== "all") params.set("driver_id", driverFilter);
        if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

        const res = await fetch(`/api/distributions?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data distribusi air.");
        }

        setDistributions(data.distributions || []);
        if (data.summary) setSummary(data.summary);
        if (data.availableDrivers) setAvailableDrivers(data.availableDrivers);
        if (data.availableFleets) setAvailableFleets(data.availableFleets);
        if (data.cities) setCities(data.cities);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load distribusi:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initialLoad();
    return () => {
      ignore = true;
    };
  }, [debouncedSearch, statusFilter, dateFilter, driverFilter, cityFilter, isSuperadmin]);

  // Handler Buka Modal Jadwalkan
  function handleOpenScheduleModal(dist: WaterDistribution) {
    setSchedulingDist(dist);
    setScheduleDate(dist.scheduled_date || new Date().toISOString().split("T")[0]);
    setScheduleDriverId(dist.driver_id || "");
    setScheduleFleetId(dist.fleet_id || "");
    setScheduleNotes(dist.notes || "");
    setScheduleError(null);
  }

  // Handler Submit Jadwalkan Distribusi
  function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!schedulingDist) return;
    setScheduleError(null);

    if (!scheduleDate) {
      setScheduleError("Tanggal jadwal wajib ditentukan.");
      return;
    }
    if (!scheduleDriverId) {
      setScheduleError("Pengemudi (Driver) wajib dipilih.");
      return;
    }
    if (!scheduleFleetId) {
      setScheduleError("Armada tangki air wajib dipilih.");
      return;
    }

    startScheduleTransition(async () => {
      try {
        const res = await fetch(`/api/distributions/${schedulingDist.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "dijadwalkan",
            scheduled_date: scheduleDate,
            driver_id: scheduleDriverId,
            fleet_id: scheduleFleetId,
            notes: scheduleNotes.trim() || undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menjadwalkan penugasan distribusi.");
        }

        setSchedulingDist(null);
        setToastMessage(`Distribusi ke "${schedulingDist.target_name}" berhasil diverifikasi dan dijadwalkan.`);
        await fetchDistributions();
      } catch (err: unknown) {
        setScheduleError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  // Handler Buka Modal Batalkan
  function handleOpenCancelModal(dist: WaterDistribution) {
    setDistToCancel(dist);
    setCancelReason("");
    setCancelError(null);
  }

  function handleCancelSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!distToCancel) return;
    setCancelError(null);

    startCancelTransition(async () => {
      try {
        const res = await fetch(`/api/distributions/${distToCancel.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "dibatalkan",
            notes: cancelReason.trim() || undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal membatalkan jadwal distribusi.");
        }

        setDistToCancel(null);
        setToastMessage(`Distribusi ke "${distToCancel.target_name}" berhasil dibatalkan.`);
        await fetchDistributions();
      } catch (err: unknown) {
        setCancelError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  const isFilterActive =
    search.trim() !== "" ||
    statusFilter !== "all" ||
    dateFilter !== "" ||
    driverFilter !== "all" ||
    cityFilter !== "all";

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setDateFilter("");
    setDriverFilter("all");
    setCityFilter("all");
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "menunggu_verifikasi":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Clock className="w-3.5 h-3.5 text-indigo-500" />
            Menunggu Verifikasi
          </span>
        );
      case "dijadwalkan":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            Dijadwalkan
          </span>
        );
      case "proses":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            Dalam Proses
          </span>
        );
      case "selesai":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
            Selesai
          </span>
        );
      case "dibatalkan":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Dibatalkan
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-xs transition-all">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Kartu Ringkasan KPI Volume di Bagian Atas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Card Total Volume Rencana */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Volume Rencana
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-blue-900 font-mono tracking-tight">
                {summary.totalPlannedVolume.toLocaleString("id-ID")}
              </span>
              <span className="text-xs font-bold text-blue-600 uppercase">Liter</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Volume pengiriman aktif, verifikasi &amp; selesai (tidak termasuk dibatalkan)
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Droplets className="w-6 h-6" />
          </div>
        </div>

        {/* Card Total Volume Realisasi */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Volume Realisasi
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold text-emerald-900 font-mono tracking-tight">
                {summary.totalActualVolume.toLocaleString("id-ID")}
              </span>
              <span className="text-xs font-bold text-emerald-600 uppercase">Liter</span>
            </div>
            <p className="text-[11px] text-slate-400">
              {summary.totalPlannedVolume > 0
                ? `${Math.round((summary.totalActualVolume / summary.totalPlannedVolume) * 100)}% terealisasi dari total rencana`
                : "Air bersih telah berhasil disalurkan"}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Filter Header & Tombol Buat Distribusi */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        {/* Baris 1: Filter Pills & CTA Button */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Status Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Semua ({summary.total})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("menunggu_verifikasi")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "menunggu_verifikasi"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200"
              }`}
            >
              Menunggu Verifikasi ({summary.menunggu_verifikasi})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("dijadwalkan")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "dijadwalkan"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              }`}
            >
              Dijadwalkan ({summary.dijadwalkan})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("proses")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "proses"
                  ? "bg-amber-500 text-white shadow-xs"
                  : "bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200"
              }`}
            >
              Dalam Proses ({summary.proses})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("selesai")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "selesai"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
              }`}
            >
              Selesai ({summary.selesai})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("dibatalkan")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                statusFilter === "dibatalkan"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
              }`}
            >
              Dibatalkan ({summary.dibatalkan})
            </button>
          </div>

          {/* Tombol Buat Distribusi */}
          <Link
            href={`${basePath}/distributions/new`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 transition shadow-xs self-start lg:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Rute Distribusi</span>
          </Link>
        </div>

        {/* Baris 2: Search Input & Filter Tambahan */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          {/* Input Pencarian */}
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari tujuan, alamat, pengemudi, plat truk..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Tanggal */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-600 md:col-span-3">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full text-xs bg-transparent focus:outline-none text-slate-700"
              title="Filter Tanggal Jadwal"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="text-slate-400 hover:text-slate-600 p-0.5"
                title="Reset Tanggal"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pengemudi */}
          <div className={`md:col-span-${isSuperadmin ? "2" : "4"}`}>
            <select
              value={driverFilter}
              onChange={(e) => setDriverFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="all">Semua Pengemudi</option>
              {availableDrivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Kota (Hanya Superadmin) */}
          {isSuperadmin && (
            <div className="md:col-span-2">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="all">Seluruh Kota</option>
                {cities.filter((c) => !c.deleted_at).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Baris Status Filter Aktif & Reset */}
        {isFilterActive && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
            <span>Filter diterapkan pada daftar distribusi.</span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          </div>
        )}
      </div>

      {/* Tabel Modern Distribusi Air */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-slate-400 space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
            <p className="text-xs sm:text-sm font-medium">Memuat data jadwal distribusi air...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 space-y-3">
            <AlertTriangle className="w-8 h-8 mx-auto" />
            <p className="text-sm font-medium">{error}</p>
            <button
              onClick={() => fetchDistributions()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : distributions.length === 0 ? (
          <div className="p-16 text-center text-slate-400 space-y-3">
            <ClipboardList className="w-12 h-12 mx-auto text-slate-300" />
            <h3 className="text-base font-semibold text-slate-700">
              Tidak ada data distribusi yang ditemukan
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {isFilterActive
                ? "Tidak ada penugasan distribusi yang sesuai dengan kriteria filter yang dipilih."
                : "Belum ada rute distribusi air. Klik tombol Buat Rute Distribusi untuk membuat data baru."}
            </p>
            {isFilterActive && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition mt-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Semua Filter</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50/90 text-slate-500 font-semibold text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4 font-semibold">Tujuan &amp; Lokasi</th>
                  <th className="py-3.5 px-4 font-semibold">Jadwal Pengiriman</th>
                  <th className="py-3.5 px-4 font-semibold">Pengemudi &amp; Armada</th>
                  <th className="py-3.5 px-4 font-semibold">Sumber Air</th>
                  <th className="py-3.5 px-4 font-semibold">Volume Air</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {distributions.map((dist) => {
                  return (
                    <tr
                      key={dist.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Kolom 1: Tujuan & Lokasi */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1 max-w-xs sm:max-w-sm">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setViewingDist(dist)}
                              className="font-bold text-slate-900 hover:text-blue-600 transition text-left text-sm leading-snug line-clamp-1"
                              title="Klik untuk melihat detail lengkap"
                            >
                              {dist.target_name}
                            </button>
                          </div>

                          {dist.target_address && (
                            <p className="text-xs text-slate-500 flex items-start gap-1 line-clamp-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                              <span>{dist.target_address}</span>
                            </p>
                          )}

                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {isSuperadmin && dist.city_name && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                                <Building2 className="w-3 h-3" />
                                {dist.city_name}
                              </span>
                            )}
                            {dist.report_id && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100" title="Terkait laporan aduan warga">
                                <MessageSquare className="w-3 h-3 text-indigo-500" />
                                Terkait Aduan
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Kolom 2: Jadwal Pengiriman */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="space-y-1">
                          {dist.scheduled_date ? (
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800">
                              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                              <span>{formatDateOnly(dist.scheduled_date)}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-300" />
                              Belum Dijadwalkan
                            </span>
                          )}

                          {dist.status === "selesai" && dist.distributed_at ? (
                            <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>Selesai: {formatDateTime(dist.distributed_at)}</span>
                            </div>
                          ) : dist.status === "proses" ? (
                            <div className="flex items-center gap-1 text-[11px] text-amber-600 font-medium">
                              <Clock className="w-3 h-3 shrink-0 animate-pulse" />
                              <span>Sedang Berjalan</span>
                            </div>
                          ) : null}
                        </div>
                      </td>

                      {/* Kolom 3: Pengemudi & Armada */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-slate-800">
                            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[140px]">
                              {dist.driver_name || "-"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-mono font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[11px] border border-slate-200">
                              {dist.fleet_plate_number || "-"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Kolom 4: Sumber Air */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <Waves className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          <span className="truncate max-w-[150px]">
                            {dist.water_source_name || "-"}
                          </span>
                        </div>
                      </td>

                      {/* Kolom 5: Volume Air (Rencana & Realisasi) */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="space-y-1">
                          <div className="flex items-baseline gap-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Rencana:</span>
                            <span className="font-mono font-bold text-slate-900 text-xs sm:text-sm">
                              {dist.volume_liter.toLocaleString("id-ID")} L
                            </span>
                          </div>
                          <div className="flex items-baseline gap-1 text-xs">
                            <span className="text-[10px] uppercase font-bold text-slate-400">Realisasi:</span>
                            {dist.actual_volume_liter !== null && dist.actual_volume_liter !== undefined ? (
                              <span className="font-mono font-bold text-emerald-700">
                                {dist.actual_volume_liter.toLocaleString("id-ID")} L
                              </span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">-</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Kolom 6: Status */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        {getStatusBadge(dist.status)}
                      </td>

                      {/* Kolom 7: Aksi */}
                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="flex items-center justify-end">
                          {/* Tombol Lihat Detail (Aksi Tunggal di Tabel) */}
                          <button
                            type="button"
                            onClick={() => setViewingDist(dist)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-700 text-xs font-semibold transition shadow-2xs"
                            title="Buka Detail Lengkap Distribusi"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                            <span>Detail</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Footer Tabel */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>
                Menampilkan <strong className="text-slate-800">{distributions.length}</strong> jadwal distribusi air
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  Verifikasi: {summary.menunggu_verifikasi}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  Dijadwalkan: {summary.dijadwalkan}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Selesai: {summary.selesai}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal Dialog: Lihat Detail Distribusi */}
      {viewingDist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Detail Penugasan Distribusi
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    ID: {viewingDist.id.substring(0, 8)}...
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingDist(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Badges Status & Kota */}
            <div className="flex items-center gap-2 flex-wrap text-xs">
              {getStatusBadge(viewingDist.status)}

              {viewingDist.city_name && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold bg-slate-50 text-slate-700 border border-slate-200">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{viewingDist.city_name}</span>
                </span>
              )}
            </div>

            {/* Konten Detail */}
            <div className="space-y-3.5 text-xs">
              {/* Target & Alamat */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
                <span className="text-slate-400 font-medium block">Target Tujuan &amp; Lokasi:</span>
                <p className="font-bold text-slate-900 text-sm">
                  {viewingDist.target_name}
                </p>
                <p className="text-slate-600 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{viewingDist.target_address || "Alamat tidak dicantumkan"}</span>
                </p>
              </div>

              {/* Driver & Armada */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <span className="text-slate-400 font-medium block">Pengemudi (Driver):</span>
                  <span className="font-bold text-slate-900 text-sm block mt-0.5">
                    {viewingDist.driver_name || "-"}
                  </span>
                  {viewingDist.driver_phone && (
                    <span className="text-[11px] text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-emerald-600" />
                      <span>{viewingDist.driver_phone}</span>
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-slate-400 font-medium block">Armada Truk Tangki:</span>
                  <span className="font-bold text-slate-900 font-mono text-sm block mt-0.5">
                    {viewingDist.fleet_plate_number || "-"}
                  </span>
                  {viewingDist.fleet_capacity_liter && (
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      Kapasitas: {viewingDist.fleet_capacity_liter.toLocaleString("id-ID")} L
                    </span>
                  )}
                </div>
              </div>

              {/* Sumber Air & Laporan */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                <div>
                  <span className="text-slate-400 font-medium block">Sumber Air:</span>
                  <span className="font-bold text-slate-900 block mt-0.5">
                    {viewingDist.water_source_name || "-"}
                  </span>
                </div>

                <div>
                  <span className="text-slate-400 font-medium block">Laporan Terkait:</span>
                  <span className="font-semibold text-slate-800 block mt-0.5">
                    {viewingDist.report_reporter_name
                      ? `${viewingDist.report_reporter_name} (${viewingDist.report_address || "Laporan"})`
                      : "Tidak ditautkan"}
                  </span>
                </div>
              </div>

              {/* Volume Rencana & Aktual */}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
                  <span className="text-[10px] text-blue-600 font-semibold block uppercase">
                    Volume Rencana
                  </span>
                  <span className="font-bold font-mono text-blue-900 text-base">
                    {viewingDist.volume_liter.toLocaleString("id-ID")} L
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                  <span className="text-[10px] text-emerald-600 font-semibold block uppercase">
                    Volume Realisasi Aktual
                  </span>
                  <span className="font-bold font-mono text-emerald-900 text-base">
                    {viewingDist.actual_volume_liter !== null && viewingDist.actual_volume_liter !== undefined
                      ? `${viewingDist.actual_volume_liter.toLocaleString("id-ID")} L`
                      : "-"}
                  </span>
                </div>
              </div>

              {/* Catatan */}
              {viewingDist.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                  <span className="text-slate-400 font-medium flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>Catatan Khusus:</span>
                  </span>
                  <p className="text-slate-700 italic">{viewingDist.notes}</p>
                </div>
              )}

              {/* Timestamps */}
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 pt-1">
                <div>
                  <span>Jadwal: {viewingDist.scheduled_date ? formatDateOnly(viewingDist.scheduled_date) : "Belum Dijadwalkan"}</span>
                </div>
                {viewingDist.distributed_at && (
                  <div>
                    <span>Selesai: {formatDateTime(viewingDist.distributed_at)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Modal: Action Buttons Sesuai Status (Points 4 & 5) */}
            <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-2">
                {/* Status Menunggu Verifikasi: Bisa Jadwalkan atau Batalkan */}
                {viewingDist.status === "menunggu_verifikasi" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const dist = viewingDist;
                        setViewingDist(null);
                        handleOpenScheduleModal(dist);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 transition shadow-xs"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>Jadwalkan Distribusi</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const dist = viewingDist;
                        setViewingDist(null);
                        handleOpenCancelModal(dist);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 transition"
                    >
                      <XCircle className="w-4 h-4 text-rose-600" />
                      <span>Batalkan</span>
                    </button>
                  </>
                )}

                {/* Status Dijadwalkan atau Proses: Tombol Batalkan */}
                {(viewingDist.status === "dijadwalkan" || viewingDist.status === "proses") && (
                  <button
                    type="button"
                    onClick={() => {
                      const dist = viewingDist;
                      setViewingDist(null);
                      handleOpenCancelModal(dist);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 hover:border-rose-300 transition"
                  >
                    <XCircle className="w-4 h-4 text-rose-600" />
                    <span>Batalkan Jadwal Distribusi</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setViewingDist(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Verifikasi & Penjadwalan Distribusi (Point 5) */}
      {schedulingDist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Verifikasi &amp; Jadwalkan Distribusi
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tentukan tanggal pengiriman dan tetapkan driver serta armada aktif
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingDist(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ringkasan Target */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Target Tujuan:</span>
                <span className="font-bold text-slate-900">{schedulingDist.target_name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Volume Rencana:</span>
                <span className="font-mono font-bold text-blue-900">{schedulingDist.volume_liter.toLocaleString("id-ID")} Liter</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Sumber Air:</span>
                <span className="font-semibold text-slate-800">{schedulingDist.water_source_name || "-"}</span>
              </div>
            </div>

            {scheduleError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{scheduleError}</span>
              </div>
            )}

            <form onSubmit={handleScheduleSubmit} className="space-y-4 pt-1">
              {/* Input Tanggal Jadwal */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Tanggal Pengiriman Air <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={scheduleDate}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                />
              </div>

              {/* Pemilihan Pengemudi (Driver) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Pengemudi (Driver Siaga) <span className="text-rose-500">*</span>
                </label>
                <select
                  value={scheduleDriverId}
                  onChange={(e) => setScheduleDriverId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="" disabled>-- Pilih Pengemudi --</option>
                  {availableDrivers
                    .filter((d) => !schedulingDist.city_id || d.city_id === schedulingDist.city_id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} {d.phone ? `(${d.phone})` : ""} {d.is_busy ? "• [Sedang Bertugas]" : "• [Siaga Tersedia]"}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  * Pastikan memilih pengemudi yang berstatus Siaga untuk jadwal ini.
                </p>
              </div>

              {/* Pemilihan Armada Truk Tangki */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Armada Truk Tangki <span className="text-rose-500">*</span>
                </label>
                <select
                  value={scheduleFleetId}
                  onChange={(e) => setScheduleFleetId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="" disabled>-- Pilih Unit Armada Tangki --</option>
                  {availableFleets
                    .filter((f) => !schedulingDist.city_id || f.city_id === schedulingDist.city_id)
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.plate_number} (Kapasitas: {f.capacity_liter.toLocaleString("id-ID")} L) {f.is_busy ? "• [Sedang Bertugas]" : "• [Tersedia]"}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  * Kapasitas tangki armada diperbolehkan di bawah target realisasi untuk pengiriman multi-ritase.
                </p>
              </div>

              {/* Catatan Tambahan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Catatan Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Instruksi tambahan untuk pengemudi"
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSchedulingDist(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isScheduling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs disabled:opacity-50"
                >
                  {isScheduling ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Konfirmasi &amp; Jadwalkan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dialog: Konfirmasi Batalkan Distribusi */}
      {distToCancel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <XCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Batalkan Penugasan Distribusi?
                </h3>
                <p className="text-xs text-slate-500">
                  Tugas akan dihentikan dan status armada akan dipastikan &ldquo;Tersedia&rdquo;.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
              <p>
                <span className="font-semibold text-slate-600">Target Tujuan:</span>{" "}
                <span className="font-bold text-slate-900">{distToCancel.target_name}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Pengemudi:</span>{" "}
                <span className="font-medium text-slate-800">{distToCancel.driver_name || "-"}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Armada Truk:</span>{" "}
                <span className="font-mono font-medium text-slate-800">{distToCancel.fleet_plate_number || "-"}</span>
              </p>
            </div>

            <form onSubmit={handleCancelSubmit} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Pembatalan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Rute longsor, hidran mati, penundaan jadwal warga"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              {cancelError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{cancelError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDistToCancel(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={isCancelling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shadow-xs disabled:opacity-50"
                >
                  {isCancelling ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>Ya, Batalkan Tugas</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
