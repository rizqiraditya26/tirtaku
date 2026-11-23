"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  Waves,
  ArrowLeft,
  Edit2,
  Trash2,
  Building2,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  RefreshCw,
  X,
  Sliders,
  ClipboardPen,
} from "lucide-react";
import type {
  WaterSource,
  WaterSourceStatus,
  WaterSourceVerificationStatus,
  WaterSourceMeasurementConfig,
  WaterSourceAvailabilitySummary,
} from "@/types/database";
import {
  RAW_WATER_SOURCES,
  WATER_SOURCE_STATUSES,
  WATER_SOURCE_VERIFICATION_STATUSES,
  MEASUREMENT_PARAMETERS_INFO,
  MEASUREMENT_UNITS_LABEL,
} from "@/types/database";
import { SourceAvailabilitySummaryCard } from "./SourceAvailabilitySummaryCard";
import { ReadingHistoryTable } from "./ReadingHistoryTable";
import { StatusHistoryTable } from "./StatusHistoryTable";

// Dynamic import mini map agar aman dari error SSR Leaflet (window is not defined)
const WaterSourceMiniMap = dynamic(
  () =>
    import("@/components/water-sources/WaterSourceMiniMap").then(
      (mod) => mod.WaterSourceMiniMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-64 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-blue-500" />
        <span>Memuat peta lokasi sumber air...</span>
      </div>
    ),
  }
);

