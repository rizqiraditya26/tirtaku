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
    dijadwalkan: 0,
    proses: 0,
    selesai: 0,
    dibatalkan: 0,
    totalPlannedVolume: 0,
    totalActualVolume: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal View Detail
  const [viewingDist, setViewingDist] = useState<WaterDistribution | null>(null);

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
      if (search.trim()) params.set("search", search.trim());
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
      if (data.cities) setCities(data.cities);
    } catch (err: unknown) {
      console.error("Gagal mengambil data distribusi:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, dateFilter, driverFilter, cityFilter, isSuperadmin]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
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
  }, [search, statusFilter, dateFilter, driverFilter, cityFilter, isSuperadmin]);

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

      {/* Kartu Ringkasan Volume di Bagian Atas */}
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
              Volume pengiriman aktif &amp; selesai (tidak termasuk dibatalkan)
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

      {/* Baris 1: Filter Status Pills & Tombol Jadwalkan Distribusi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Semua */}
          <button
            type="button"
            onClick={() => setStatusFilter("all")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
              statusFilter === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200"
            }`}
          >
            Semua ({summary.total})
          </button>

          {/* Dijadwalkan */}
          <button
            type="button"
            onClick={() => setStatusFilter("dijadwalkan")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
              statusFilter === "dijadwalkan"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-white text-blue-700 hover:text-blue-900 border border-blue-200"
            }`}
          >
            Dijadwalkan ({summary.dijadwalkan})
          </button>

          {/* Dalam Proses */}
          <button
            type="button"
            onClick={() => setStatusFilter("proses")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
              statusFilter === "proses"
                ? "bg-amber-500 text-white shadow-xs"
                : "bg-white text-amber-700 hover:text-amber-900 border border-amber-200"
            }`}
          >
            Dalam Proses ({summary.proses})
          </button>

          {/* Selesai */}
          <button
            type="button"
            onClick={() => setStatusFilter("selesai")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
              statusFilter === "selesai"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-white text-emerald-700 hover:text-emerald-900 border border-emerald-200"
            }`}
          >
            Selesai ({summary.selesai})
          </button>

          {/* Dibatalkan */}
          <button
            type="button"
            onClick={() => setStatusFilter("dibatalkan")}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
              statusFilter === "dibatalkan"
                ? "bg-rose-600 text-white shadow-xs"
                : "bg-white text-rose-700 hover:text-rose-900 border border-rose-200"
            }`}
          >
            Dibatalkan ({summary.dibatalkan})
          </button>
        </div>

        {/* Tombol Jadwalkan Distribusi */}
        <Link
          href={`${basePath}/distributions/new`}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 transition shadow-xs self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Jadwalkan Distribusi</span>
        </Link>
      </div>

      {/* Baris 2: Input Pencarian Panjang Full Satu Halaman */}
      <div className="relative w-full">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Cari target tujuan, alamat, nama pengemudi, nomor plat truk, atau sumber air..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-2xs"
        />
      </div>

      {/* Baris 3: Filter Tanggal, Pengemudi & Kota (Jika Superadmin) */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Filter Tanggal */}
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-600">
          <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="text-xs bg-transparent focus:outline-none text-slate-700"
            title="Filter Tanggal Jadwal"
          />
          {dateFilter && (
            <button
              onClick={() => setDateFilter("")}
              className="text-slate-400 hover:text-slate-600 p-0.5 ml-1"
              title="Reset Tanggal"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Filter Pengemudi */}
        <select
          value={driverFilter}
          onChange={(e) => setDriverFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="all">Semua Pengemudi</option>
          {availableDrivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name}
            </option>
          ))}
        </select>

        {/* Filter Kota (Superadmin) */}
        {isSuperadmin && (
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="all">Seluruh Kota Nasional</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.province})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Grid Kartu Distribusi Air */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
          <p className="text-xs sm:text-sm font-medium">Memuat data jadwal distribusi air...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center text-rose-600 space-y-3 bg-white rounded-2xl border border-slate-200">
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
        <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200">
          <ClipboardList className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="text-base font-semibold text-slate-700">
            Tidak ada data distribusi yang ditemukan
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {search || statusFilter !== "all" || dateFilter || driverFilter !== "all" || cityFilter !== "all"
              ? "Tidak ada penugasan distribusi yang sesuai dengan kriteria filter yang dipilih."
              : "Belum ada jadwal distribusi air. Klik tombol Jadwalkan Distribusi untuk membuat tugas baru."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {distributions.map((dist) => {
            const isTerminal = dist.status === "selesai" || dist.status === "dibatalkan";

            // Status Badge
            let statusBadge = (
              <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                Dijadwalkan
              </span>
            );
            if (dist.status === "proses") {
              statusBadge = (
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Dalam Proses
                </span>
              );
            } else if (dist.status === "selesai") {
              statusBadge = (
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Selesai
                </span>
              );
            } else if (dist.status === "dibatalkan") {
              statusBadge = (
                <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  Dibatalkan
                </span>
              );
            }

            return (
              <div
                key={dist.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-4 hover:shadow-xs transition flex flex-col justify-between"
              >
                <div className="space-y-3.5">
                  {/* Baris 1: Status & Tanggal Jadwal */}
                  <div className="flex items-center justify-between gap-2">
                    {statusBadge}
                    <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatDateOnly(dist.scheduled_date)}</span>
                    </div>
                  </div>

                  {/* Baris 2: Target Tujuan & Alamat */}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight line-clamp-1">
                      {dist.target_name}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                      {dist.target_address || "Alamat belum dilengkapi"}
                    </p>
                  </div>

                  {/* Baris 3: Info Pengemudi & Truk Tangki */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-medium flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>Sopir:</span>
                      </span>
                      <span className="font-bold text-slate-800">
                        {dist.driver_name || "-"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <span className="text-slate-400 font-medium flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-slate-400" />
                        <span>Armada:</span>
                      </span>
                      <span className="font-bold text-slate-800 font-mono">
                        {dist.fleet_plate_number || "-"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                      <span className="text-slate-400 font-medium flex items-center gap-1">
                        <Waves className="w-3.5 h-3.5 text-slate-400" />
                        <span>Sumber:</span>
                      </span>
                      <span className="font-semibold text-slate-700 truncate max-w-[150px]">
                        {dist.water_source_name || "-"}
                      </span>
                    </div>
                  </div>

                  {/* Baris 4: Volume Air Rencana & Realisasi */}
                  <div className="grid grid-cols-2 gap-2 text-center text-xs">
                    <div className="p-2.5 rounded-xl bg-blue-50/60 border border-blue-100">
                      <span className="text-[10px] text-blue-600 font-semibold block uppercase">
                        Volume Rencana
                      </span>
                      <span className="font-bold font-mono text-blue-900 text-sm">
                        {dist.volume_liter.toLocaleString("id-ID")} L
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
                      <span className="text-[10px] text-emerald-600 font-semibold block uppercase">
                        Volume Aktual
                      </span>
                      <span className="font-bold font-mono text-emerald-900 text-sm">
                        {dist.actual_volume_liter !== null && dist.actual_volume_liter !== undefined
                          ? `${dist.actual_volume_liter.toLocaleString("id-ID")} L`
                          : "-"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Baris 5: Aksi Pengelolaan */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 mt-2">
                  <span className="text-[11px] font-medium truncate max-w-[170px]">
                    {isSuperadmin && dist.city_name && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded mr-1.5">
                        <Building2 className="w-3 h-3" />
                        {dist.city_name}
                      </span>
                    )}
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* Tombol Lihat Detail */}
                    <button
                      type="button"
                      onClick={() => setViewingDist(dist)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="Lihat Detail Distribusi"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {/* Tombol Batalkan Distribusi (hanya jika dijadwalkan atau proses) */}
                    {!isTerminal && (
                      <button
                        type="button"
                        onClick={() => handleOpenCancelModal(dist)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="Batalkan Distribusi"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}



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
              {viewingDist.status === "dijadwalkan" ? (
                <span className="px-2.5 py-1 rounded-lg font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  Status: Dijadwalkan
                </span>
              ) : viewingDist.status === "proses" ? (
                <span className="px-2.5 py-1 rounded-lg font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Status: Dalam Proses
                </span>
              ) : viewingDist.status === "selesai" ? (
                <span className="px-2.5 py-1 rounded-lg font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Status: Selesai
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-lg font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  Status: Dibatalkan
                </span>
              )}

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
                <span className="text-slate-400 font-medium block">Target Tujuan & Lokasi:</span>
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
                  <span>Jadwal: {formatDateOnly(viewingDist.scheduled_date)}</span>
                </div>
                {viewingDist.distributed_at && (
                  <div>
                    <span>Selesai: {formatDateTime(viewingDist.distributed_at)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Modal */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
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
                  Tugas akan dihentikan dan status armada akan kembali &ldquo;Tersedia&rdquo;.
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
