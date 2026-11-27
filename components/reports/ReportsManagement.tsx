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
  CheckCircle2,
  XCircle,
  X,
  Droplets,
  MessageSquare,
  Building2,
  User,
  MapPin,
  RotateCcw,
} from "lucide-react";
import type {
  DroughtReport,
  DroughtReportStatus,
  WaterDischargeCondition,
  City,
} from "@/types/database";
import {
  WATER_DISCHARGE_CONDITIONS,
  DROUGHT_REPORT_STATUSES,
} from "@/types/database";

interface ReportsManagementProps {
  role: "superadmin" | "admin" | "officer";
  currentCityName?: string;
}

interface SummaryData {
  total: number;
  menunggu_verifikasi: number;
  terverifikasi: number;
  ditolak: number;
  debit_kecil: number;
  debit_sedang: number;
  debit_besar: number;
}

export function ReportsManagement({
  role,
  currentCityName,
}: ReportsManagementProps) {
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [reports, setReports] = useState<DroughtReport[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    total: 0,
    menunggu_verifikasi: 0,
    terverifikasi: 0,
    ditolak: 0,
    debit_kecil: 0,
    debit_sedang: 0,
    debit_besar: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter states
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dischargeFilter, setDischargeFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Feedback toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal Detail State (pengganti halaman view)
  const [detailReport, setDetailReport] = useState<DroughtReport | null>(null);
  const [isUpdatingStatus, startStatusTransition] = useTransition();

  // Format tanggal & waktu dibuat (sama dengan manajemen pengguna kolom login terakhir)
  function formatDateTime(isoString?: string | null) {
    if (!isoString) return "-";
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return "-";

      const timeStr = new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Jakarta",
      })
        .format(d)
        .replace(".", ":");

      const toYMD = (date: Date) =>
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(date);

      const now = new Date();
      const targetYMD = toYMD(d);
      const todayYMD = toYMD(now);
      const yesterdayYMD = toYMD(new Date(now.getTime() - 86400000));

      if (targetYMD === todayYMD) {
        return `Hari ini, ${timeStr} WIB`;
      }

      if (targetYMD === yesterdayYMD) {
        return `Kemarin, ${timeStr} WIB`;
      }

      const dateStr = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(d);

      return `${dateStr}, ${timeStr} WIB`;
    } catch {
      return isoString;
    }
  }

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dischargeFilter !== "all") params.set("discharge", dischargeFilter);
      if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

      const res = await fetch(`/api/reports?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar laporan.");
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
  }, [debouncedSearch, statusFilter, dischargeFilter, cityFilter, isSuperadmin]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (dischargeFilter !== "all") params.set("discharge", dischargeFilter);
        if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);

        const res = await fetch(`/api/reports?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat daftar laporan.");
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
  }, [debouncedSearch, statusFilter, dischargeFilter, cityFilter, isSuperadmin]);

  // Aksi Ubah Status (Verifikasi / Tolak)
  async function handleUpdateStatus(reportId: string, newStatus: DroughtReportStatus) {
    startStatusTransition(async () => {
      try {
        const res = await fetch(`/api/reports/${reportId}/status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal mengubah status verifikasi laporan.");
        }

        const label =
          newStatus === "terverifikasi"
            ? "Laporan berhasil diverifikasi."
            : newStatus === "ditolak"
            ? "Laporan berhasil ditolak."
            : "Status laporan dikembalikan ke Menunggu Verifikasi.";

        setToastMessage(label);

        // Jika modal sedang terbuka, perbarui state laporan yang sedang dilihat
        if (detailReport && detailReport.id === reportId) {
          setDetailReport({
            ...detailReport,
            status: newStatus,
          });
        }

        await fetchReports();
      } catch (err: unknown) {
        setToastMessage(err instanceof Error ? err.message : "Gagal memproses aksi.");
      }
    });
  }

  const getDischargeBadge = (cond: WaterDischargeCondition) => {
    const c = WATER_DISCHARGE_CONDITIONS.find((item) => item.value === cond);
    if (!c) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
          <Droplets className="w-3 h-3" />
          {cond}
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${c.badgeClass}`}
      >
        <Droplets className="w-3.5 h-3.5" />
        {c.label}
      </span>
    );
  };

  const getStatusBadge = (st: DroughtReportStatus) => {
    const s = DROUGHT_REPORT_STATUSES.find((item) => item.value === st);
    if (!s) return null;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${s.badgeClass}`}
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
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Laporan Aduan Kekeringan
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200/80">
                  Mode Pengujian
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Daftar aduan debit air dari warga yang siap diperiksa dan diverifikasi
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
            <span>Tambah Laporan Baru</span>
          </Link>
        </div>
      </div>

      {/* Kartu Ringkasan Metrik Interaktif (Filter Cepat) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`text-left p-4 rounded-2xl border transition shadow-2xs space-y-1 cursor-pointer ${
            statusFilter === "all"
              ? "bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/20"
              : "bg-white text-slate-900 border-slate-200 hover:border-slate-300"
          }`}
        >
          <span className={`text-[11px] font-semibold uppercase tracking-wider block ${statusFilter === "all" ? "text-slate-300" : "text-slate-500"}`}>
            Total Laporan
          </span>
          <p className="text-2xl font-bold font-mono">
            {summary.total}
          </p>
          <span className={`text-[10px] ${statusFilter === "all" ? "text-slate-300" : "text-slate-400"}`}>
            Seluruh aduan masuk
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "menunggu_verifikasi" ? "all" : "menunggu_verifikasi"
            )
          }
          className={`text-left p-4 rounded-2xl border transition shadow-2xs space-y-1 cursor-pointer ${
            statusFilter === "menunggu_verifikasi"
              ? "bg-amber-600 text-white border-amber-600 ring-2 ring-amber-500/20"
              : "bg-white border-amber-200 bg-amber-50/20 hover:border-amber-300"
          }`}
        >
          <span className={`text-[11px] font-semibold uppercase tracking-wider block ${statusFilter === "menunggu_verifikasi" ? "text-amber-100" : "text-amber-700"}`}>
            Menunggu Verifikasi
          </span>
          <p className={`text-2xl font-bold font-mono ${statusFilter === "menunggu_verifikasi" ? "text-white" : "text-amber-700"}`}>
            {summary.menunggu_verifikasi}
          </p>
          <span className={`text-[10px] ${statusFilter === "menunggu_verifikasi" ? "text-amber-100" : "text-amber-600/80"}`}>
            Perlu peninjauan
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "terverifikasi" ? "all" : "terverifikasi"
            )
          }
          className={`text-left p-4 rounded-2xl border transition shadow-2xs space-y-1 cursor-pointer ${
            statusFilter === "terverifikasi"
              ? "bg-emerald-600 text-white border-emerald-600 ring-2 ring-emerald-500/20"
              : "bg-white border-emerald-200 bg-emerald-50/20 hover:border-emerald-300"
          }`}
        >
          <span className={`text-[11px] font-semibold uppercase tracking-wider block ${statusFilter === "terverifikasi" ? "text-emerald-100" : "text-emerald-700"}`}>
            Terverifikasi
          </span>
          <p className={`text-2xl font-bold font-mono ${statusFilter === "terverifikasi" ? "text-white" : "text-emerald-700"}`}>
            {summary.terverifikasi}
          </p>
          <span className={`text-[10px] ${statusFilter === "terverifikasi" ? "text-emerald-100" : "text-emerald-600/80"}`}>
            Valid & disetujui
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter(
              statusFilter === "ditolak" ? "all" : "ditolak"
            )
          }
          className={`text-left p-4 rounded-2xl border transition shadow-2xs space-y-1 cursor-pointer ${
            statusFilter === "ditolak"
              ? "bg-rose-600 text-white border-rose-600 ring-2 ring-rose-500/20"
              : "bg-white border-rose-200 bg-rose-50/20 hover:border-rose-300"
          }`}
        >
          <span className={`text-[11px] font-semibold uppercase tracking-wider block ${statusFilter === "ditolak" ? "text-rose-100" : "text-rose-700"}`}>
            Ditolak
          </span>
          <p className={`text-2xl font-bold font-mono ${statusFilter === "ditolak" ? "text-white" : "text-rose-700"}`}>
            {summary.ditolak}
          </p>
          <span className={`text-[10px] ${statusFilter === "ditolak" ? "text-rose-100" : "text-rose-600/80"}`}>
            Aduan tidak valid
          </span>
        </button>
      </div>

      {/* Filter & Pencarian */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Input Pencarian */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari pelapor / no telp / alamat..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Filter Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Semua Status</option>
              {DROUGHT_REPORT_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>

          {/* Filter Kondisi Debit */}
          <div>
            <select
              value={dischargeFilter}
              onChange={(e) => setDischargeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Semua Kondisi Debit</option>
              {WATER_DISCHARGE_CONDITIONS.map((cond) => (
                <option key={cond.value} value={cond.value}>
                  Debit {cond.label}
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
                {cities.filter((c) => !c.deleted_at).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.province})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {(search || statusFilter !== "all" || dischargeFilter !== "all" || cityFilter !== "all") && (
          <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
            <span>Filter diterapkan pada daftar laporan.</span>
            <button
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setDischargeFilter("all");
                setCityFilter("all");
              }}
              className="text-blue-600 hover:text-blue-800 font-semibold"
            >
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* Tabel Daftar Laporan */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
            <p className="text-xs sm:text-sm font-medium">Memuat data laporan aduan...</p>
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
              {search || statusFilter !== "all" || dischargeFilter !== "all" || cityFilter !== "all"
                ? "Tidak ada laporan yang sesuai dengan filter yang dipilih."
                : "Belum ada laporan aduan kekeringan yang dicatat. Tekan Tambah Laporan Baru di atas untuk mencatat aduan warga."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-500 font-semibold text-xs uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="py-3.5 px-4">Kontak Pelapor</th>
                  <th className="py-3.5 px-4">Alamat / Lokasi Aduan</th>
                  <th className="py-3.5 px-4">Kondisi Debit</th>
                  <th className="py-3.5 px-4">Status Verifikasi</th>
                  <th className="py-3.5 px-4">Waktu Dibuat</th>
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
                      {/* Kolom 1: Kontak Pelapor */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="space-y-1">
                          <button
                            type="button"
                            onClick={() => setDetailReport(r)}
                            className="font-bold text-slate-900 hover:text-blue-600 transition text-sm text-left block"
                          >
                            {r.reporter_name}
                          </button>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                            <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{r.reporter_phone}</span>
                          </div>
                        </div>
                      </td>

                      {/* Kolom 2: Alamat / Lokasi Aduan */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="max-w-xs sm:max-w-md space-y-1">
                          <p className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                            {r.address}
                          </p>
                          {isSuperadmin && r.city_name && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                              <Building2 className="w-3 h-3" />
                              {r.city_name}
                            </span>
                          )}
                          {r.description && (
                            <p className="text-xs text-slate-500 italic line-clamp-1 pt-0.5">
                              &ldquo;{r.description}&rdquo;
                            </p>
                          )}
                        </div>
                      </td>

                      {/* Kolom 3: Kondisi Debit */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="pt-0.5">
                          {getDischargeBadge(r.water_discharge_condition)}
                        </div>
                      </td>

                      {/* Kolom 4: Status Verifikasi */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="pt-0.5">
                          {getStatusBadge(r.status)}
                        </div>
                      </td>

                      {/* Kolom 5: Waktu Dibuat */}
                      <td className="py-3.5 px-4 align-top text-xs text-slate-600 whitespace-nowrap">
                        <span className="font-medium text-slate-700">
                          {formatDateTime(r.created_at)}
                        </span>
                      </td>

                      {/* Kolom 6: Aksi */}
                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="flex items-center justify-end">
                          {/* Tombol Detail (Satu-satunya aksi pada tabel) */}
                          <button
                            type="button"
                            onClick={() => setDetailReport(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-700 text-xs font-semibold transition shadow-2xs"
                            title="Buka Detail Lengkap Laporan"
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
          </div>
        )}
      </div>

      {/* Modal Detail & Verifikasi Laporan (Pengganti Halaman View) */}
      {detailReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    Rincian Laporan Aduan
                  </h3>
                  <p className="text-xs text-slate-500">
                    ID: <span className="font-mono">{detailReport.id}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailReport(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-4">
              {/* Status & Waktu */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-500">Status Verifikasi:</span>
                  <div className="mt-1">{getStatusBadge(detailReport.status)}</div>
                </div>
                <div className="sm:text-right">
                  <span className="text-slate-500">Waktu Dibuat:</span>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {formatDateTime(detailReport.created_at)}
                  </p>
                </div>
              </div>

              {/* Data Pelapor & Debit Air */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Kontak Pelapor */}
                <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <User className="w-4 h-4 text-blue-600" />
                    <span>Kontak Pelapor</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400">Nama Pelapor:</span>
                    <p className="font-bold text-slate-900 text-sm">
                      {detailReport.reporter_name}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400">Nomor Telepon:</span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      <a
                        href={`tel:${detailReport.reporter_phone}`}
                        className="font-mono text-sm font-semibold text-blue-600 hover:underline"
                      >
                        {detailReport.reporter_phone}
                      </a>
                    </div>
                  </div>
                </div>

                {/* Kondisi Debit Air */}
                <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <Droplets className="w-4 h-4 text-blue-600" />
                    <span>Kondisi Debit Air</span>
                  </div>
                  <div>
                    <span className="text-xs text-slate-400">Tingkat Debit:</span>
                    <div className="mt-1">
                      {getDischargeBadge(detailReport.water_discharge_condition)}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {WATER_DISCHARGE_CONDITIONS.find(
                      (c) => c.value === detailReport.water_discharge_condition
                    )?.description || "Informasi debit air dilaporkan warga."}
                  </p>
                </div>
              </div>

              {/* Alamat Lengkap Lokasi Aduan */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                    <MapPin className="w-4 h-4 text-blue-600" />
                    <span>Alamat / Lokasi Aduan</span>
                  </div>
                  {isSuperadmin && detailReport.city_name && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                      <Building2 className="w-3 h-3" />
                      {detailReport.city_name}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-800 leading-relaxed font-medium">
                  {detailReport.address}
                </p>
              </div>

              {/* Deskripsi Laporan */}
              <div className="p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                  <span>Deskripsi Laporan (Keluhan Tambahan)</span>
                </div>
                {detailReport.description ? (
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {detailReport.description}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Tidak ada deskripsi keluhan tambahan yang disertakan pada laporan ini.
                  </p>
                )}
              </div>
            </div>

            {/* Modal Actions (Aksi Verifikasi Langsung) */}
            <div className="border-t border-slate-100 pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {detailReport.status !== "terverifikasi" && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(detailReport.id, "terverifikasi")}
                    disabled={isUpdatingStatus}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50"
                  >
                    {isUpdatingStatus ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Verifikasi Laporan</span>
                  </button>
                )}

                {detailReport.status !== "ditolak" && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(detailReport.id, "ditolak")}
                    disabled={isUpdatingStatus}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50"
                  >
                    {isUpdatingStatus ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>Tolak Laporan</span>
                  </button>
                )}

                {detailReport.status !== "menunggu_verifikasi" && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(detailReport.id, "menunggu_verifikasi")}
                    disabled={isUpdatingStatus}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Kembalikan ke Menunggu</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDetailReport(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
