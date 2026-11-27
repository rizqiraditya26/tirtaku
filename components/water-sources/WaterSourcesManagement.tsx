"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import {
  Waves,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  MapPin,
  Building2,
  X,
  Droplets,
  RefreshCw,
  ClipboardPen,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import type {
  WaterSource,
  WaterSourceStatus,
  WaterSourceVerificationStatus,
  City,
} from "@/types/database";
import {
  RAW_WATER_SOURCES,
  WATER_SOURCE_STATUSES,
  WATER_SOURCE_VERIFICATION_STATUSES,
} from "@/types/database";

interface WaterSourcesManagementProps {
  role: "superadmin" | "admin" | "officer";
  currentCityName?: string | null;
}

interface WaterSourceStats {
  total: number;
  deleted: number;
  aman: number;
  normal: number;
  waspada: number;
  kritis: number;
  belum_diketahui: number;
  menunggu_verifikasi: number;
  terverifikasi: number;
}

export function WaterSourcesManagement({
  role,
  currentCityName,
}: WaterSourcesManagementProps) {
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [waterSources, setWaterSources] = useState<WaterSource[]>([]);
  const [stats, setStats] = useState<WaterSourceStats>({
    total: 0,
    deleted: 0,
    aman: 0,
    normal: 0,
    waspada: 0,
    kritis: 0,
    belum_diketahui: 0,
    menunggu_verifikasi: 0,
    terverifikasi: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tab filter khusus Superadmin: 'active' | 'deleted' | 'all'
  const [deletedStatusTab, setDeletedStatusTab] = useState<"active" | "deleted" | "all">("active");

  // Filter states
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [rawSourceFilter, setRawSourceFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [verificationFilter, setVerificationFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Modal Konfirmasi Soft Delete
  const [deleteTarget, setDeleteTarget] = useState<WaterSource | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const reloadData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (rawSourceFilter !== "all") params.set("raw_water_source", rawSourceFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (verificationFilter !== "all") params.set("verification", verificationFilter);
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (isSuperadmin && cityFilter !== "all") params.set("cityId", cityFilter);
      if (isSuperadmin) params.set("deletedStatus", deletedStatusTab);

      const res = await fetch(`/api/water-sources?${params.toString()}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data sumber air.");
      }

      setWaterSources(data.waterSources || []);
      setStats(
        data.stats || {
          total: 0,
          deleted: 0,
          aman: 0,
          normal: 0,
          waspada: 0,
          kritis: 0,
          belum_diketahui: 0,
          menunggu_verifikasi: 0,
          terverifikasi: 0,
        }
      );
      if (data.cities) {
        setCities(data.cities);
      }
    } catch (err: unknown) {
      console.error("Gagal mengambil data:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    }
  }, [rawSourceFilter, statusFilter, verificationFilter, debouncedSearch, cityFilter, deletedStatusTab, isSuperadmin]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setError(null);
        const params = new URLSearchParams();
        if (rawSourceFilter !== "all") params.set("raw_water_source", rawSourceFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (verificationFilter !== "all") params.set("verification", verificationFilter);
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (isSuperadmin && cityFilter !== "all") params.set("cityId", cityFilter);
        if (isSuperadmin) params.set("deletedStatus", deletedStatusTab);

        const res = await fetch(`/api/water-sources?${params.toString()}`);
        const data = await res.json();

        if (ignore) return;
        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data sumber air.");
        }

        setWaterSources(data.waterSources || []);
        setStats(
          data.stats || {
            total: 0,
            deleted: 0,
            aman: 0,
            normal: 0,
            waspada: 0,
            kritis: 0,
            belum_diketahui: 0,
            menunggu_verifikasi: 0,
            terverifikasi: 0,
          }
        );
        if (data.cities) {
          setCities(data.cities);
        }
      } catch (err: unknown) {
        if (ignore) return;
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
  }, [rawSourceFilter, statusFilter, verificationFilter, debouncedSearch, cityFilter, deletedStatusTab, isSuperadmin]);

  // Aksi Toggle Verifikasi Langsung dari Tabel
  async function handleDirectToggleVerification(sourceId: string, verify: boolean) {
    try {
      const res = await fetch(`/api/water-sources/${sourceId}/verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verify,
          note: verify
            ? "Verifikasi kelayakan sumber air disetujui petugas dari tabel operasional."
            : "Verifikasi kelayakan dibatalkan petugas dari tabel operasional.",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status verifikasi.");
      }

      setToastMessage(data.message);
      reloadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Gagal memproses verifikasi.");
    }
  }

  // Aksi Pemulihan (Restore) oleh Superadmin
  async function handleRestore(sourceId: string) {
    try {
      const res = await fetch(`/api/water-sources/${sourceId}/restore`, {
        method: "POST",
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memulihkan sumber air.");
      }

      setToastMessage(data.message || "Sumber air berhasil dipulihkan.");
      reloadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Gagal memulihkan sumber air.");
    }
  }

  // Aksi Soft Delete Sumber Air
  async function handleDeleteSource() {
    if (!deleteTarget) return;
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const res = await fetch(`/api/water-sources/${deleteTarget.id}`, {
          method: "DELETE",
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menghapus sumber air.");
        }

        setDeleteTarget(null);
        setToastMessage(data.message || `Sumber air "${deleteTarget.name}" berhasil dihapus.`);
        reloadData();
      } catch (err: unknown) {
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus sumber air.");
      }
    });
  }

  const getRawSourceMeta = (src?: string) => {
    return RAW_WATER_SOURCES.find((s) => s.value === src) || RAW_WATER_SOURCES[0];
  };

  const getStatusBadge = (status: WaterSourceStatus) => {
    const s = WATER_SOURCE_STATUSES.find((item) => item.value === status);
    if (!s) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${s.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${s.bgLightClass}`} />
        {s.label}
      </span>
    );
  };

  const getVerificationBadge = (verif: WaterSourceVerificationStatus) => {
    const v = WATER_SOURCE_VERIFICATION_STATUSES.find((item) => item.value === verif);
    if (!v) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${v.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${v.bgLightClass}`} />
        {v.label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toast Notifikasi */}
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

      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <Waves className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                {isSuperadmin
                  ? "Sumber Air Nasional"
                  : `Sumber Air ${currentCityName ? `- ${currentCityName}` : ""}`}
              </h1>
              <p className="text-sm text-slate-500">
                {isSuperadmin
                  ? "Pemantauan kondisi ketersediaan, status verifikasi, dan manajemen sumber air lintas kota"
                  : "Kelola titik sumber air, catat pengukuran manual, dan verifikasi kelayakan distribusi"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`${basePath}/water-sources/new`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Sumber Air</span>
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* Total Aktif */}
        {/* Total Aktif */}
        <button
          type="button"
          onClick={() => {
            setStatusFilter("all");
            setVerificationFilter("all");
          }}
          className={`text-left p-4 sm:p-5 rounded-2xl border transition shadow-2xs cursor-pointer ${
            statusFilter === "all" && verificationFilter === "all"
              ? "bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/20"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${statusFilter === "all" && verificationFilter === "all" ? "text-slate-300" : "text-slate-500"}`}>
              Total Aktif
            </span>
            <div className={`p-2 rounded-xl ${statusFilter === "all" && verificationFilter === "all" ? "bg-slate-800 text-white" : "bg-blue-50 text-blue-600"}`}>
              <Droplets className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold">
            {stats.total}
          </p>
          <span className={`text-xs mt-0.5 block ${statusFilter === "all" && verificationFilter === "all" ? "text-slate-300" : "text-slate-400"}`}>
            Sumber air operasional
          </span>
        </button>

        {/* Terverifikasi */}
        <button
          type="button"
          onClick={() =>
            setVerificationFilter(
              verificationFilter === "terverifikasi" ? "all" : "terverifikasi"
            )
          }
          className={`text-left p-4 sm:p-5 rounded-2xl border transition shadow-2xs cursor-pointer ${
            verificationFilter === "terverifikasi"
              ? "bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/20"
              : "bg-white border-slate-200 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${verificationFilter === "terverifikasi" ? "text-emerald-100" : "text-emerald-700"}`}>
              Terverifikasi
            </span>
            <div className={`p-2 rounded-xl ${verificationFilter === "terverifikasi" ? "bg-emerald-700 text-white" : "bg-emerald-50 text-emerald-600"}`}>
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className={`mt-2 text-2xl sm:text-3xl font-bold ${verificationFilter === "terverifikasi" ? "text-white" : "text-emerald-600"}`}>
            {stats.terverifikasi}
          </p>
          <span className={`text-xs mt-0.5 block ${verificationFilter === "terverifikasi" ? "text-emerald-100" : "text-emerald-600/80"}`}>
            Divalidasi petugas
          </span>
        </button>

        {/* Menunggu Verifikasi */}
        <button
          type="button"
          onClick={() =>
            setVerificationFilter(
              verificationFilter === "menunggu_verifikasi" ? "all" : "menunggu_verifikasi"
            )
          }
          className={`text-left p-4 sm:p-5 rounded-2xl border transition shadow-2xs cursor-pointer ${
            verificationFilter === "menunggu_verifikasi"
              ? "bg-amber-600 text-white border-amber-600 ring-2 ring-amber-500/20"
              : "bg-white border-slate-200 hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${verificationFilter === "menunggu_verifikasi" ? "text-amber-100" : "text-amber-700"}`}>
              Menunggu Verif
            </span>
            <div className={`p-2 rounded-xl ${verificationFilter === "menunggu_verifikasi" ? "bg-amber-700 text-white" : "bg-amber-50 text-amber-600"}`}>
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className={`mt-2 text-2xl sm:text-3xl font-bold ${verificationFilter === "menunggu_verifikasi" ? "text-white" : "text-amber-600"}`}>
            {stats.menunggu_verifikasi}
          </p>
          <span className={`text-xs mt-0.5 block ${verificationFilter === "menunggu_verifikasi" ? "text-amber-100" : "text-amber-600/80"}`}>
            Perlu verifikasi ulang
          </span>
        </button>

        {/* Waspada / Kritis */}
        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "kritis" ? "all" : "kritis")
          }
          className={`text-left p-4 sm:p-5 rounded-2xl border transition shadow-2xs cursor-pointer ${
            statusFilter === "kritis" || statusFilter === "waspada"
              ? "bg-rose-600 text-white border-rose-600 ring-2 ring-rose-500/20"
              : "bg-white border-slate-200 hover:border-rose-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${statusFilter === "kritis" || statusFilter === "waspada" ? "text-rose-100" : "text-rose-700"}`}>
              Waspada / Kritis
            </span>
            <div className={`p-2 rounded-xl ${statusFilter === "kritis" || statusFilter === "waspada" ? "bg-rose-700 text-white" : "bg-rose-50 text-rose-600"}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className={`mt-2 text-2xl sm:text-3xl font-bold ${statusFilter === "kritis" || statusFilter === "waspada" ? "text-white" : "text-rose-600"}`}>
            {stats.waspada + stats.kritis}
          </p>
          <span className={`text-xs mt-0.5 block ${statusFilter === "kritis" || statusFilter === "waspada" ? "text-rose-100" : "text-rose-600/80"}`}>
            {stats.waspada} waspada, {stats.kritis} kritis
          </span>
        </button>

        {/* Aman / Normal */}
        <button
          type="button"
          onClick={() =>
            setStatusFilter(statusFilter === "aman" ? "all" : "aman")
          }
          className={`text-left p-4 sm:p-5 rounded-2xl border transition shadow-2xs col-span-2 lg:col-span-1 cursor-pointer ${
            statusFilter === "aman" || statusFilter === "normal"
              ? "bg-blue-600 text-white border-blue-600 ring-2 ring-blue-500/20"
              : "bg-white border-slate-200 hover:border-blue-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${statusFilter === "aman" || statusFilter === "normal" ? "text-blue-100" : "text-blue-700"}`}>
              Aman / Normal
            </span>
            <div className={`p-2 rounded-xl ${statusFilter === "aman" || statusFilter === "normal" ? "bg-blue-700 text-white" : "bg-blue-50 text-blue-600"}`}>
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className={`mt-2 text-2xl sm:text-3xl font-bold ${statusFilter === "aman" || statusFilter === "normal" ? "text-white" : "text-blue-600"}`}>
            {stats.aman + stats.normal}
          </p>
          <span className={`text-xs mt-0.5 block ${statusFilter === "aman" || statusFilter === "normal" ? "text-blue-100" : "text-blue-600/80"}`}>
            Kondisi ketersediaan baik
          </span>
        </button>
      </div>

      {/* Tab Filter Soft Delete (Khusus Superadmin) */}
      {isSuperadmin && (
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setDeletedStatusTab("active")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              deletedStatusTab === "active"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sumber Air Aktif ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setDeletedStatusTab("deleted")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              deletedStatusTab === "deleted"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Terhapus (Soft Delete) ({stats.deleted})
          </button>
          <button
            type="button"
            onClick={() => setDeletedStatusTab("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              deletedStatusTab === "all"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Semua ({stats.total + stats.deleted})
          </button>
        </div>
      )}

      {/* Toolbar Filter & Pencarian */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-4">
        {/* Input Pencarian */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama sumber air atau alamat..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Filter Dropdown */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Filter Kota (Hanya Superadmin) */}
          {isSuperadmin && (
            <div className="relative min-w-[150px]">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Semua Kota</option>
                {cities.filter((city) => !city.deleted_at).map((city) => (
                  <option key={city.id} value={city.id}>
                    {city.name}
                  </option>
                ))}
              </select>
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {/* Filter Asal Air Baku */}
          <div className="relative min-w-[150px]">
            <select
              value={rawSourceFilter}
              onChange={(e) => setRawSourceFilter(e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Semua Asal Air Baku</option>
              {RAW_WATER_SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Filter Kondisi */}
          <div className="relative min-w-[140px]">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Semua Kondisi</option>
              {WATER_SOURCE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Filter Status Verifikasi */}
          <div className="relative min-w-[145px]">
            <select
              value={verificationFilter}
              onChange={(e) => setVerificationFilter(e.target.value)}
              className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Semua Verifikasi</option>
              {WATER_SOURCE_VERIFICATION_STATUSES.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Tabel Data Sumber Air */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
            <p className="text-sm font-medium">Memuat data sumber air...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 space-y-2">
            <AlertTriangle className="w-8 h-8 mx-auto" />
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={() => reloadData()}
              className="mt-2 px-4 py-2 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
            >
              Coba Lagi
            </button>
          </div>
        ) : waterSources.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <Waves className="w-12 h-12 mx-auto text-slate-300" />
            <h3 className="text-base font-semibold text-slate-700">
              Tidak ada sumber air yang ditemukan
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {search || rawSourceFilter !== "all" || statusFilter !== "all" || verificationFilter !== "all"
                ? "Tidak ada data yang cocok dengan kriteria filter saat ini."
                : "Belum ada titik sumber air yang terdaftar. Tambahkan sumber air baru melalui tombol di atas."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">Nama Fasilitas Reservoir</th>
                  <th className="py-3.5 px-4">Asal Air Baku</th>
                  <th className="py-3.5 px-4">Kapasitas &amp; Sisa</th>
                  {isSuperadmin && <th className="py-3.5 px-4">Wilayah Kota</th>}
                  <th className="py-3.5 px-4">Kondisi Ketersediaan</th>
                  <th className="py-3.5 px-4">Status Verifikasi</th>
                  <th className="py-3.5 px-4">Lokasi</th>
                  <th className="py-3.5 px-4">Pembaruan</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {waterSources.map((ws) => {
                  const isDeleted = ws.deleted_at !== null;
                  const isVerified = ws.verification_status === "terverifikasi";
                  const rawMeta = getRawSourceMeta(ws.raw_water_source || ws.type);

                  return (
                    <tr
                      key={ws.id}
                      className={`hover:bg-slate-50/80 transition-colors group ${
                        isDeleted ? "bg-rose-50/30 opacity-75" : ""
                      }`}
                    >
                      {/* Nama */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`${basePath}/water-sources/${ws.id}`}
                            className="font-semibold text-slate-900 group-hover:text-blue-600 transition"
                          >
                            {ws.name}
                          </Link>
                          {isDeleted && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                              Terhapus
                            </span>
                          )}
                        </div>
                        {ws.address && (
                          <p className="text-xs text-slate-400 truncate max-w-xs mt-0.5">
                            {ws.address}
                          </p>
                        )}
                      </td>

                      {/* Asal Air Baku */}
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border ${rawMeta.badgeClass}`}>
                          {rawMeta.label}
                        </span>
                      </td>

                      {/* Kapasitas & Sisa Volume */}
                      <td className="py-3.5 px-4 text-xs font-mono">
                        <div className="font-semibold text-slate-800">
                          {ws.capacity_liter ? `${ws.capacity_liter.toLocaleString("id-ID")} L` : "-"}
                        </div>
                        {ws.current_volume_liter !== null && ws.current_volume_liter !== undefined && (
                          <span className="text-[11px] text-slate-500 block">
                            Sisa: {ws.current_volume_liter.toLocaleString("id-ID")} L
                          </span>
                        )}
                      </td>

                      {/* Kota (Superadmin) */}
                      {isSuperadmin && (
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          {ws.city_name}
                        </td>
                      )}

                      {/* Kondisi Ketersediaan */}
                      <td className="py-3.5 px-4">{getStatusBadge(ws.status)}</td>

                      {/* Status Verifikasi Petugas */}
                      <td className="py-3.5 px-4">
                        {getVerificationBadge(ws.verification_status)}
                      </td>

                      {/* Lokasi */}
                      <td className="py-3.5 px-4">
                        {typeof ws.latitude === "number" && typeof ws.longitude === "number" ? (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-600 font-mono">
                            <MapPin className="w-3.5 h-3.5 text-blue-500" />
                            {ws.latitude.toFixed(4)}, {ws.longitude.toFixed(4)}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            Tanpa GPS
                          </span>
                        )}
                      </td>

                      {/* Pembaruan */}
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {ws.updated_at
                          ? new Date(ws.updated_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "-"}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {!isDeleted ? (
                            <>
                              {/* Tombol Verifikasi / Batalkan Verifikasi Langsung */}
                              {!isVerified ? (
                                <button
                                  onClick={() => handleDirectToggleVerification(ws.id, true)}
                                  title="Verifikasi Kelayakan Sumber Air"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 transition"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleDirectToggleVerification(ws.id, false)}
                                  title="Batalkan Verifikasi Kelayakan"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition"
                                >
                                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                                </button>
                              )}

                              {/* Shortcut Catat Pengukuran */}
                              <Link
                                href={`${basePath}/water-sources/${ws.id}/measurements/new`}
                                title="Catat Pengukuran Lapangan"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                              >
                                <ClipboardPen className="w-4 h-4 text-blue-600" />
                              </Link>

                              {/* Lihat Detail */}
                              <Link
                                href={`${basePath}/water-sources/${ws.id}`}
                                title="Lihat Detail Sumber Air"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition"
                              >
                                <Eye className="w-4 h-4" />
                              </Link>

                              {/* Ubah Data (Edit) */}
                              <Link
                                href={`${basePath}/water-sources/${ws.id}/edit`}
                                title="Edit Data & Parameter"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition"
                              >
                                <Edit2 className="w-4 h-4" />
                              </Link>

                              {/* Tombol Hapus (Soft Delete, Hanya Superadmin & Admin) */}
                              {!isOfficer && (
                                <button
                                  onClick={() => {
                                    setDeleteTarget(ws);
                                    setDeleteError(null);
                                  }}
                                  title="Hapus Sumber Air (Soft Delete)"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </>
                          ) : (
                            /* Sumber Air Terhapus: Tombol Pulihkan (Superadmin) */
                            isSuperadmin && (
                              <button
                                onClick={() => handleRestore(ws.id)}
                                title="Pulihkan Sumber Air"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Pulihkan</span>
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL KONFIRMASI SOFT DELETE */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-lg">
                  Hapus Sumber Air?
                </h3>
                <p className="text-xs text-slate-500">
                  Data akan di-soft delete dan dapat dipulihkan oleh Superadmin.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {deleteError}
              </div>
            )}

            <div className="space-y-3 text-sm text-slate-600">
              <p>
                Anda akan menghapus data sumber air:{" "}
                <strong className="text-slate-900">{deleteTarget.name}</strong>.
              </p>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
                <p className="font-bold text-slate-800">
                  Ketentuan Integritas Data:
                </p>
                <p>
                  Sumber air tidak dapat dihapus bila masih digunakan oleh tugas distribusi aktif.
                  Bila dihapus, data hanya disembunyikan dari daftar operasional dan dapat dipulihkan
                  kembali oleh Superadmin.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteSource}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition disabled:opacity-50 flex items-center gap-1.5"
              >
                {isDeleting && (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Ya, Hapus Sumber Air</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
