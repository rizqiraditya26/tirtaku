"use client";

import { useEffect, useState, useCallback } from "react";
import {
  BarChart3,
  Droplets,
  AlertTriangle,
  Truck,
  Waves,
  RefreshCw,
  ClipboardList,
} from "lucide-react";
import type { AnalyticsData, City } from "@/types/database";

interface AnalyticsClientProps {
  role: "superadmin" | "admin" | "officer";
}

function formatDateLabel(dateStr: string) {
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function AnalyticsClient({ role }: AnalyticsClientProps) {
  const isSuperadmin = role === "superadmin";

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    try {
      setRefreshing(true);
      setError(null);

      const params = new URLSearchParams();
      if (isSuperadmin && selectedCityId !== "all") {
        params.set("city_id", selectedCityId);
      }

      const res = await fetch(`/api/analytics?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data analitik.");
      }

      setAnalytics(data.analytics);
      if (data.cities) setCities(data.cities);
    } catch (err: unknown) {
      console.error("Gagal load analytics:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isSuperadmin, selectedCityId]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (isSuperadmin && selectedCityId !== "all") {
          params.set("city_id", selectedCityId);
        }

        const res = await fetch(`/api/analytics?${params.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data analitik.");
        }

        setAnalytics(data.analytics);
        if (data.cities) setCities(data.cities);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load analytics:", err);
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
  }, [isSuperadmin, selectedCityId]);

  if (loading) {
    return (
      <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-semibold">Memuat data analitik operasional...</p>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="p-8 text-center text-rose-600 space-y-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
        <AlertTriangle className="w-8 h-8 mx-auto" />
        <p className="text-sm font-medium">{error}</p>
        <button
          onClick={fetchAnalytics}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  const a = analytics!;

  // Hitung Nilai Rangkuman
  const plannedVol = a.volumeComparison.planned;
  const actualVol = a.volumeComparison.actual;
  const volumeRealizationPct = plannedVol > 0 ? Math.round((actualVol / plannedVol) * 100) : 0;

  const totalReports =
    a.reportsSeverityComposition.darurat +
    a.reportsSeverityComposition.tinggi +
    a.reportsSeverityComposition.sedang +
    a.reportsSeverityComposition.rendah;

  const totalFleets =
    a.fleetsComposition.tersedia +
    a.fleetsComposition.bertugas +
    a.fleetsComposition.pemeliharaan;

  const fleetReadinessPct =
    totalFleets > 0
      ? Math.round(((a.fleetsComposition.tersedia + a.fleetsComposition.bertugas) / totalFleets) * 100)
      : 0;

  // Nilai Maksimum untuk Skala Grafik Bar Laporan
  const maxReportCount = Math.max(...a.reportsTrend.map((r) => r.count), 5);

  // Nilai Maksimum untuk Skala Grafik Bar Distribusi
  const maxDistCount = Math.max(
    ...a.distributionsTrend.map(
      (d) => d.dijadwalkan + d.proses + d.selesai + d.dibatalkan
    ),
    5
  );

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Analitik Operasional {a.cityName}
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Visualisasi tren data aktual, perbandingan volume penyaluran air bersih, dan komposisi kesiapsiagaan seluruh modul.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {/* City Selector (Khusus Superadmin) */}
          {isSuperadmin && cities.length > 0 && (
            <select
              value={selectedCityId}
              onChange={(e) => setSelectedCityId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
            >
              <option value="all">Seluruh Kota Nasional</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.province})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={fetchAnalytics}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            title="Muat ulang data analitik"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span>Perbarui</span>
          </button>
        </div>
      </div>

      {/* 4 Kartu Metrik Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metrik 1: Realisasi Volume */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Efektivitas Realisasi
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Droplets className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-700 font-mono">
              {volumeRealizationPct}%
            </span>
            <span className="text-xs text-slate-400">tersalurkan</span>
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {actualVol.toLocaleString("id-ID")} L dari {plannedVol.toLocaleString("id-ID")} L rencana
          </p>
        </div>

        {/* Metrik 2: Laporan Masuk */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Laporan Masuk
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 font-mono">
              {totalReports}
            </span>
            <span className="text-xs text-slate-400">aduan</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {a.reportsSeverityComposition.darurat} berstatus Darurat Kritis
          </p>
        </div>

        {/* Metrik 3: Kesiapan Armada */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Kesiapan Armada
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-blue-700 font-mono">
              {fleetReadinessPct}%
            </span>
            <span className="text-xs text-slate-400">siap jalan</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {a.fleetsComposition.tersedia} Siaga • {a.fleetsComposition.bertugas} Dalam Rute
          </p>
        </div>

        {/* Metrik 4: Sumber Air Layak */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Kondisi Sumber Air
            </span>
            <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <Waves className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-cyan-800 font-mono">
              {a.waterSourcesComposition.condition.normal}
            </span>
            <span className="text-xs text-slate-400">titik normal</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {a.waterSourcesComposition.condition.waspada} Waspada • {a.waterSourcesComposition.condition.kritis} Kritis
          </p>
        </div>
      </div>

      {/* Baris Grafik Tren Aktual */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Grafik 1: Tren Laporan Kekeringan */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Tren Laporan Kekeringan Masuk
              </h3>
              <p className="text-xs text-slate-400">
                Berdasarkan tanggal pembuatan laporan warga (created_at)
              </p>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs font-bold">
              {a.reportsTrend.length} Tanggal Tercatat
            </div>
          </div>

          {a.reportsTrend.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              Belum ada riwayat laporan kekeringan tercatat.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Visual Bar Chart */}
              <div className="flex items-end gap-2 h-44 pt-6 px-2 overflow-x-auto">
                {a.reportsTrend.map((item, idx) => {
                  const heightPct = Math.round((item.count / maxReportCount) * 100);
                  return (
                    <div
                      key={idx}
                      className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group"
                    >
                      <span className="text-[10px] font-bold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity">
                        {item.count}
                      </span>
                      <div
                        style={{ height: `${Math.max(heightPct, 8)}%` }}
                        className="w-full bg-amber-500 hover:bg-amber-600 rounded-t-lg transition-all shadow-xs"
                        title={`${item.date}: ${item.count} Laporan`}
                      />
                      <span className="text-[10px] text-slate-400 truncate w-full text-center">
                        {formatDateLabel(item.date)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Grafik 2: Tren Distribusi Air Bersih */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Tren Penjadwalan Distribusi Air
              </h3>
              <p className="text-xs text-slate-400">
                Berdasarkan tanggal jadwal penugasan armada (scheduled_date)
              </p>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
              {a.distributionsTrend.length} Tanggal Jadwal
            </div>
          </div>

          {a.distributionsTrend.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              Belum ada data jadwal distribusi air tercatat.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Visual Grouped Bar Chart */}
              <div className="flex items-end gap-2 h-44 pt-6 px-2 overflow-x-auto">
                {a.distributionsTrend.map((item, idx) => {
                  const total = item.dijadwalkan + item.proses + item.selesai + item.dibatalkan;
                  const heightPct = Math.round((total / maxDistCount) * 100);
                  return (
                    <div
                      key={idx}
                      className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group"
                    >
                      <span className="text-[10px] font-bold text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity">
                        {total}
                      </span>
                      <div
                        style={{ height: `${Math.max(heightPct, 8)}%` }}
                        className="w-full flex flex-col-reverse rounded-t-lg overflow-hidden shadow-xs"
                        title={`${item.date}: ${item.selesai} Selesai, ${item.proses} Proses, ${item.dijadwalkan} Dijadwalkan, ${item.dibatalkan} Batal`}
                      >
                        <div
                          style={{ height: `${(item.selesai / total) * 100}%` }}
                          className="w-full bg-emerald-500"
                        />
                        <div
                          style={{ height: `${(item.proses / total) * 100}%` }}
                          className="w-full bg-amber-500"
                        />
                        <div
                          style={{ height: `${(item.dijadwalkan / total) * 100}%` }}
                          className="w-full bg-blue-500"
                        />
                        <div
                          style={{ height: `${(item.dibatalkan / total) * 100}%` }}
                          className="w-full bg-rose-400"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 truncate w-full text-center">
                        {formatDateLabel(item.date)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Legend Bar Distribusi */}
              <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500 pt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                  <span>Selesai</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
                  <span>Proses</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                  <span>Dijadwalkan</span>
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
                  <span>Dibatalkan</span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Perbandingan Volume: Rencana vs Realisasi Tersalurkan */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Perbandingan Akumulasi Volume Air Bersih
            </h3>
            <p className="text-xs text-slate-400">
              Perbandingan total volume yang direncanakan terhadap volume yang berhasil tersalurkan
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-semibold text-slate-500 block">Efektivitas Penyaluran</span>
            <span className="text-base font-extrabold text-blue-700 font-mono">
              {volumeRealizationPct}% Terealisasi
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {/* Progress Bar Ganda */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-blue-900">
                Volume Rencana (Aktif &amp; Selesai):
              </span>
              <strong className="font-mono text-blue-900 text-sm">
                {plannedVol.toLocaleString("id-ID")} Liter
              </strong>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full w-full" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-800">
                Volume Realisasi Aktual (Tersalurkan):
              </span>
              <strong className="font-mono text-emerald-800 text-sm">
                {actualVol.toLocaleString("id-ID")} Liter
              </strong>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                style={{ width: `${Math.min(volumeRealizationPct, 100)}%` }}
                className="h-full bg-emerald-600 rounded-full transition-all duration-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4 Komposisi Status Modul */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Komposisi Sumber Air */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-cyan-700 border-b border-slate-100 pb-2">
            <Waves className="w-4 h-4" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Status Sumber Air</h4>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Aman / Normal:</span>
              <strong className="text-emerald-700 font-mono">{a.waterSourcesComposition.status.aman}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Waspada:</span>
              <strong className="text-amber-700 font-mono">{a.waterSourcesComposition.status.waspada}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Kritis:</span>
              <strong className="text-rose-700 font-mono">{a.waterSourcesComposition.status.kritis}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Menunggu Verifikasi:</span>
              <strong className="text-slate-500 font-mono">{a.waterSourcesComposition.status.menunggu_verifikasi}</strong>
            </div>
          </div>
        </div>

        {/* Komposisi Kesiapan Armada */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-blue-700 border-b border-slate-100 pb-2">
            <Truck className="w-4 h-4" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Status Armada Tangki</h4>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Siaga (Tersedia):</span>
              <strong className="text-emerald-700 font-mono">{a.fleetsComposition.tersedia}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Dalam Rute (Bertugas):</span>
              <strong className="text-blue-700 font-mono">{a.fleetsComposition.bertugas}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Pemeliharaan:</span>
              <strong className="text-slate-500 font-mono">{a.fleetsComposition.pemeliharaan}</strong>
            </div>
          </div>
        </div>

        {/* Komposisi Severity Laporan */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-amber-700 border-b border-slate-100 pb-2">
            <AlertTriangle className="w-4 h-4" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Severity Laporan</h4>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-rose-600 font-medium">Darurat:</span>
              <strong className="text-rose-700 font-mono">{a.reportsSeverityComposition.darurat}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-orange-600 font-medium">Tinggi:</span>
              <strong className="text-orange-700 font-mono">{a.reportsSeverityComposition.tinggi}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Sedang:</span>
              <strong className="text-slate-700 font-mono">{a.reportsSeverityComposition.sedang}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Rendah:</span>
              <strong className="text-slate-700 font-mono">{a.reportsSeverityComposition.rendah}</strong>
            </div>
          </div>
        </div>

        {/* Komposisi Status Distribusi */}
        <div className="bg-white p-4.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-blue-700 border-b border-slate-100 pb-2">
            <ClipboardList className="w-4 h-4" />
            <h4 className="text-xs font-bold uppercase tracking-wider">Status Distribusi</h4>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Dijadwalkan:</span>
              <strong className="text-blue-700 font-mono">{a.distributionsStatusComposition.dijadwalkan}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Dalam Proses:</span>
              <strong className="text-amber-700 font-mono">{a.distributionsStatusComposition.proses}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Selesai:</span>
              <strong className="text-emerald-700 font-mono">{a.distributionsStatusComposition.selesai}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Dibatalkan:</span>
              <strong className="text-rose-600 font-mono">{a.distributionsStatusComposition.dibatalkan}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