interface WaterSourceDetailViewProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function WaterSourceDetailView({ id, role }: WaterSourceDetailViewProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [waterSource, setWaterSource] = useState<WaterSource | null>(null);
  const [hasActiveDistributions, setHasActiveDistributions] = useState(false);
  const [activeDistributionsCount, setActiveDistributionsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Aksi Verifikasi Langsung Petugas
  const [isVerifying, startVerifyTransition] = useTransition();

  // Modal Konfirmasi Soft Delete
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Konfigurasi Parameter (Read-only di halaman View)
  const [configs, setConfigs] = useState<WaterSourceMeasurementConfig[]>([]);

  // Ringkasan Kondisi Ketersediaan (Tahap 5A.3 - View)
  const [availabilitySummary, setAvailabilitySummary] =
    useState<WaterSourceAvailabilitySummary | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const fetchConfigs = useCallback(async () => {
    try {
      const res = await fetch(`/api/water-sources/${id}/measurement-configs`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.configs) {
        setConfigs(data.configs);
      }
    } catch (err) {
      console.error("Gagal memuat konfigurasi parameter:", err);
    }
  }, [id]);

  const fetchDetail = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(`/api/water-sources/${id}`, { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat detail sumber air.");
      }

      setWaterSource(data.waterSource);
      setAvailabilitySummary(data.availabilitySummary || null);
      setHasActiveDistributions(data.hasActiveDistributions || false);
      setActiveDistributionsCount(data.activeDistributionsCount || 0);

      await fetchConfigs();
    } catch (err: unknown) {
      console.error("Gagal refresh detail:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    }
  }, [id, fetchConfigs]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        const [wsRes, cfgRes] = await Promise.all([
          fetch(`/api/water-sources/${id}`, { cache: "no-store" }),
          fetch(`/api/water-sources/${id}/measurement-configs`, { cache: "no-store" }),
        ]);

        const data = await wsRes.json();
        const cfgData = await cfgRes.json();
        if (ignore) return;

        if (!wsRes.ok) {
          throw new Error(data.error || "Gagal memuat detail sumber air.");
        }

        setWaterSource(data.waterSource);
        setAvailabilitySummary(data.availabilitySummary || null);
        setHasActiveDistributions(data.hasActiveDistributions || false);
        setActiveDistributionsCount(data.activeDistributionsCount || 0);

        if (cfgRes.ok && cfgData.configs) {
          setConfigs(cfgData.configs);
        }
      } catch (err: unknown) {
        if (ignore) return;
        setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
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
  }, [id]);

  // Aksi Toggle Verifikasi Petugas Langsung
  async function handleToggleVerification(verify: boolean) {
    if (!waterSource) return;

    startVerifyTransition(async () => {
      try {
        const res = await fetch(`/api/water-sources/${id}/verification`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            verify,
            note: verify
              ? "Diverifikasi kelayakannya oleh petugas lapangan."
              : "Verifikasi kelayakan dibatalkan oleh petugas.",
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal mengubah status verifikasi.");
        }

        setToastMessage(data.message);
        setRefreshSignal((prev) => prev + 1);
        await fetchDetail();
      } catch (err: unknown) {
        setToastMessage(err instanceof Error ? err.message : "Gagal memverifikasi.");
      }
    });
  }

  // Aksi Soft Delete Sumber Air
  async function handleDelete() {
    if (!waterSource) return;
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const res = await fetch(`/api/water-sources/${id}`, {
          method: "DELETE",
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menghapus sumber air.");
        }

        router.push(`${basePath}/water-sources`);
        router.refresh();
      } catch (err: unknown) {
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus data.");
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
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${s.badgeClass}`}
      >
        <span className={`w-2 h-2 rounded-full ${s.bgLightClass}`} />
        {s.label}
      </span>
    );
  };

  const getVerificationBadge = (verif: WaterSourceVerificationStatus) => {
    const v = WATER_SOURCE_VERIFICATION_STATUSES.find((item) => item.value === verif);
    if (!v) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${v.badgeClass}`}
      >
        <span className={`w-2 h-2 rounded-full ${v.bgLightClass}`} />
        {v.label}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat rincian sumber air...</p>
      </div>
    );
  }

  if (error || !waterSource) {
    return (
      <div className="max-w-4xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Sumber Air Tidak Ditemukan
        </h2>
        <p className="text-sm text-slate-500">{error || "Data tidak ditemukan."}</p>
        <Link
          href={`${basePath}/water-sources`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar</span>
        </Link>
      </div>
    );
  }

  const hasCapacity =
    waterSource.capacity_liter !== null && waterSource.capacity_liter !== undefined;

  const hasCoords =
    waterSource.latitude !== null &&
    waterSource.latitude !== undefined &&
    waterSource.longitude !== null &&
    waterSource.longitude !== undefined;

  const isVerified = waterSource.verification_status === "terverifikasi";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-xs">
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

      {/* Breadcrumb & Kembali */}
      <div className="flex items-center justify-between">
        <Link
          href={`${basePath}/water-sources`}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium text-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Sumber Air</span>
        </Link>
      </div>

      {/* Header Detail Sumber Air */}
      <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-blue-50 text-blue-600 shrink-0">
              <Waves className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {waterSource.name}
                </h1>
                {getStatusBadge(waterSource.status)}
                {getVerificationBadge(waterSource.verification_status)}
              </div>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  Bak Reservoir Air Bersih
                </span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold border ${getRawSourceMeta(waterSource.raw_water_source || waterSource.type).badgeClass}`}>
                  Asal: {getRawSourceMeta(waterSource.raw_water_source || waterSource.type).label}
                </span>
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {waterSource.city_name}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Tombol Verifikasi Langsung */}
            {!isVerified ? (
              <button
                type="button"
                onClick={() => handleToggleVerification(true)}
                disabled={isVerifying}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition shadow-xs disabled:opacity-50"
              >
                {isVerifying ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>Verifikasi Kelayakan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleVerification(false)}
                disabled={isVerifying}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100 transition shadow-xs disabled:opacity-50"
              >
                {isVerifying ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                )}
                <span>Batalkan Verifikasi</span>
              </button>
            )}

            {/* Catat Pengukuran (Halaman Khusus) */}
            <Link
              href={`${basePath}/water-sources/${id}/measurements/new`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs"
            >
              <ClipboardPen className="w-3.5 h-3.5" />
              <span>Catat Pengukuran</span>
            </Link>

            {/* Edit Sumber Air (Sekaligus Konfigurasi Parameter Terpusat) */}
            <Link
              href={`${basePath}/water-sources/${id}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Ubah &amp; Konfigurasi</span>
            </Link>

            {/* Hapus (Soft Delete, Superadmin & Admin) */}
            {!isOfficer && (
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(true);
                  setDeleteError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>

        {/* Peringatan Verifikasi & Kondisi */}
        {!isVerified && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Menunggu Verifikasi Petugas:</p>
              <p className="text-amber-800">
                Sumber air ini belum diverifikasi kelayakannya oleh petugas. Periksa kondisi ketersediaan
                lalu klik tombol <strong>Verifikasi Kelayakan</strong> di atas untuk memvalidasi sumber air.
              </p>
            </div>
          </div>
        )}

        {/* Info Distribusi Berjalan */}
        {hasActiveDistributions && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Sedang digunakan dalam <strong>{activeDistributionsCount}</strong> tugas
                distribusi air yang berstatus dijadwalkan / dalam proses.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Ringkasan Kondisi Ketersediaan Air */}
      <SourceAvailabilitySummaryCard
        waterSourceName={waterSource.name}
        rawWaterSource={waterSource.raw_water_source || waterSource.type}
        waterSourceType={waterSource.raw_water_source || waterSource.type}
        operationalStatus={waterSource.status}
        verificationStatus={waterSource.verification_status}
        summary={availabilitySummary}
        configs={configs}
      />

      {/* Lokasi & Informasi Titik Sumber Air */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <MapPin className="w-5 h-5 text-emerald-600" />
          <h3 className="font-bold text-slate-900 text-sm">
            Lokasi &amp; Informasi Titik Sumber Air
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="space-y-3.5">
            <div>
              <span className="font-semibold text-slate-500 block uppercase tracking-wider text-[10px]">
                Wilayah Kota
              </span>
              <p className="text-slate-800 font-semibold text-sm mt-0.5">
                {waterSource.city_name}
              </p>
            </div>

            <div>
              <span className="font-semibold text-slate-500 block uppercase tracking-wider text-[10px]">
                Alamat / Keterangan Titik
              </span>
              <p className="text-slate-700 mt-0.5 leading-relaxed">
                {waterSource.address || "Tidak ada keterangan alamat tertulis."}
              </p>
            </div>

            {hasCapacity && (
              <div>
                <span className="font-semibold text-slate-500 block uppercase tracking-wider text-[10px]">
                  Kapasitas Wadah Reservoir
                </span>
                <p className="text-slate-800 font-mono font-bold mt-0.5 text-sm">
                  {waterSource.capacity_liter!.toLocaleString("id-ID")} Liter
                </p>
                {waterSource.current_volume_liter !== null && waterSource.current_volume_liter !== undefined && (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
                      <span>Volume Tersedia: {waterSource.current_volume_liter.toLocaleString("id-ID")} L</span>
                      <span>
                        {Math.min(
                          100,
                          Math.round((waterSource.current_volume_liter / waterSource.capacity_liter!) * 100)
                        )}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((waterSource.current_volume_liter / waterSource.capacity_liter!) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                  Latitude
                </span>
                <p className="text-slate-800 font-mono text-xs mt-0.5">
                  {waterSource.latitude !== null ? waterSource.latitude : "-"}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                  Longitude
                </span>
                <p className="text-slate-800 font-mono text-xs mt-0.5">
                  {waterSource.longitude !== null ? waterSource.longitude : "-"}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Dibuat:{" "}
                {waterSource.created_at
                  ? new Date(waterSource.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "-"}
              </span>
              <span>
                Diperbarui:{" "}
                {waterSource.updated_at
                  ? new Date(waterSource.updated_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "-"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Peta Mini Lokasi Geografis (Hanya jika koordinat tersedia) */}
      {hasCoords && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-blue-600" />
              <h3 className="font-bold text-slate-900 text-sm">
                Peta Lokasi Sumber Air
              </h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              {waterSource.latitude?.toFixed(5)}, {waterSource.longitude?.toFixed(5)}
            </span>
          </div>

          <WaterSourceMiniMap
            latitude={waterSource.latitude!}
            longitude={waterSource.longitude!}
            name={waterSource.name}
            cityName={waterSource.city_name}
            statusLabel={
              WATER_SOURCE_STATUSES.find((s) => s.value === waterSource.status)?.label
            }
          />
        </div>
      )}

      {/* Parameter Pengukuran Terdaftar (Tampilan Read-Only di Halaman View) */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                Parameter Pengukuran &amp; Ambang Batas
              </h3>
              <p className="text-xs text-slate-500">
                Konfigurasi parameter aktif yang dipantau pada sumber air ini
              </p>
            </div>
          </div>
          <Link
            href={`${basePath}/water-sources/${id}/edit`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Kelola di Halaman Edit</span>
          </Link>
        </div>

        {configs.length === 0 ? (
          <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-xs">
            Belum ada parameter pengukuran yang dikonfigurasi. Kunjungi halaman Edit untuk menambah parameter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {configs.map((cfg) => {
              const info = MEASUREMENT_PARAMETERS_INFO[cfg.parameter];
              const unitLabel = MEASUREMENT_UNITS_LABEL[cfg.unit] || cfg.unit;
              return (
                <div
                  key={cfg.id}
                  className={`p-4 rounded-xl border transition ${
                    cfg.is_active
                      ? "bg-slate-50/60 border-slate-200"
                      : "bg-slate-100/50 border-slate-200 opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs">
                      {info?.label || cfg.parameter}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        cfg.is_active
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {cfg.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Satuan: <strong>{unitLabel}</strong>
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-slate-200/80 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-amber-700 font-semibold block">Ambang Waspada:</span>
                      <span className="font-mono text-slate-800">
                        {cfg.warning_threshold !== null
                          ? `${cfg.warning_threshold} ${cfg.unit}`
                          : "Belum Ditentukan"}
                      </span>
                    </div>
                    <div>
                      <span className="text-rose-700 font-semibold block">Ambang Kritis:</span>
                      <span className="font-mono text-slate-800">
                        {cfg.critical_threshold !== null
                          ? `${cfg.critical_threshold} ${cfg.unit}`
                          : "Belum Ditentukan"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Riwayat Pengukuran Sumber Air */}
      <div id="readings-history-section">
        <ReadingHistoryTable
          waterSourceId={id}
          configs={configs}
          refreshSignal={refreshSignal}
        />
      </div>

      {/* Riwayat Perubahan Status & Verifikasi */}
      <div id="status-history-section">
        <StatusHistoryTable
          waterSourceId={id}
          refreshSignal={refreshSignal}
        />
      </div>

      {/* MODAL KONFIRMASI SOFT DELETE */}
      {deleteModalOpen && (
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
                <strong className="text-slate-900">{waterSource.name}</strong>.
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
                onClick={() => setDeleteModalOpen(false)}
                disabled={isDeleting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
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
