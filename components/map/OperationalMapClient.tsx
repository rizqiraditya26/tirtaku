"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  Waves,
  AlertTriangle,
  Truck,
  Building2,
  Search,
  RefreshCw,
  List,
  X,
} from "lucide-react";
import type { MapPoint, MapPointType, City } from "@/types/database";

const LeafletMapInner = dynamic(
  () => import("./LeafletMapInner"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[500px] bg-slate-100 rounded-2xl flex flex-col items-center justify-center gap-3 text-slate-400">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
        <p className="text-xs sm:text-sm font-semibold">Memuat peta operasional Leaflet...</p>
      </div>
    ),
  }
);

interface OperationalMapClientProps {
  role: "superadmin" | "admin" | "officer";
  isDashboardMode?: boolean;
}

export function OperationalMapClient({ role, isDashboardMode = false }: OperationalMapClientProps) {
  const isSuperadmin = role === "superadmin";

  const [points, setPoints] = useState<MapPoint[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [cityName, setCityName] = useState("Kota Operasional");
  const [center, setCenter] = useState<[number, number]>([-2.5, 118.0]);
  const [zoom, setZoom] = useState(5);
  const [minZoom, setMinZoom] = useState(isSuperadmin ? 4 : 11);
  const [maxBounds, setMaxBounds] = useState<[[number, number], [number, number]] | undefined>();
  const [bounds, setBounds] = useState<[[number, number], [number, number]] | undefined>();
  const [isCityRestricted, setIsCityRestricted] = useState(!isSuperadmin);
  const [totalWithoutCoords, setTotalWithoutCoords] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [selectedType, setSelectedType] = useState<"all" | MapPointType>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [showListPanel, setShowListPanel] = useState(false);
  const [focusedPointId, setFocusedPointId] = useState<string | null>(null);

  const fetchMapData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (isSuperadmin && selectedCityId !== "all") {
        params.set("city_id", selectedCityId);
      }

      const res = await fetch(`/api/map?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data koordinat peta.");
      }

      setPoints(data.points || []);
      setCenter(data.center || [-2.5, 118.0]);
      setZoom(data.zoom || 5);
      setMinZoom(data.minZoom || (isSuperadmin ? 4 : 11));
      setMaxBounds(data.maxBounds);
      setBounds(data.bounds);
      setIsCityRestricted(data.isCityRestricted ?? !isSuperadmin);
      setCityName(data.cityName || "Kota Operasional");
      setTotalWithoutCoords(data.totalWithoutCoordinates || 0);
      if (data.cities) setCities(data.cities);
    } catch (err: unknown) {
      console.error("Gagal load map data:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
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

        const res = await fetch(`/api/map?${params.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data koordinat peta.");
        }

        setPoints(data.points || []);
        setCenter(data.center || [-2.5, 118.0]);
        setZoom(data.zoom || 5);
        setMinZoom(data.minZoom || (isSuperadmin ? 4 : 11));
        setMaxBounds(data.maxBounds);
        setBounds(data.bounds);
        setIsCityRestricted(data.isCityRestricted ?? !isSuperadmin);
        setCityName(data.cityName || "Kota Operasional");
        setTotalWithoutCoords(data.totalWithoutCoordinates || 0);
        if (data.cities) setCities(data.cities);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load map data:", err);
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

  // Titik yang difilter di memory
  const filteredPoints = useMemo(() => {
    return points.filter((p) => {
      // 1. Filter tipe
      if (selectedType !== "all" && p.type !== selectedType) return false;

      // 2. Filter status
      if (selectedStatus !== "all" && p.status !== selectedStatus) return false;

      // 3. Filter teks pencarian
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchTitle = p.title.toLowerCase().includes(query);
        const matchSubtitle = p.subtitle.toLowerCase().includes(query);
        const matchCity = p.cityName.toLowerCase().includes(query);
        if (!matchTitle && !matchSubtitle && !matchCity) return false;
      }

      return true;
    });
  }, [points, selectedType, selectedStatus, search]);

  // Statistik per layer (cukup: sumber air, lokasi kekeringan, dan pangkalan armada)
  const statsCounts = useMemo(() => {
    let wsCount = 0;
    let drCount = 0;
    let fleetCount = 0;
    let cityCount = 0;

    points.forEach((p) => {
      if (p.type === "water_source") wsCount++;
      else if (p.type === "drought_report") drCount++;
      else if (p.type === "fleet_base") fleetCount++;
      else if (p.type === "city") cityCount++;
    });

    return { wsCount, drCount, fleetCount, cityCount, total: points.length };
  }, [points]);

  return (
    <div className="space-y-4">
      {/* Alert Error */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => setError(null)}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-500"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header Card */}
      <div className={`bg-white rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${isDashboardMode ? "p-4 sm:p-5" : "p-5"}`}>
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className={`${isDashboardMode ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"} font-bold text-slate-900`}>
                {isSuperadmin && selectedCityId === "all"
                  ? "Peta Sebaran Operasional Nasional"
                  : `Peta Operasional ${cityName}`}
              </h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs">
                {isCityRestricted ? `🔒 Terkunci ${cityName}` : "🇮🇩 Teritorial Indonesia"}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isCityRestricted
              ? `Pemantauan spasial terintegrasi untuk Sumber Air, Lokasi Kekeringan, dan Pangkalan Armada di ${cityName}.`
              : "Pemantauan spasial terintegrasi untuk Sumber Air, Lokasi Kekeringan, dan Pangkalan Armada di Indonesia."}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={fetchMapData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            title="Muat ulang data titik"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Perbarui</span>
          </button>

          <button
            type="button"
            onClick={() => setShowListPanel((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
              showListPanel
                ? "bg-blue-600 text-white shadow-xs"
                : "border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Daftar Titik ({filteredPoints.length})</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          {/* Layer Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => { setSelectedType("all"); setSelectedStatus("all"); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedType === "all"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200"
              }`}
            >
              Semua Objek ({statsCounts.total})
            </button>

            <button
              type="button"
              onClick={() => { setSelectedType("water_source"); setSelectedStatus("all"); }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedType === "water_source"
                  ? "bg-cyan-600 text-white shadow-xs"
                  : "bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200"
              }`}
            >
              <Waves className="w-3 h-3" />
              <span>Sumber Air ({statsCounts.wsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => { setSelectedType("drought_report"); setSelectedStatus("all"); }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedType === "drought_report"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              <span>Lokasi Kekeringan ({statsCounts.drCount})</span>
            </button>

            <button
              type="button"
              onClick={() => { setSelectedType("fleet_base"); setSelectedStatus("all"); }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                selectedType === "fleet_base"
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200"
              }`}
            >
              <Truck className="w-3 h-3" />
              <span>Pangkalan Armada ({statsCounts.fleetCount})</span>
            </button>

            {isSuperadmin && statsCounts.cityCount > 0 && (
              <button
                type="button"
                onClick={() => { setSelectedType("city"); setSelectedStatus("all"); }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  selectedType === "city"
                    ? "bg-slate-800 text-white shadow-xs"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300"
                }`}
              >
                <Building2 className="w-3 h-3" />
                <span>Kota ({statsCounts.cityCount})</span>
              </button>
            )}
          </div>

          {/* Kota Selector (Khusus Superadmin) */}
          {isSuperadmin && cities.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Kota:</span>
              <select
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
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

        {/* Input Pencarian & Filter Status */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <div className="relative w-full sm:flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama lokasi, judul titik, alamat, atau nama pangkalan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50/50"
            />
          </div>

          {/* Filter Status Sesuai Layer */}
          <div className="w-full sm:w-auto">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Semua Status</option>
              {selectedType === "water_source" ? (
                <>
                  <option value="aman">Aman / Normal</option>
                  <option value="waspada">Waspada</option>
                  <option value="kritis">Kritis</option>
                  <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                </>
              ) : selectedType === "drought_report" ? (
                <>
                  <option value="menunggu">Menunggu</option>
                  <option value="diverifikasi">Diverifikasi</option>
                  <option value="ditangani">Ditangani</option>
                  <option value="selesai">Selesai</option>
                </>
              ) : selectedType === "fleet_base" ? (
                <>
                  <option value="tersedia">Siaga / Tersedia</option>
                  <option value="bertugas">Dalam Rute / Bertugas</option>
                  <option value="pemeliharaan">Pemeliharaan</option>
                </>
              ) : null}
            </select>
          </div>
        </div>
      </div>

      {/* Area Peta Leaflet & Drawer Daftar Titik */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-white">
        <div className="h-[550px] sm:h-[650px] w-full relative">
          <LeafletMapInner
            points={filteredPoints}
            center={center}
            zoom={zoom}
            minZoom={minZoom}
            maxZoom={18}
            maxBounds={maxBounds}
            bounds={bounds}
            focusedPointId={focusedPointId}
            onSelectPoint={(p) => setFocusedPointId(p.id)}
          />

          {/* Empty State Overlay jika tidak ada titik yang lolos filter */}
          {filteredPoints.length === 0 && !loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-slate-900/20 backdrop-blur-2xs">
              <div className="bg-white/95 rounded-2xl p-6 max-w-md w-full shadow-xl border border-slate-200 text-center space-y-2 animate-in fade-in">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <MapPin className="w-5 h-5 text-slate-400" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tidak Ada Titik Koordinat yang Sesuai
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Tidak ditemukan objek dengan koordinat valid untuk kriteria filter yang dipilih.
                  Sistem tidak menampilkan titik koordinat placeholder fiktif (0,0).
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedType("all");
                      setSelectedStatus("all");
                      setSearch("");
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition"
                  >
                    Reset Filter
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Daftar Titik Samping (Tergantung showListPanel) */}
        {showListPanel && (
          <div className="absolute right-0 top-0 bottom-0 w-80 max-w-[85%] bg-white/95 backdrop-blur-md border-l border-slate-200 shadow-2xl z-30 flex flex-col animate-in slide-in-from-right duration-150">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <List className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Daftar Titik ({filteredPoints.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowListPanel(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredPoints.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setFocusedPointId(p.id)}
                  className={`p-3 rounded-xl border text-xs cursor-pointer transition ${
                    focusedPointId === p.id
                      ? "border-blue-500 bg-blue-50/70 shadow-xs"
                      : "border-slate-100 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="font-bold text-slate-900 truncate">{p.title}</span>
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                      {p.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-1">{p.subtitle}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-slate-50 mt-1.5">
                    <span>📍 {p.cityName}</span>
                    <span className="text-blue-600 font-semibold flex items-center gap-0.5">
                      Fokuskan &rarr;
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Info Catatan Koordinat */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            {isCityRestricted
              ? `Area dan pergeseran peta dibatasi secara otomatis pada batas geografis ${cityName}.`
              : "Area dan pergeseran peta dibatasi secara otomatis hanya pada batas teritorial Negara Kesatuan Republik Indonesia."}{" "}
            Hanya menampilkan objek yang memiliki koordinat latitude dan longitude valid (tidak menampilkan posisi armada tanpa GPS live).
          </span>
        </div>
        {totalWithoutCoords > 0 && (
          <span className="text-[11px] text-slate-400 italic">
            ({totalWithoutCoords} objek tanpa koordinat dilewati)
          </span>
        )}
      </div>
    </div>
  );
}
