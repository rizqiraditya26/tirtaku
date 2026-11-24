"use client";

import { useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  MessageSquare,
  Truck,
  Waves,
  MapPin,
  RefreshCw,
  Flame,
  Search,
  X,
  ExternalLink,
  Layers,
} from "lucide-react";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
  CityOperationalSummary,
} from "@/types/database";

const LeafletMapInner = dynamic(
  () => import("@/components/map/LeafletMapInner"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[460px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center gap-3 text-slate-400 animate-pulse">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-xs sm:text-sm font-semibold">Memuat peta spasial wilayah nasional...</p>
      </div>
    ),
  }
);

const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [-11.5, 94.5], // Barat Daya
  [6.5, 141.5],  // Timur Laut
];

interface NationalDashboardClientProps {
  stats: NationalDashboardStats;
  cities: City[];
  mapPoints: MapPoint[];
  userName?: string;
  citySummaries?: CityOperationalSummary[];
}

export function NationalDashboardClient({
  stats: initialStats,
  cities: initialCities,
  mapPoints: initialMapPoints,
}: NationalDashboardClientProps) {
  const [stats, setStats] = useState<NationalDashboardStats>(initialStats);
  const [cities, setCities] = useState<City[]>(initialCities);
  const [mapPoints, setMapPoints] = useState<MapPoint[]>(initialMapPoints);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter Wilayah Kota & Tipe Titik
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [selectedPointType, setSelectedPointType] = useState<"all" | "water_source" | "fleet_base" | "drought">("all");
  const [mapSearch, setMapSearch] = useState("");

  // State Peta Spasial
  const [mapCenter, setMapCenter] = useState<[number, number]>([-2.5, 118.0]);
  const [mapZoom, setMapZoom] = useState<number>(5);
  const [mapMinZoom, setMapMinZoom] = useState<number>(4);
  const [mapMaxBounds, setMapMaxBounds] = useState<[[number, number], [number, number]] | undefined>(INDONESIA_BOUNDS);
  const [mapBounds, setMapBounds] = useState<[[number, number], [number, number]] | undefined>(undefined);

  // State Titik Terpilih
  const [selectedPoint, setSelectedPoint] = useState<MapPoint | null>(null);
  const [focusedPointId, setFocusedPointId] = useState<string | null>(null);

  // Daftar kota non-terhapus untuk dropdown filter dan validasi spasial
  const activeCitiesList = useMemo(() => {
    return cities.filter((c) => !c.deleted_at);
  }, [cities]);

  const activeCityIdSet = useMemo(() => {
    return new Set(activeCitiesList.map((c) => c.id));
  }, [activeCitiesList]);

  const activeCityNameSet = useMemo(() => {
    return new Set(activeCitiesList.map((c) => c.name));
  }, [activeCitiesList]);

  // Titik peta yang hanya berasal dari kota non-terhapus dan lokasi kekeringan berpotensi tinggi/kritis
  const validMapPoints = useMemo(() => {
    return mapPoints.filter((p) => {
      if (p.cityId && !activeCityIdSet.has(p.cityId)) return false;
      if (!p.cityId && p.cityName && !activeCityNameSet.has(p.cityName)) return false;

      // Pada dashboard, lokasi kekeringan desa hanya menampilkan potensi tinggi dan kritis
      if (p.type === "drought_prediction") {
        const risk = String(p.status || p.meta?.risk_level || "").toLowerCase();
        const prob7d = Number(p.meta?.probability_7d || 0);
        const isHighOrCritical = risk === "darurat" || risk === "tinggi" || risk === "kritis" || prob7d >= 60;
        if (!isHighOrCritical) return false;
      }

      return true;
    });
  }, [mapPoints, activeCityIdSet, activeCityNameSet]);

  // Dapatkan nama kota terpilih untuk teks header
  const selectedCity = useMemo(() => {
    if (selectedCityId === "all") return null;
    return activeCitiesList.find((c) => c.id === selectedCityId) || null;
  }, [activeCitiesList, selectedCityId]);

  // Handler saat filter kota berganti
  const handleCityChange = useCallback((newCityId: string) => {
    setSelectedCityId(newCityId);
    setSelectedPoint(null);
    setFocusedPointId(null);

    if (newCityId === "all") {
      setMapCenter([-2.5, 118.0]);
      setMapZoom(5);
      setMapMinZoom(4);
      setMapMaxBounds(INDONESIA_BOUNDS);
      setMapBounds(undefined);
    } else {
      const c = activeCitiesList.find((item) => item.id === newCityId);
      if (c && c.latitude && c.longitude) {
        setMapCenter([Number(c.latitude), Number(c.longitude)]);
        setMapZoom(12);
        setMapMinZoom(9);
        setMapMaxBounds(undefined);
        setMapBounds(undefined);
      }
    }
  }, [activeCitiesList]);

  // Muat ulang data terbaru dari backend
  const handleManualRefresh = useCallback(async () => {
    try {
      setRefreshing(true);
      setError(null);
      const res = await fetch("/api/superadmin/dashboard", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengambil data dashboard superadmin.");
      }
      if (data.stats) setStats(data.stats);
      if (data.cities) setCities(data.cities);
      if (data.mapPoints) setMapPoints(data.mapPoints);
    } catch (err: unknown) {
      console.error("Gagal menyegarkan data dashboard nasional:", err);
      setError(err instanceof Error ? err.message : "Gagal menyegarkan data.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  // Filter Titik Peta (berdasarkan kota, tipe, dan pencarian)
  const filteredMapPoints = useMemo(() => {
    return validMapPoints.filter((p) => {
      // 1. Filter Kota
      if (selectedCityId !== "all") {
        if (p.cityId && p.cityId !== selectedCityId) return false;
        if (!p.cityId && selectedCity && p.cityName !== selectedCity.name) return false;
      }

      // 2. Filter Tipe Titik
      if (selectedPointType === "water_source" && p.type !== "water_source") return false;
      if (selectedPointType === "fleet_base" && p.type !== "fleet_base") return false;
      if (
        selectedPointType === "drought" &&
        p.type !== "drought_prediction" &&
        p.type !== "drought_report"
      ) {
        return false;
      }

      // 3. Filter Pencarian Teks
      if (mapSearch.trim()) {
        const query = mapSearch.toLowerCase();
        const matchTitle = p.title?.toLowerCase().includes(query);
        const matchSubtitle = p.subtitle?.toLowerCase().includes(query);
        const matchCity = p.cityName?.toLowerCase().includes(query);
        if (!matchTitle && !matchSubtitle && !matchCity) return false;
      }

      return true;
    });
  }, [validMapPoints, selectedCityId, selectedCity, selectedPointType, mapSearch]);

  // Statistik Jumlah Titik (dalam lingkup filter kota aktif)
  const pointCounts = useMemo(() => {
    const scopePoints = selectedCityId === "all"
      ? validMapPoints
      : validMapPoints.filter((p) => (p.cityId ? p.cityId === selectedCityId : p.cityName === selectedCity?.name));

    let ws = 0;
    let fleet = 0;
    let drought = 0;
    scopePoints.forEach((p) => {
      if (p.type === "water_source") ws++;
      else if (p.type === "fleet_base") fleet++;
      else if (p.type === "drought_prediction" || p.type === "drought_report") drought++;
    });
    return {
      all: scopePoints.length,
      ws,
      fleet,
      drought,
    };
  }, [validMapPoints, selectedCityId, selectedCity]);

  // Hitung Nilai 4 Kartu Metrik Utama
  const displayMetrics = useMemo(() => {
    if (selectedCityId === "all") {
      const criticalVillages = stats.criticalVillagesCount !== undefined
        ? stats.criticalVillagesCount
        : 0;
      const totalReports = stats.droughtReports?.total || 0;
      const newReports = stats.droughtReports?.menunggu || 0;
      const availableFleets = stats.fleets?.tersedia || 0;
      const totalFleets = stats.fleets?.total || 0;
      const totalSources = stats.waterSources?.total || 0;
      const activeSources = Math.max(0, totalSources - (stats.waterSources?.kritis || 0));

      return {
        criticalVillages,
        totalReports,
        newReports,
        availableFleets,
        totalFleets,
        activeSources,
      };
    } else {
      // Metrik spesifik kota terpilih
      const cityScopePoints = validMapPoints.filter((p) =>
        p.cityId ? p.cityId === selectedCityId : p.cityName === selectedCity?.name
      );

      const criticalVillages = cityScopePoints.filter(
        (p) =>
          p.type === "drought_prediction" &&
          p.meta.verification_status === "terverifikasi" &&
          (p.status === "darurat" || p.status === "tinggi" || Number(p.meta.probability_7d || 0) >= 60)
      ).length;

      const reports = cityScopePoints.filter((p) => p.type === "drought_report");
      const totalReports = reports.length;
      const newReports = reports.filter((p) => p.status === "menunggu").length;

      const fleets = cityScopePoints.filter((p) => p.type === "fleet_base");
      const availableFleets = fleets.filter((p) => p.status === "tersedia").length;
      const totalFleets = fleets.length;

      const waterSources = cityScopePoints.filter((p) => p.type === "water_source");
      const activeSources = waterSources.filter((p) => p.status !== "kritis").length;

      return {
        criticalVillages,
        totalReports,
        newReports,
        availableFleets,
        totalFleets,
        activeSources,
      };
    }
  }, [selectedCityId, selectedCity, stats, validMapPoints]);

  // Handler saat titik pada peta diklik
  const handleSelectPoint = useCallback((point: MapPoint) => {
    setSelectedPoint(point);
    setFocusedPointId(point.id);
  }, []);

  return (
    <div className="w-full space-y-4">
      {/* HEADER DASHBOARD */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Dashboard Operasional Nasional
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Indikator utama kesiapsiagaan darurat kekeringan dan pasokan air bersih seluruh Indonesia.
          </p>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition shadow-2xs self-start sm:self-auto cursor-pointer disabled:opacity-50"
          title="Perbarui seluruh data dashboard"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
          <span>Perbarui</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={handleManualRefresh}
            className="text-amber-700 font-semibold underline ml-2 cursor-pointer"
          >
            Coba lagi
          </button>
        </div>
      )}

      {/* 4 KARTU METRIK UTAMA PALING ATAS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
        {/* Kartu 1: Desa Kritis (< 7 Hari) */}
        <div className="bg-white rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 border border-rose-200/90 shadow-2xs hover:shadow-xs transition flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11.5px] font-medium text-slate-500 block leading-tight">
              Desa Kritis (&lt; 7 Hari)
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-xl font-bold text-slate-800 tracking-tight">
                {displayMetrics.criticalVillages}
              </span>
              <span className="text-xs font-semibold text-rose-600">
                Desa
              </span>
            </div>
          </div>
        </div>

        {/* Kartu 2: Laporan Warga */}
        <div className="bg-white rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 border border-amber-200/90 shadow-2xs hover:shadow-xs transition flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11.5px] font-medium text-slate-500 block leading-tight">
              Laporan Warga
            </span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="text-xl font-bold text-slate-800 tracking-tight">
                {displayMetrics.totalReports}
              </span>
              {displayMetrics.newReports > 0 ? (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                  +{displayMetrics.newReports} baru
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600">
                  Terdata
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Kartu 3: Armada Siaga */}
        <div className="bg-white rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 border border-blue-200/90 shadow-2xs hover:shadow-xs transition flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Truck className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11.5px] font-medium text-slate-500 block leading-tight">
              Armada Siaga
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-xl font-bold text-slate-800 tracking-tight">
                {displayMetrics.availableFleets}
              </span>
              <span className="text-sm font-semibold text-slate-400">
                /{displayMetrics.totalFleets}
              </span>
              <span className="text-xs font-semibold text-blue-600 ml-0.5">
                Truk
              </span>
            </div>
          </div>
        </div>

        {/* Kartu 4: Sumber Air Isi Ulang */}
        <div className="bg-white rounded-2xl px-3.5 py-3 sm:px-4 sm:py-3.5 border border-emerald-200/90 shadow-2xs hover:shadow-xs transition flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <svg
              className="w-5 h-5 text-emerald-600"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 10v4" />
              <path d="M3 12h3" />
              <circle cx="11.5" cy="12" r="4.5" />
              <path d="M11.5 10.2c-.6.8-1 1.5-1 2a1.1 1.1 0 0 0 2 0c0-.5-.4-1.2-1-2z" fill="currentColor" stroke="none" />
              <path d="M16 12h1.5l3.5-2.5v5l-3.5-2.5" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <span className="text-[11.5px] font-medium text-slate-500 block leading-tight">
              Sumber Air Isi Ulang
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-xl font-bold text-slate-800 tracking-tight">
                {displayMetrics.activeSources}
              </span>
              <span className="text-xs font-bold text-slate-700 ml-0.5">
                Aktif
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* PETA OPERASIONAL WILAYAH NASIONAL */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {/* Header Peta & Kontrol Filter */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Peta Sebaran Operasional {selectedCity ? selectedCity.name : "Nasional"}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau titik sumber air, pangkalan armada siaga, dan lokasi kekeringan di {selectedCity ? selectedCity.name : "seluruh Indonesia"}.
                </p>
              </div>
            </div>

            {/* Kontrol Filter Kota & Refresh */}
            <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
              <select
                value={selectedCityId}
                onChange={(e) => handleCityChange(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="all">Seluruh Wilayah Nasional ({activeCitiesList.length} Kota)</option>
                {activeCitiesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.province ? `(${c.province})` : ""}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
                title="Muat ulang titik peta"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-blue-600" : ""}`} />
                <span>Perbarui Peta</span>
              </button>
            </div>
          </div>

          {/* Filter Bar & Pencarian */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-1">
            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedPointType("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedPointType === "all"
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200"
                }`}
              >
                Semua Titik ({pointCounts.all})
              </button>

              <button
                type="button"
                onClick={() => setSelectedPointType("water_source")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedPointType === "water_source"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span>Sumber Air ({pointCounts.ws})</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPointType("fleet_base")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedPointType === "fleet_base"
                    ? "bg-indigo-600 text-white shadow-2xs"
                    : "bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200"
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Armada Siaga ({pointCounts.fleet})</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPointType("drought")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedPointType === "drought"
                    ? "bg-rose-600 text-white shadow-2xs"
                    : "bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Lokasi Kekeringan ({pointCounts.drought})</span>
              </button>
            </div>

            {/* Pencarian Cepat Titik */}
            <div className="relative w-full md:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari desa, sumber air, armada, kota..."
                value={mapSearch}
                onChange={(e) => setMapSearch(e.target.value)}
                className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/60"
              />
              {mapSearch && (
                <button
                  type="button"
                  onClick={() => setMapSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Area Kanvas Peta Leaflet */}
        <div className="relative w-full h-[460px] sm:h-[530px] bg-slate-100">
          <LeafletMapInner
            points={filteredMapPoints}
            center={mapCenter}
            zoom={mapZoom}
            minZoom={mapMinZoom}
            maxZoom={18}
            maxBounds={mapMaxBounds}
            bounds={mapBounds}
            focusedPointId={focusedPointId}
            onSelectPoint={handleSelectPoint}
          />

          {/* Empty State Overlay jika filter tidak menghasilkan titik */}
          {filteredMapPoints.length === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-slate-900/20 backdrop-blur-2xs">
              <div className="bg-white/95 rounded-2xl p-5 max-w-sm w-full shadow-xl border border-slate-200 text-center space-y-2">
                <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <MapPin className="w-4 h-4 text-slate-400" />
                </div>
                <h4 className="text-xs font-bold text-slate-900">
                  Tidak Ada Titik yang Sesuai
                </h4>
                <p className="text-[11px] text-slate-500">
                  Tidak ditemukan titik pada kriteria filter aktif di wilayah {selectedCity ? selectedCity.name : "Nasional"}.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCityId("all");
                      setSelectedPointType("all");
                      setMapSearch("");
                    }}
                    className="px-3 py-1 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
                  >
                    Reset Filter
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Legenda Peta Spasial */}
        <div className="p-3 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2.5 text-xs">
          <div className="flex items-center gap-3.5 flex-wrap">
            <span className="font-bold text-slate-700 text-[11px] uppercase tracking-wider flex items-center gap-1 shrink-0">
              <Layers className="w-3.5 h-3.5 text-slate-500" /> Legenda:
            </span>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block shadow-2xs" />
              <span className="text-slate-600 font-medium text-[11px]">Sumber Air (Reservoir)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block shadow-2xs" />
              <span className="text-slate-600 font-medium text-[11px]">Pangkalan Armada Siaga</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block shadow-2xs" />
              <span className="text-slate-600 font-medium text-[11px]">Desa Risiko Darurat/Tinggi</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block shadow-2xs" />
              <span className="text-slate-600 font-medium text-[11px]">Laporan Warga / Waspada</span>
            </div>
          </div>
          <span className="text-[10px] text-slate-400 italic">
            *Klik salah satu titik untuk zoom otomatis dan menampilkan rincian
          </span>
        </div>

        {/* PANEL DESKRIPSI TITIK TERPILIH */}
        {selectedPoint && (
          <div className="p-4 sm:p-5 border-t border-slate-200 bg-gradient-to-r from-blue-50/40 via-white to-slate-50/40 animate-in fade-in duration-150">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    selectedPoint.type === "water_source"
                      ? "bg-emerald-100 text-emerald-700"
                      : selectedPoint.type === "fleet_base"
                      ? "bg-indigo-100 text-indigo-700"
                      : selectedPoint.type === "drought_prediction"
                      ? "bg-rose-100 text-rose-700"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {selectedPoint.type === "water_source" && <Waves className="w-5 h-5" />}
                  {selectedPoint.type === "fleet_base" && <Truck className="w-5 h-5" />}
                  {selectedPoint.type === "drought_prediction" && <Flame className="w-5 h-5" />}
                  {selectedPoint.type === "drought_report" && <AlertTriangle className="w-5 h-5" />}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {selectedPoint.type === "water_source"
                        ? "Sumber Air (Bak Reservoir)"
                        : selectedPoint.type === "fleet_base"
                        ? "Pangkalan Armada Tangki"
                        : selectedPoint.type === "drought_prediction"
                        ? "Prediksi Risiko Kekeringan Desa"
                        : "Laporan Kekeringan Warga"}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        selectedPoint.status === "aman" ||
                        selectedPoint.status === "normal" ||
                        selectedPoint.status === "tersedia" ||
                        selectedPoint.status === "selesai"
                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : selectedPoint.status === "waspada" ||
                            selectedPoint.status === "sedang" ||
                            selectedPoint.status === "bertugas" ||
                            selectedPoint.status === "diverifikasi"
                          ? "bg-amber-100 text-amber-800 border border-amber-200"
                          : "bg-rose-100 text-rose-800 border border-rose-200"
                      }`}
                    >
                      Status: {selectedPoint.status}
                    </span>
                    {selectedPoint.type === "drought_prediction" && (
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                          selectedPoint.meta?.verification_status === "terverifikasi"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : selectedPoint.meta?.verification_status === "ditolak"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {selectedPoint.meta?.verification_status === "terverifikasi"
                          ? "✓ Terverifikasi"
                          : selectedPoint.meta?.verification_status === "ditolak"
                          ? "✕ Ditolak"
                          : "⏳ Menunggu Verifikasi"}
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                    {selectedPoint.title}
                  </h4>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {selectedPoint.subtitle}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    📍 {selectedPoint.cityName} • Koordinat: {selectedPoint.latitude.toFixed(5)}, {selectedPoint.longitude.toFixed(5)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedPoint.detailUrl && (
                  <Link
                    href={selectedPoint.detailUrl}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-2xs"
                  >
                    <span>Buka Halaman</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPoint(null)}
                  className="p-1.5 rounded-xl hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                  title="Tutup deskripsi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Rincian Parameter Sesuai Jenis Objek */}
            <div className="mt-3.5 pt-3 border-t border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {selectedPoint.type === "water_source" && (
                <>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Asal Air Baku</span>
                    <span className="text-xs font-bold text-slate-800 capitalize">
                      {String(selectedPoint.meta.raw_water_source || selectedPoint.meta.type || "air_permukaan").replace("_", " ")}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Kapasitas Bak</span>
                    <span className="text-xs font-bold text-slate-800">
                      {Number(selectedPoint.meta.volume || 0).toLocaleString("id-ID")} Liter
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 col-span-2">
                    <span className="text-[10px] text-slate-400 block font-medium">Alamat Fasilitas</span>
                    <span className="text-xs font-medium text-slate-700 truncate block">
                      {String(selectedPoint.meta.address || "Sesuai koordinat GPS tercatat")}
                    </span>
                  </div>
                </>
              )}

              {selectedPoint.type === "fleet_base" && (
                <>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Nomor Polisi Truk</span>
                    <span className="text-xs font-bold text-indigo-700">
                      {String(selectedPoint.meta.plate_number || "-")}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Kapasitas Tangki</span>
                    <span className="text-xs font-bold text-slate-800">
                      {Number(selectedPoint.meta.capacity_liter || 0).toLocaleString("id-ID")} Liter
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Lembaga Pemilik</span>
                    <span className="text-xs font-bold text-slate-800">
                      {String(selectedPoint.meta.owner_institution || "BPBD")}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Lokasi Pangkalan</span>
                    <span className="text-xs font-medium text-slate-700 truncate block">
                      {String(selectedPoint.meta.base_location || "Posko Siaga Kota")}
                    </span>
                  </div>
                </>
              )}

              {selectedPoint.type === "drought_prediction" && (
                <>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Peluang Horizon 7 Hari</span>
                    <span className="text-xs font-bold text-rose-600">
                      {Number(selectedPoint.meta.probability_7d || 0)}%
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Peluang 14 / 21 Hari</span>
                    <span className="text-xs font-bold text-slate-800">
                      {Number(selectedPoint.meta.probability_14d || 0)}% / {Number(selectedPoint.meta.probability_21d || 0)}%
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Hari Tanpa Hujan (HTH)</span>
                    <span className="text-xs font-bold text-slate-800">
                      {Number(selectedPoint.meta.days_without_rain || 0)} Hari
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Laporan Warga</span>
                    <span className="text-xs font-bold text-amber-600">
                      {Number(selectedPoint.meta.citizen_reports_count || 0)} Laporan
                    </span>
                  </div>
                </>
              )}

              {selectedPoint.type === "drought_report" && (
                <>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Tingkat Keparahan</span>
                    <span className="text-xs font-bold text-rose-600 uppercase">
                      {String(selectedPoint.meta.severity || "sedang")}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-slate-200/70 col-span-3">
                    <span className="text-[10px] text-slate-400 block font-medium">Alamat / Keterangan Kebutuhan</span>
                    <span className="text-xs font-medium text-slate-700 truncate block">
                      {String(selectedPoint.meta.address || selectedPoint.subtitle || "-")}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
