"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  ArrowLeft,
  Trash2,
  Building2,
  User,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Calendar,
  RefreshCw,
  Phone,
  Droplets,
  RotateCcw,
} from "lucide-react";
import type {
  DroughtReport,
  DroughtReportStatus,
  WaterDischargeCondition,
} from "@/types/database";
import {
  WATER_DISCHARGE_CONDITIONS,
  DROUGHT_REPORT_STATUSES,
} from "@/types/database";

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Status transition feedback
  const [isUpdatingStatus, startStatusTransition] = useTransition();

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

  // Aksi Ubah Status (Verifikasi / Tolak)
  async function handleChangeStatus(newStatus: DroughtReportStatus) {
    if (!report) return;

    startStatusTransition(async () => {
      try {
        const res = await fetch(`/api/reports/${id}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui status verifikasi laporan.");
        }

        const label =
          newStatus === "terverifikasi"
            ? "Laporan berhasil diverifikasi."
            : newStatus === "ditolak"
            ? "Laporan berhasil ditolak."
            : "Status laporan dikembalikan ke Menunggu Verifikasi.";

        setToastMessage(label);
        await fetchDetail();
      } catch (err: unknown) {
        setToastMessage(err instanceof Error ? err.message : "Gagal mengubah status.");
      }
    });
  }

  // Aksi Hapus Laporan
  async function confirmDeleteReport() {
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
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus laporan.");
      }
    });
  }

  const getDischargeBadge = (cond: WaterDischargeCondition) => {
    const c = WATER_DISCHARGE_CONDITIONS.find((item) => item.value === cond);
    if (!c) return <span>{cond}</span>;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${c.badgeClass}`}
      >
        <Droplets className="w-4 h-4" />
        {c.label}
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
      <div className="p-16 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat detail laporan...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-xl mx-auto p-8 text-center text-rose-600 space-y-4">
        <AlertTriangle className="w-10 h-10 mx-auto" />
        <h2 className="text-lg font-bold">Laporan Tidak Dapat Dimuat</h2>
        <p className="text-sm text-slate-600">{error || "Data laporan tidak ditemukan."}</p>
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 text-xs font-semibold"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Header & Navigasi */}
      <div>
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 transition mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Detail Laporan Aduan
                </h1>
                {getStatusBadge(report.status)}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                ID Laporan: <span className="font-mono">{report.id}</span>
                {report.city_name ? ` • Wilayah ${report.city_name}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canDelete && (
              <button
                onClick={() => setDeleteModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-700 bg-rose-50/50 hover:bg-rose-100 text-xs font-semibold transition"
                title="Hapus Laporan"
              >
                <Trash2 className="w-4 h-4" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Panel Aksi Verifikasi */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Status Verifikasi Laporan
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Periksa rincian laporan di bawah, kemudian tentukan apakah laporan valid diverifikasi atau ditolak.
            </p>
          </div>
          <div>{getStatusBadge(report.status)}</div>
        </div>

        <div className="flex items-center gap-3 flex-wrap pt-1">
          {report.status !== "terverifikasi" && (
            <button
              onClick={() => handleChangeStatus("terverifikasi")}
              disabled={isUpdatingStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition shadow-xs disabled:opacity-50"
            >
              {isUpdatingStatus ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>Verifikasi Laporan</span>
            </button>
          )}

          {report.status !== "ditolak" && (
            <button
              onClick={() => handleChangeStatus("ditolak")}
              disabled={isUpdatingStatus}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold transition shadow-xs disabled:opacity-50"
            >
              {isUpdatingStatus ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <XCircle className="w-4 h-4" />
              )}
              <span>Tolak Laporan</span>
            </button>
          )}

          {report.status !== "menunggu_verifikasi" && (
            <button
              onClick={() => handleChangeStatus("menunggu_verifikasi")}
              disabled={isUpdatingStatus}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4 text-slate-400" />
              <span>Kembalikan ke Menunggu Verifikasi</span>
            </button>
          )}
        </div>
      </div>

      {/* Rincian Data Laporan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Kartu Kontak Pelapor */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <User className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Kontak Pelapor
            </h3>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <span className="text-xs text-slate-400 font-medium block">
                Nama Pelapor
              </span>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {report.reporter_name}
              </p>
            </div>

            <div>
              <span className="text-xs text-slate-400 font-medium block">
                Nomor Telepon
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <Phone className="w-4 h-4 text-emerald-600" />
                <a
                  href={`tel:${report.reporter_phone}`}
                  className="font-mono font-semibold text-slate-800 hover:text-blue-600 transition"
                >
                  {report.reporter_phone}
                </a>
              </div>
            </div>

            {report.created_at && (
              <div>
                <span className="text-xs text-slate-400 font-medium block">
                  Waktu Pelaporan
                </span>
                <div className="flex items-center gap-2 text-xs text-slate-600 mt-0.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {new Date(report.created_at).toLocaleDateString("id-ID", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })} WIB
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Kartu Kondisi Debit Air */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <Droplets className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Kondisi Debit Air yang Keluar
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-xs text-slate-400 font-medium block mb-1.5">
                Tingkat Debit
              </span>
              {getDischargeBadge(report.water_discharge_condition)}
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 leading-relaxed">
              {WATER_DISCHARGE_CONDITIONS.find(
                (c) => c.value === report.water_discharge_condition
              )?.description || "Informasi debit air dilaporkan warga."}
            </div>

            {report.city_name && (
              <div>
                <span className="text-xs text-slate-400 font-medium block mb-1">
                  Wilayah Kota
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                  <Building2 className="w-3.5 h-3.5 text-slate-500" />
                  {report.city_name}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Kartu Alamat Lengkap */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4 md:col-span-2">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <MapPin className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Alamat Lengkap / Lokasi Aduan
            </h3>
          </div>

          <div className="space-y-2">
            <p className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
              {report.address}
            </p>
          </div>
        </div>

        {/* Kartu Deskripsi Laporan */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4 md:col-span-2">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <MessageSquare className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              Deskripsi Laporan (Keluhan Tambahan)
            </h3>
          </div>

          <div>
            {report.description ? (
              <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-100">
                {report.description}
              </p>
            ) : (
              <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-xl border border-slate-100">
                Tidak ada catatan keluhan atau deskripsi tambahan yang disertakan pada laporan ini.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Hapus */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Laporan Ini?
                </h3>
                <p className="text-xs text-slate-500">
                  Data laporan akan dihapus secara permanen dari sistem.
                </p>
              </div>
            </div>

            {deleteError && (
              <p className="text-xs text-rose-600 font-medium">{deleteError}</p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteReport}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shadow-xs disabled:opacity-50"
              >
                {isDeleting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Ya, Hapus Laporan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
