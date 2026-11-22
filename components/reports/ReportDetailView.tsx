"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  MessageSquare,
  ArrowLeft,
  Edit2,
  Trash2,
  Building2,
  User,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Calendar,
  RefreshCw,
  X,
  ExternalLink,
  Truck,
  ShieldCheck,
} from "lucide-react";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
} from "@/types/database";
import {
  DROUGHT_REPORT_SEVERITIES,
  DROUGHT_REPORT_STATUSES,
} from "@/types/database";

// Dynamic import Leaflet map agar aman dari error SSR
const ReportMiniMap = dynamic(
  () =>
    import("@/components/reports/ReportMiniMap").then(
      (mod) => mod.ReportMiniMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-64 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
        <RefreshCw className="w-5 h-5 animate-spin mr-2 text-blue-500" />
        <span>Memuat peta lokasi aduan kekeringan...</span>
      </div>
    ),
  }
);

interface ReportDetailViewProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function ReportDetailView({ id, role }: ReportDetailViewProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const canDelete = isSuperadmin || role === "admin";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [report, setReport] = useState<DroughtReport | null>(null);
  const [isLinkedToDistribution, setIsLinkedToDistribution] = useState(false);
  const [linkedDistributionsCount, setLinkedDistributionsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Status transition feedback
  const [isUpdatingStatus, startStatusTransition] = useTransition();
  const [statusSelectorOpen, setStatusSelectorOpen] = useState(false);

  // Modal konfirmasi hapus
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(`/api/reports/${id}`, { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat rincian laporan.");
      }

      setReport(data.report);
      setIsLinkedToDistribution(data.isLinkedToDistribution || false);
      setLinkedDistributionsCount(data.linkedDistributionsCount || 0);
    } catch (err: unknown) {
      console.error("Gagal refresh detail laporan:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setError(null);
        const res = await fetch(`/api/reports/${id}`, { cache: "no-store" });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat rincian laporan.");
        }

        setReport(data.report);
        setIsLinkedToDistribution(data.isLinkedToDistribution || false);
        setLinkedDistributionsCount(data.linkedDistributionsCount || 0);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load detail laporan:", err);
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
  }, [id]);

  // Aksi Ubah Status
  async function handleChangeStatus(newStatus: DroughtReportStatus) {
    if (!report) return;
    setStatusSelectorOpen(false);

    startStatusTransition(async () => {
      try {
        const res = await fetch(`/api/reports/${id}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal mengubah status laporan.");
        }

        setToastMessage(data.message || `Status berhasil diubah menjadi ${newStatus}.`);
        await fetchDetail();
      } catch (err: unknown) {
        setToastMessage(err instanceof Error ? err.message : "Gagal mengubah status.");
      }
    });
  }

  // Aksi Hapus Laporan
  async function handleDelete() {
    if (!report) return;
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const res = await fetch(`/api/reports/${id}`, {
          method: "DELETE",
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal menghapus laporan.");
        }

        router.push(`${basePath}/reports`);
        router.refresh();
      } catch (err: unknown) {
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus data.");
      }
    });
  }

  const getSeverityBadge = (sev: DroughtReportSeverity) => {
    const s = DROUGHT_REPORT_SEVERITIES.find((item) => item.value === sev);
    if (!s) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${s.badgeClass}`}
      >
        <span className={`w-2 h-2 rounded-full ${s.bgLightClass}`} />
        Tingkat: {s.label}
      </span>
    );
  };

  const getStatusBadge = (st: DroughtReportStatus) => {
    const s = DROUGHT_REPORT_STATUSES.find((item) => item.value === st);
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

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat detail laporan kekeringan...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-4xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Laporan Tidak Ditemukan
        </h2>
        <p className="text-sm text-slate-500">{error || "Data tidak ditemukan."}</p>
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
      </div>
    );
  }

  const hasCoords =
    report.latitude !== null &&
    report.latitude !== undefined &&
    report.longitude !== null &&
    report.longitude !== undefined;

  // Sanitasi nomor untuk WhatsApp click to chat (buang karakter non-digit, ubah 08.. jadi 628..)
  let waLink: string | null = null;
  if (report.reporter_phone) {
    const digitsOnly = report.reporter_phone.replace(/\D/g, "");
    if (digitsOnly.startsWith("08")) {
      waLink = `https://wa.me/62${digitsOnly.slice(1)}`;
    } else if (digitsOnly.startsWith("62")) {
      waLink = `https://wa.me/${digitsOnly}`;
    } else if (digitsOnly.length >= 8) {
      waLink = `https://wa.me/${digitsOnly}`;
    }
  }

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
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium text-sm transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
      </div>

      {/* Header Detail Laporan */}
      <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-2xl bg-amber-50 text-amber-600 shrink-0">
              <MessageSquare className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  {report.reporter_name || "Aduan Warga Anonim"}
                </h1>
                {getStatusBadge(report.status)}
                {getSeverityBadge(report.severity)}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 flex items-center gap-2">
                <span>Catatan Manual WhatsApp</span>
                <span>&bull;</span>
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {report.city_name}
                </span>
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Quick Status Updater */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStatusSelectorOpen(!statusSelectorOpen)}
                disabled={isUpdatingStatus}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold hover:bg-blue-100 transition shadow-xs disabled:opacity-50"
              >
                {isUpdatingStatus ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                <span>Ubah Status...</span>
              </button>

              {statusSelectorOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-30 animate-in fade-in-50 zoom-in-95 duration-100 text-xs">
                  <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Pilih Status Baru
                  </div>
                  {DROUGHT_REPORT_STATUSES.map((st) => (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => handleChangeStatus(st.value)}
                      className={`w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between ${
                        report.status === st.value ? "font-bold text-blue-600 bg-blue-50/50" : "text-slate-700"
                      }`}
                    >
                      <span>{st.label}</span>
                      {report.status === st.value && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Tombol Edit Laporan */}
            <Link
              href={`${basePath}/reports/${id}/edit`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Laporan</span>
            </Link>

            {/* Tombol Hapus (Hanya Superadmin & Admin) */}
            {canDelete && (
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

        {/* Peringatan Status Menunggu */}
        {report.status === "menunggu" && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">Menunggu Verifikasi Petugas:</p>
              <p className="text-amber-800">
                Aduan ini baru dicatat dari WhatsApp dan belum diverifikasi kebenarannya di lapangan. Klik tombol <strong>Ubah Status</strong> di atas lalu pilih <strong>Diverifikasi</strong> setelah memastikan kondisi warga.
              </p>
            </div>
          </div>
        )}

        {/* Info Tautan Distribusi */}
        {isLinkedToDistribution && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Laporan ini telah ditautkan ke dalam <strong>{linkedDistributionsCount}</strong> tugas distribusi bantuan air bersih.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Grid Informasi Rinci */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Kolom Kiri: Kontak & Deskripsi Aduan */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              Kontak Pelapor &amp; Isi Aduan
            </h3>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                Nama Pelapor
              </span>
              <p className="text-slate-800 font-bold text-sm mt-0.5">
                {report.reporter_name || "Warga Anonim"}
              </p>
            </div>

            <div>
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                Nomor Telepon / WhatsApp
              </span>
              <div className="flex items-center justify-between mt-0.5">
                <span className="font-mono text-slate-900 font-semibold text-sm">
                  {report.reporter_phone || "Tidak ada nomor telepon tercatat"}
                </span>
                {waLink && (
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-[11px] transition"
                  >
                    <span>Buka WhatsApp</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                Isi Pesan Aduan Warga
              </span>
              <p className="text-slate-800 mt-1 leading-relaxed whitespace-pre-wrap bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs">
                {report.description || "Tidak ada catatan deskripsi tambahan dari pelapor."}
              </p>
            </div>
          </div>
        </div>

        {/* Kolom Kanan: Lokasi & Metadata */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <MapPin className="w-5 h-5 text-rose-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              Lokasi Kejadian &amp; Waktu
            </h3>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                Wilayah Kota
              </span>
              <p className="text-slate-800 font-semibold text-sm mt-0.5">
                {report.city_name}
              </p>
            </div>

            <div>
              <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                Alamat / Keterangan Lokasi
              </span>
              <p className="text-slate-700 mt-0.5 leading-relaxed">
                {report.address || "Tanpa alamat tertulis"}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                  Latitude
                </span>
                <p className="text-slate-800 font-mono text-xs mt-0.5">
                  {report.latitude !== null ? report.latitude : "-"}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-semibold text-slate-400 block uppercase tracking-wider text-[10px]">
                  Longitude
                </span>
                <p className="text-slate-800 font-mono text-xs mt-0.5">
                  {report.longitude !== null ? report.longitude : "-"}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Dicatat:{" "}
                {report.created_at
                  ? new Date(report.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "-"}
              </span>
              <span>
                Diperbarui:{" "}
                {report.updated_at
                  ? new Date(report.updated_at).toLocaleDateString("id-ID", {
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
              <MapPin className="w-5 h-5 text-orange-600" />
              <h3 className="font-bold text-slate-900 text-sm">
                Peta Titik Lokasi Kekeringan
              </h3>
            </div>
            <span className="text-xs text-slate-400 font-mono">
              {report.latitude?.toFixed(5)}, {report.longitude?.toFixed(5)}
            </span>
          </div>

          <ReportMiniMap
            latitude={report.latitude!}
            longitude={report.longitude!}
            reporterName={report.reporter_name}
            address={report.address}
            severityLabel={
              DROUGHT_REPORT_SEVERITIES.find((s) => s.value === report.severity)?.label
            }
          />
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-slate-200">
            <div className="flex items-center gap-3 text-rose-600 pb-2 border-b border-slate-100">
              <div className="p-2 rounded-xl bg-rose-50">
                <Trash2 className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Hapus Laporan Kekeringan
                </h3>
                <p className="text-xs text-slate-500">
                  Konfirmasi penghapusan permanen laporan warga
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus laporan aduan ini? Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs flex items-start gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Catatan integritas: Jika laporan ini terhubung ke tugas distribusi air, relasi tautan pada distribusi akan otomatis dilepas (*set NULL*).
              </span>
            </div>

            {deleteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                {isDeleting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus Laporan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
