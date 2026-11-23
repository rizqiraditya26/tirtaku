"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Waves,
  AlertTriangle,
  Truck,
  ClipboardList,
  ArrowRight,
  RefreshCw,
  Building2,
  Droplets,
  MapPin,
} from "lucide-react";
import { OperationalMapClient } from "@/components/map/OperationalMapClient";
import { DroughtPredictionMapClient } from "@/components/map/DroughtPredictionMapClient";
import type { CityDashboardStats } from "@/types/database";

interface CityDashboardClientProps {
  role: "admin" | "officer" | "superadmin";
  initialStats?: CityDashboardStats | null;
  userName?: string;
  cityName?: string;
}

function formatDate(dateStr?: string | null) {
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

export function CityDashboardClient({
  role,
  initialStats,
  userName,
  cityName: propCityName,
}: CityDashboardClientProps) {
  const [stats, setStats] = useState<CityDashboardStats | null>(initialStats || null);
  const [loading, setLoading] = useState(!initialStats);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeMapTab, setActiveMapTab] = useState<"prediction" | "resources">("prediction");

  const basePath = role === "superadmin" ? "/superadmin" : role === "officer" ? "/officer" : "/admin";

  const fetchStats = useCallback(async () => {
    try {
      setRefreshing(true);
      setError(null);
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat ringkasan dashboard.");
      }
      setStats(data.stats);
    } catch (err: unknown) {
      console.error("Gagal load stats:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      if (initialStats) return;
      try {
        setLoading(true);
        setError(null);
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        const data = await res.json();
        if (ignore) return;
        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat ringkasan dashboard.");
        }
        setStats(data.stats);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load stats:", err);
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
  }, [initialStats]);

  const activeCityName = stats?.cityName || propCityName || "Kota Operasional";

  if (loading) {
    return (
      <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat data dashboard operasional...</p>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div className="p-8 text-center text-rose-600 space-y-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
        <AlertTriangle className="w-8 h-8 mx-auto" />
        <p className="text-sm font-medium">{error}</p>
        <button
          onClick={fetchStats}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  const s = stats!;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 rounded-2xl p-6 sm:p-8 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold text-white backdrop-blur-xs">
            <Building2 className="w-3.5 h-3.5" />
            <span>BPBD {activeCityName}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Dashboard Operasional {activeCityName}
          </h1>
          <p className="text-blue-100 text-xs sm:text-sm leading-relaxed">
            Selamat datang, <strong className="text-white">{userName || "Petugas BPBD"}</strong>.
            Pantau ketersediaan sumber air, verifikasi laporan kekeringan warga, dan kesiapan armada distribusi tangki air bersih.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center shrink-0">
          <button
            type="button"
            onClick={fetchStats}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-semibold transition backdrop-blur-xs disabled:opacity-50"
            title="Muat ulang data terbaru"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Perbarui Data</span>
          </button>
          <a
            href="#peta-operasional"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold transition shadow-xs"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Lihat Peta Operasional</span>
          </a>
        </div>
      </div>

      {/* 4 Kartu KPI Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Sumber Air */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Sumber Air
            </span>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <Waves className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono">
              {s.waterSources.total}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Titik sumber air terdata</p>
          </div>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-1.5 text-xs">
            <span className="text-emerald-700 font-medium">Aman: <strong>{s.waterSources.aman}</strong></span>
            <span className="text-amber-700 font-medium">Waspada: <strong>{s.waterSources.waspada}</strong></span>
            <span className="text-rose-700 font-medium">Kritis: <strong>{s.waterSources.kritis}</strong></span>
            <span className="text-slate-500 font-medium">Menunggu: <strong>{s.waterSources.menunggu_verifikasi}</strong></span>
          </div>
          <div className="bg-slate-50 p-2 rounded-xl text-[11px] text-slate-600 space-y-0.5">
            <span className="font-semibold text-slate-700 block">Kondisi Pengukuran:</span>
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-emerald-600">Normal: {s.waterSources.measurementCondition.normal}</span>
              <span className="text-amber-600">Waspada: {s.waterSources.measurementCondition.waspada}</span>
              <span className="text-rose-600">Kritis: {s.waterSources.measurementCondition.kritis}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Laporan Kekeringan */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Laporan Kekeringan
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono">
              {s.droughtReports.total}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Laporan warga masuk</p>
          </div>
          <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-1.5 text-xs">
            <span className="text-amber-700 font-medium">Menunggu: <strong>{s.droughtReports.menunggu}</strong></span>
            <span className="text-blue-700 font-medium">Verifikasi: <strong>{s.droughtReports.diverifikasi}</strong></span>
            <span className="text-indigo-700 font-medium">Ditangani: <strong>{s.droughtReports.ditangani}</strong></span>
            <span className="text-emerald-700 font-medium">Selesai: <strong>{s.droughtReports.selesai}</strong></span>
          </div>
          <div className="bg-slate-50 p-2 rounded-xl text-[11px] text-slate-600 space-y-0.5">
            <span className="font-semibold text-slate-700 block">Tingkat Darurat:</span>
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-rose-600 font-bold">Darurat: {s.droughtReports.severity.darurat}</span>
              <span className="text-orange-600">Tinggi: {s.droughtReports.severity.tinggi}</span>
              <span className="text-slate-500">Sedang/Rendah: {s.droughtReports.severity.sedang + s.droughtReports.severity.rendah}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Armada Tangki */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Armada Tangki
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono">
              {s.fleets.total}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Unit truk tangki aktif</p>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Tersedia (Siaga):</span>
              <strong className="text-emerald-700 font-mono">{s.fleets.tersedia} unit</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Dalam Rute (Bertugas):</span>
              <strong className="text-blue-700 font-mono">{s.fleets.bertugas} unit</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Pemeliharaan:</span>
              <strong className="text-slate-500 font-mono">{s.fleets.pemeliharaan} unit</strong>
            </div>
          </div>
        </div>

        {/* Card 4: Distribusi Air */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Distribusi Air
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Droplets className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono">
              {s.distributions.total}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Total tugas penugasan</p>
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Volume Rencana:</span>
              <strong className="text-blue-900 font-mono">{s.distributions.totalPlannedVolume.toLocaleString("id-ID")} L</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Realisasi Tersalur:</span>
              <strong className="text-emerald-700 font-mono">{s.distributions.totalActualVolume.toLocaleString("id-ID")} L</strong>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
              <span>Aktif: {s.distributions.dijadwalkan + s.distributions.proses}</span>
              <span>•</span>
              <span>Selesai: {s.distributions.selesai}</span>
              <span>•</span>
              <span className="text-rose-500">Batal: {s.distributions.dibatalkan}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Peta Wilayah Terintegrasi: Prediksi Risiko Kekeringan & Operasional */}
      <div id="peta-operasional" className="scroll-mt-6 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              onClick={() => setActiveMapTab("prediction")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                activeMapTab === "prediction"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Peta Prediksi Kekeringan (Rule-Based)
            </button>
            <button
              onClick={() => setActiveMapTab("resources")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                activeMapTab === "resources"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Peta Operasional Tanggap Darurat
            </button>
          </div>
        </div>

        {activeMapTab === "prediction" ? (
          <DroughtPredictionMapClient role={role} isDashboardMode={true} />
        ) : (
          <OperationalMapClient role={role} isDashboardMode={true} />
        )}
      </div>

      {/* 3 Kolom Panel Perhatian Operasional */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Panel 1: Laporan Kekeringan Butuh Penanganan */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">Laporan Terbaru</h3>
            </div>
            <Link
              href={`${basePath}/reports`}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <span>Semua</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {s.recentReports.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              Belum ada laporan kekeringan tercatat di wilayah ini.
            </div>
          ) : (
            <div className="space-y-3">
              {s.recentReports.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-xs truncate">
                      {r.reporter_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.severity === "darurat"
                          ? "bg-rose-100 text-rose-700"
                          : r.severity === "tinggi"
                          ? "bg-orange-100 text-orange-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {r.severity.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-1">{r.address}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                    <span className="capitalize">Status: {r.status}</span>
                    <span>{formatDate(r.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Panel 2: Sumber Air Perlu Perhatian */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Waves className="w-4 h-4 text-cyan-600" />
              <h3 className="text-sm font-bold text-slate-900">Sumber Air Perhatian</h3>
            </div>
            <Link
              href={`${basePath}/water-sources`}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <span>Semua</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {s.attentionWaterSources.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              Seluruh sumber air dalam kondisi aman dan terverifikasi.
            </div>
          ) : (
            <div className="space-y-3">
              {s.attentionWaterSources.map((ws) => (
                <div
                  key={ws.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-xs truncate">
                      {ws.name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        ws.status === "kritis"
                          ? "bg-rose-100 text-rose-700"
                          : ws.status === "waspada"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {ws.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="capitalize">Tipe: {ws.type.replace("_", " ")}</span>
                    <span className="text-[10px] text-slate-400">
                      Kondisi: {ws.overall_condition}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Panel 3: Tugas Distribusi Sedang Berlangsung */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-900">Distribusi Aktif</h3>
            </div>
            <Link
              href={`${basePath}/distributions`}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              <span>Semua</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {s.activeDistributions.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              Tidak ada tugas distribusi aktif saat ini.
            </div>
          ) : (
            <div className="space-y-3">
              {s.activeDistributions.map((dist) => (
                <div
                  key={dist.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 hover:border-slate-200 transition space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 text-xs truncate">
                      {dist.target_name}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        dist.status === "proses"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {dist.status === "proses" ? "DALAM RUTE" : "DIJADWALKAN"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Sopir: {dist.driver_name || "-"}</span>
                    <span className="font-mono">{dist.fleet_plate_number || "-"}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                    <span>Volume: {dist.volume_liter.toLocaleString("id-ID")} L</span>
                    <span>Jadwal: {dist.scheduled_date}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
