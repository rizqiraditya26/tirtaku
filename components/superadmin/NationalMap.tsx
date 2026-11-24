"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import L from "@/lib/leaflet-safe";
import "leaflet/dist/leaflet.css";
import {
  Droplets,
  AlertTriangle,
  Truck,
  Layers,
  MapPin,
  RefreshCw,
} from "lucide-react";
import type { MapPoint, MapPointType, City } from "@/types/database";

// Batas teritorial kedaulatan Indonesia (South-West to North-East)
const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [-11.8, 94.5], // Barat Daya: Samudra Hindia / Rote Ndao
  [6.5, 141.5],  // Timur Laut: Laut Sulawesi / Sabang / Merauke
];

interface NationalMapProps {
  points: MapPoint[];
  cities: City[];
  selectedCityId?: string;
  onSelectCity?: (cityId: string) => void;
}

export function NationalMap({
  points,
  cities,
  selectedCityId: controlledCityId,
  onSelectCity,
}: NationalMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [selectedType, setSelectedType] = useState<"all" | MapPointType>("all");
  const [internalCityId, setInternalCityId] = useState<string>("all");

  const effectiveCityId =
    controlledCityId !== undefined ? controlledCityId : internalCityId;

  // Filter titik berdasarkan filter type dan city
  const filteredPoints = useMemo(() => {
    return points.filter((p) => {
      const matchType = selectedType === "all" || p.type === selectedType;
      const matchCity =
        effectiveCityId === "all" ||
        cities.find((c) => c.id === effectiveCityId)?.name.toLowerCase() ===
          p.cityName.toLowerCase();
      return matchType && matchCity;
    });
  }, [points, selectedType, effectiveCityId, cities]);

  // Inisialisasi peta Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Koordinat pusat Indonesia: [-2.5489, 118.0149], zoom 5 (terkunci di wilayah Indonesia)
    const map = L.map(mapContainerRef.current, {
      center: [-3.0, 118.0],
      zoom: 5,
      minZoom: 4,
      maxZoom: 18,
      maxBounds: INDONESIA_BOUNDS,
      maxBoundsViscosity: 1.0,
      zoomControl: false,
    });

    // Tile layer OpenStreetMap
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> kontributor | TIRTAKu',
      maxZoom: 19,
    }).addTo(map);

    // Zoom control di kanan bawah
    L.control.zoom({ position: "bottomright" }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;

    // Perbaiki ukuran jika kontainer berubah
    const timer = setTimeout(() => {
      if (mapInstanceRef.current && (mapInstanceRef.current as unknown as { _leaflet_id?: number })._leaflet_id) {
        mapInstanceRef.current.invalidateSize();
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.stop();
          mapInstanceRef.current.closePopup();
          mapInstanceRef.current.remove();
        } catch {
          // ignore
        }
        mapInstanceRef.current = null;
      }
      markersLayerRef.current = null;
    };
  }, []);

  // Update markers saat data atau filter berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    filteredPoints.forEach((point) => {
      if (
        typeof point.latitude !== "number" ||
        typeof point.longitude !== "number" ||
        isNaN(point.latitude) ||
        isNaN(point.longitude)
      ) {
        return;
      }

      // Icon builder berbasis HTML DivIcon kustom
      let bgClass = "bg-blue-600";
      let borderClass = "border-blue-200";
      let iconSvg = "";

      if (point.type === "water_source") {
        if (point.status === "aman") bgClass = "bg-emerald-600";
        else if (point.status === "waspada") bgClass = "bg-amber-600";
        else if (point.status === "kritis") bgClass = "bg-rose-600";
        borderClass = "border-white ring-2 ring-blue-500/30";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/></svg>`;
      } else if (point.type === "drought_report") {
        if (point.status === "selesai") bgClass = "bg-emerald-600";
        else if (point.status === "ditangani") bgClass = "bg-blue-600";
        else if (point.status === "diverifikasi") bgClass = "bg-orange-600";
        else bgClass = "bg-rose-600";
        borderClass = "border-white ring-2 ring-red-500/30";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
      } else if (point.type === "fleet_base") {
        if (point.status === "tersedia") bgClass = "bg-indigo-600";
        else if (point.status === "bertugas") bgClass = "bg-blue-600";
        else bgClass = "bg-slate-600";
        borderClass = "border-white ring-2 ring-indigo-500/30";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18.5" r="2.5"/><circle cx="7" cy="18.5" r="2.5"/></svg>`;
      } else if (point.type === "distribution") {
        if (point.status === "selesai") bgClass = "bg-emerald-600";
        else if (point.status === "proses") bgClass = "bg-purple-600";
        else bgClass = "bg-sky-600";
        borderClass = "border-white ring-2 ring-purple-500/30";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18.5" r="2.5"/><circle cx="7" cy="18.5" r="2.5"/></svg>`;
      } else if (point.type === "drought_prediction") {
        if (point.status === "darurat") bgClass = "bg-rose-600";
        else if (point.status === "tinggi") bgClass = "bg-amber-600";
        else if (point.status === "sedang") bgClass = "bg-sky-600";
        else bgClass = "bg-emerald-600";
        borderClass = "border-white ring-2 ring-rose-500/40";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m12 6 1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/></svg>`;
      } else {
        // city
        bgClass = "bg-slate-900";
        borderClass = "border-amber-400 ring-2 ring-amber-500/40";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>`;
      }

      const customIcon = L.divIcon({
        className: "custom-map-marker",
        html: `
          <div class="relative group cursor-pointer">
            <div class="w-8 h-8 rounded-full ${bgClass} text-white flex items-center justify-center shadow-lg border-2 ${borderClass} transition-transform hover:scale-110">
              ${iconSvg}
            </div>
            <div class="w-2 h-2 rounded-full ${bgClass} mx-auto -mt-1 opacity-80"></div>
          </div>
        `,
        iconSize: [32, 36],
        iconAnchor: [16, 36],
        popupAnchor: [0, -32],
      });

      const marker = L.marker([point.latitude, point.longitude], {
        icon: customIcon,
      });

      // Konten Popup
      const statusBadge = `<span style="display:inline-block; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 700; text-transform: uppercase; background: #e0f2fe; color: #0369a1;">${point.status}</span>`;
      const typeLabel =
        point.type === "water_source"
          ? "Sumber Air"
          : point.type === "drought_report"
          ? "Laporan Kekeringan"
          : point.type === "fleet_base"
          ? "Pangkalan Armada"
          : point.type === "distribution"
          ? "Distribusi Air"
          : point.type === "drought_prediction"
          ? "Prediksi Kekeringan"
          : "Wilayah Kota";

      const popupHtml = `
        <div style="font-family: inherit; font-size: 12px; line-height: 1.4; min-width: 200px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
            <span style="font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase;">${typeLabel}</span>
            ${statusBadge}
          </div>
          <h4 style="margin: 0 0 4px; font-size: 14px; font-weight: 700; color: #0f172a;">${point.title}</h4>
          <p style="margin: 0 0 6px; color: #475569; font-size: 11px;">${point.subtitle}</p>
          <div style="padding-top: 6px; border-top: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #334155;">
            <span>📍 <strong>${point.cityName}</strong></span>
            <span style="color: #0284c7; font-weight: 600;">TIRTAKu</span>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);

      markersLayer.addLayer(marker);
    });
  }, [filteredPoints]);

  // Efek zoom dan penyesuaian batasan jika effectiveCityId berubah
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (effectiveCityId === "all") {
      map.setMaxBounds(INDONESIA_BOUNDS);
      map.setMinZoom(4);
      map.flyTo([-3.0, 118.0], 5, { duration: 1.2 });
    } else {
      const city = cities.find((c) => c.id === effectiveCityId);
      if (city) {
        const cityLat = city.latitude ? Number(city.latitude) : -6.9932;
        const cityLng = city.longitude ? Number(city.longitude) : 110.4203;

        // Ambil titik-titik di kota tersebut untuk menentukan bounds yang akurat
        const cityPoints = points.filter(
          (p) => p.cityName.toLowerCase() === city.name.toLowerCase()
        );
        const lats = [cityLat, ...cityPoints.map((p) => p.latitude)];
        const lngs = [cityLng, ...cityPoints.map((p) => p.longitude)];

        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);

        const deltaLat = Math.max((maxLat - minLat) * 0.35, 0.15);
        const deltaLng = Math.max((maxLng - minLng) * 0.35, 0.18);

        const cityBounds: [[number, number], [number, number]] = [
          [minLat - deltaLat, minLng - deltaLng],
          [maxLat + deltaLat, maxLng + deltaLng],
        ];

        map.setMaxBounds(cityBounds);
        map.setMinZoom(10);
        map.fitBounds(cityBounds, { padding: [20, 20], maxZoom: 13 });
      }
    }
  }, [effectiveCityId, cities, points]);

  // Fungsi Zoom ke Kota
  function handleSelectCity(cityId: string) {
    if (onSelectCity) {
      onSelectCity(cityId);
    } else {
      setInternalCityId(cityId);
    }
  }

  // Reset View ke Indonesia
  function handleResetView() {
    if (onSelectCity) {
      onSelectCity("all");
    } else {
      setInternalCityId("all");
    }
    setSelectedType("all");
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setMaxBounds(INDONESIA_BOUNDS);
      mapInstanceRef.current.setMinZoom(4);
      mapInstanceRef.current.flyTo([-3.0, 118.0], 5, { duration: 1.2 });
    }
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200/90 shadow-sm bg-white">
      {/* Bar Kontrol & Filter di Bagian Atas Peta */}
      <div className="p-4 bg-white/95 backdrop-blur-md border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        {/* Filter Jenis Data */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedType("all")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
              selectedType === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Semua Data ({points.length})</span>
          </button>

          <button
            onClick={() => setSelectedType("water_source")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
              selectedType === "water_source"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-blue-50 text-blue-700 hover:bg-blue-100"
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span>
              Sumber Air (
              {points.filter((p) => p.type === "water_source").length})
            </span>
          </button>

          <button
            onClick={() => setSelectedType("drought_report")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
              selectedType === "drought_report"
                ? "bg-red-600 text-white shadow-xs"
                : "bg-red-50 text-red-700 hover:bg-red-100"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>
              Kekeringan (
              {points.filter((p) => p.type === "drought_report").length})
            </span>
          </button>

          <button
            onClick={() => setSelectedType("fleet_base")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
              selectedType === "fleet_base"
                ? "bg-indigo-600 text-white shadow-xs"
                : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>
              Pangkalan Armada (
              {points.filter((p) => p.type === "fleet_base").length})
            </span>
          </button>
        </div>

        {/* Pemilihan Wilayah / Kota */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-xs text-slate-500 font-medium">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span>Wilayah:</span>
          </div>

          <select
            value={effectiveCityId}
            onChange={(e) => handleSelectCity(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
          >
            <option value="all">🇮🇩 Seluruh Indonesia (Nasional)</option>
            {cities
              .filter((city) => !city.deleted_at)
              .map((city) => (
                <option key={city.id} value={city.id}>
                  📍 {city.name} {city.province ? `(${city.province})` : ""}
                </option>
              ))}
          </select>

          <button
            onClick={handleResetView}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors"
            title="Reset tampilan peta ke seluruh Indonesia"
            aria-label="Reset tampilan peta"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Kontainer Kanvas Leaflet */}
      <div
        ref={mapContainerRef}
        className="w-full h-[520px] sm:h-[600px] z-10 bg-slate-100"
      />

      {/* Legenda Peta di Sudut Kiri Bawah */}
      <div className="absolute bottom-4 left-4 z-20 bg-white/95 backdrop-blur-md p-3 rounded-xl border border-slate-200/90 shadow-md text-xs space-y-2 max-w-xs">
        <p className="font-bold text-slate-900 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-amber-500" />
          <span>Legenda Pemantauan</span>
        </p>
        <div className="space-y-1.5 text-[11px] text-slate-600">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-blue-600 shrink-0 inline-block"></span>
            <span>Sumber Air (Aman / Waspada / Kritis)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-red-600 shrink-0 inline-block"></span>
            <span>Laporan Kekeringan Masyarakat</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-purple-600 shrink-0 inline-block"></span>
            <span>Titik Distribusi Tangki Air Bersih</span>
          </div>
        </div>
      </div>
    </div>
  );
}
