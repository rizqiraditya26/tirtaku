"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Plus,
  Search,
  RefreshCw,
  Phone,
  Eye,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  X,
  MapPin,
  MessageSquare,
} from "lucide-react";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
  City,
} from "@/types/database";
import {
  DROUGHT_REPORT_SEVERITIES,
  DROUGHT_REPORT_STATUSES,
} from "@/types/database";

interface ReportsManagementProps {
  role: "superadmin" | "admin" | "officer";
  currentCityName?: string;
}

interface SummaryData {
  total: number;
  menunggu: number;
  diverifikasi: number;
  ditangani: number;
  selesai: number;
  darurat: number;
}

export function ReportsManagement({
  role,
  currentCityName,
}: ReportsManagementProps) {
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const canDelete = isSuperadmin || role === "admin";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [reports, setReports] = useState<DroughtReport[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    total: 0,
    menunggu: 0,
    diverifikasi: 0,
    ditangani: 0,
    selesai: 0,
    darurat: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Feedback toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal konfirmasi hapus
  const [reportToDelete, setReportToDelete] = useState<DroughtReport | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Quick verify action transition
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (severityFilter !== "all") params.set("severity", severityFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

      const res = await fetch(`/api/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar laporan kekeringan.");
      }

      setReports(data.reports || []);
      if (data.summary) {
        setSummary(data.summary);
      }
      if (data.cities) {
        setCities(data.cities);
      }
    } catch (err: unknown) {
      console.error("Gagal mengambil data laporan:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [search, severityFilter, statusFilter, cityFilter, isSuperadmin]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (severityFilter !== "all") params.set("severity", severityFilter);
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

        const res = await fetch(`/api/reports?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat daftar laporan kekeringan.");
        }

        setReports(data.reports || []);
        if (data.summary) {
          setSummary(data.summary);
        }
        if (data.cities) {
          setCities(data.cities);
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal mengambil data laporan:", err);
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
  }, [search, severityFilter, statusFilter, cityFilter, isSuperadmin]);

  // Aksi Cepat Verifikasi Langsung (menunggu -> diverifikasi)
  async function handleQuickVerify(reportId: string) {
    setVerifyingId(reportId);
    try {
      const res = await fetch(`/api/reports/${reportId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "diverifikasi" }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memverifikasi laporan.");
      }

      setToastMessage("Laporan berhasil diverifikasi oleh petugas.");
      await fetchReports();
    } catch (err: unknown) {
      setToastMessage(err instanceof Error ? err.message : "Gagal memverifikasi.");
    } finally {
      setVerifyingId(null);
    }
  }

  // Aksi Hapus Laporan
  async function confirmDeleteReport() {
    if (!reportToDelete) return;
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const res = await fetch(`/api/reports/${reportToDelete.id}`, {
          method: "DELETE",
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal menghapus laporan.");
        }

        setToastMessage("Laporan kekeringan berhasil dihapus.");
        setReportToDelete(null);
        await fetchReports();
      } catch (err: unknown) {
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus.");
      }
    });
  }

  const getSeverityBadge = (sev: DroughtReportSeverity) => {
    const s = DROUGHT_REPORT_SEVERITIES.find((item) => item.value === sev);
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

  const getStatusBadge = (st: DroughtReportStatus) => {
    const s = DROUGHT_REPORT_STATUSES.find((item) => item.value === st);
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

      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Laporan Kekeringan
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200/80">
                  Input WhatsApp Manual
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Pencatatan pesan aduan darurat air bersih dari warga yang diterima petugas melalui WhatsApp
                {currentCityName && !isSuperadmin ? ` • Wilayah ${currentCityName}` : ""}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href={`${basePath}/reports/new`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 transition shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Laporan Baru</span>
          </Link>
        </div>
      </div>

      {/* Kartu Ringkasan Metrik (KPI) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Total Aduan
          </span>
          <p className="text-2xl font-bold text-slate-900 font-mono">
            {summary.total}
          </p>
          <span className="text-[10px] text-slate-400">Seluruh laporan tercatat</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider block">
            Menunggu
          </span>
          <p className="text-2xl font-bold text-amber-700 font-mono">
            {summary.menunggu}
          </p>
          <span className="text-[10px] text-amber-600/80">Belum diverifikasi</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider block">
            Diverifikasi
          </span>
          <p className="text-2xl font-bold text-blue-700 font-mono">
            {summary.diverifikasi}
          </p>
          <span className="text-[10px] text-blue-600/80">Siap ditindaklanjuti</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-orange-600 uppercase tracking-wider block">
            Ditangani
          </span>
          <p className="text-2xl font-bold text-orange-700 font-mono">
            {summary.ditangani}
          </p>
          <span className="text-[10px] text-orange-600/80">Proses distribusi air</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider block">
            Selesai
          </span>
          <p className="text-2xl font-bold text-emerald-700 font-mono">
            {summary.selesai}
          </p>
          <span className="text-[10px] text-emerald-600/80">Kebutuhan terpenuhi</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-rose-200 bg-rose-50/20 shadow-2xs space-y-1">
          <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider block">
            Darurat
          </span>
          <p className="text-2xl font-bold text-rose-700 font-mono">
            {summary.darurat}
          </p>
          <span className="text-[10px] text-rose-600/80">Kritis mendesak</span>
        </div>
      </div>

      {/* Toolbar Filter & Pencarian */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Kolom Pencarian */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari pelapor, telepon WA, atau alamat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          {/* Filter Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Semua Status Laporan</option>
              {DROUGHT_REPORT_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  Status: {st.label}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Severity */}
          <div>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Semua Tingkat Keparahan</option>
              {DROUGHT_REPORT_SEVERITIES.map((sv) => (
                <option key={sv.value} value={sv.value}>
                  Keparahan: {sv.label}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Kota (Hanya Superadmin) */}
          {isSuperadmin && (
            <div>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
              >
                <option value="all">Seluruh Kota Nasional</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.province})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {(search || severityFilter !== "all" || statusFilter !== "all" || cityFilter !== "all") && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
            <span>Filter aktif diterapkan pada daftar laporan.</span>
            <button
              onClick={() => {
                setSearch("");
                setSeverityFilter("all");
                setStatusFilter("all");
                setCityFilter("all");
              }}
              className="text-blue-600 hover:text-blue-800 font-semibold"
            >
              Reset Semua Filter
            </button>
          </div>
        )}
      </div>

      {/* Tabel Daftar Laporan */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
            <p className="text-xs sm:text-sm font-medium">Memuat data laporan kekeringan...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 space-y-3">
            <AlertTriangle className="w-8 h-8 mx-auto" />
            <p className="text-sm font-medium">{error}</p>
            <button
              onClick={() => fetchReports()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        ) : reports.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <MessageSquare className="w-12 h-12 mx-auto text-slate-300" />
            <h3 className="text-base font-semibold text-slate-700">
              Tidak ada laporan yang ditemukan
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {search || severityFilter !== "all" || statusFilter !== "all" || cityFilter !== "all"
                ? "Tidak ada laporan yang sesuai dengan kriteria filter saat ini."
                : "Belum ada aduan kekeringan yang dicatat dari WhatsApp. Tekan tombol Catat Laporan Baru di atas untuk memasukkan pesan aduan warga."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">Kontak Pelapor</th>
                  <th className="py-3.5 px-4">Alamat / Lokasi Aduan</th>
                  {isSuperadmin && <th className="py-3.5 px-4">Wilayah Kota</th>}
                  <th className="py-3.5 px-4">Tingkat Keparahan</th>
                  <th className="py-3.5 px-4">Status Laporan</th>
                  <th className="py-3.5 px-4">Tanggal Masuk</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => {
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Pelapor */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          <Link
                            href={`${basePath}/reports/${r.id}`}
                            className="font-semibold text-slate-900 group-hover:text-blue-600 transition block text-sm"
                          >
                            {r.reporter_name || "Warga Anonim"}
                          </Link>
                          {r.reporter_phone ? (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 font-mono">
                              <Phone className="w-3 h-3 text-emerald-600" />
                              {r.reporter_phone}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">
                              Tanpa nomor kontak
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Alamat */}
                      <td className="py-3.5 px-4">
                        <div className="max-w-xs">
                          <p className="text-xs text-slate-800 line-clamp-2">
                            {r.address || "Tanpa alamat tertulis"}
                          </p>
                          {r.latitude !== null && r.longitude !== null ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 font-mono mt-0.5">
                              <MapPin className="w-3 h-3" />
                              {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              Tanpa GPS
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kota (Superadmin) */}
                      {isSuperadmin && (
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                          {r.city_name}
                        </td>
                      )}

                      {/* Tingkat Keparahan */}
                      <td className="py-3.5 px-4">
                        {getSeverityBadge(r.severity)}
                      </td>

                      {/* Status Laporan */}
                      <td className="py-3.5 px-4">
                        {getStatusBadge(r.status)}
                      </td>

                      {/* Tanggal Masuk */}
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {r.created_at
                          ? new Date(r.created_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "-"}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Quick Verify button jika masih menunggu */}
                          {r.status === "menunggu" && (
                            <button
                              onClick={() => handleQuickVerify(r.id)}
                              disabled={verifyingId === r.id}
                              title="Verifikasi Laporan Langsung"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                            >
                              {verifyingId === r.id ? (
                                <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                              )}
                            </button>
                          )}

                          {/* Detail */}
                          <Link
                            href={`${basePath}/reports/${r.id}`}
                            title="Lihat Rincian Laporan"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>

                          {/* Edit */}
                          <Link
                            href={`${basePath}/reports/${r.id}/edit`}
                            title="Edit Laporan"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                          >
                            <Edit2 className="w-4 h-4" />
                          </Link>

                          {/* Hapus (hanya Admin & Superadmin) */}
                          {canDelete && (
                            <button
                              onClick={() => {
                                setReportToDelete(r);
                                setDeleteError(null);
                              }}
                              title="Hapus Laporan"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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

      {/* Modal Konfirmasi Hapus Laporan */}
      {reportToDelete && (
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
                  Konfirmasi penghapusan catatan laporan warga
                </p>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus laporan aduan dari{" "}
              <strong>{reportToDelete.reporter_name || "Warga Anonim"}</strong> di lokasi{" "}
              <strong>&ldquo;{reportToDelete.address}&rdquo;</strong>?
            </p>

            <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-900 text-xs flex items-start gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Catatan: Jika laporan ini sebelumnya sudah ditautkan ke tugas distribusi air, relasi tautan laporan pada distribusi akan otomatis dilepas (*set NULL*).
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
                onClick={() => setReportToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteReport}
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
