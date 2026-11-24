"use client";

import { useEffect, useRef } from "react";
import L from "@/lib/leaflet-safe";
import "leaflet/dist/leaflet.css";
import type { MapPoint } from "@/types/database";

const DEFAULT_INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [-11.8, 94.5],
  [6.5, 141.5],
];

interface LeafletMapInnerProps {
  points: MapPoint[];
  center: [number, number];
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  maxBounds?: [[number, number], [number, number]];
  bounds?: [[number, number], [number, number]];
  focusedPointId?: string | null;
  onSelectPoint?: (point: MapPoint) => void;
  onEditPoint?: (point: MapPoint) => void;
}

export default function LeafletMapInner({
  points,
  center,
  zoom,
  minZoom,
  maxZoom,
  maxBounds,
  bounds,
  focusedPointId,
  onSelectPoint,
  onEditPoint,
}: LeafletMapInnerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());

  const centerLat = center[0];
  const centerLng = center[1];

  // Simpan callbacks di ref agar marker tidak dihancurkan setiap kali parent me-render ulang
  const onSelectPointRef = useRef(onSelectPoint);
  const onEditPointRef = useRef(onEditPoint);
  useEffect(() => {
    onSelectPointRef.current = onSelectPoint;
    onEditPointRef.current = onEditPoint;
  });

  // Inisialisasi Peta Leaflet
  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) return;

    const effectiveMinZoom = minZoom ?? 4;
    const effectiveMaxZoom = maxZoom ?? 18;
    const effectiveMaxBounds = maxBounds || DEFAULT_INDONESIA_BOUNDS;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom,
      minZoom: effectiveMinZoom,
      maxZoom: effectiveMaxZoom,
      maxBounds: effectiveMaxBounds,
      maxBoundsViscosity: 1.0,
      zoomControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> kontributor | TIRTAKu',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    const timer = setTimeout(() => {
      if (mapRef.current && (mapRef.current as unknown as { _leaflet_id?: number })._leaflet_id) {
        mapRef.current.invalidateSize();
      }
    }, 200);

    const markerMap = markerMapRef.current;

    return () => {
      clearTimeout(timer);
      if (mapRef.current) {
        try {
          mapRef.current.stop();
          mapRef.current.closePopup();
          mapRef.current.remove();
        } catch {
          // ignore
        }
        mapRef.current = null;
      }
      layerRef.current = null;
      markerMap.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update bounds, center, atau zoom saat parameter pembatas berubah
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    try {
      if (maxBounds) {
        map.setMaxBounds(maxBounds);
        map.panInsideBounds(maxBounds, { animate: false });
      }
      if (minZoom !== undefined) {
        map.setMinZoom(minZoom);
      }
      if (maxZoom !== undefined) {
        map.setMaxZoom(maxZoom);
      }
      if (bounds) {
        map.fitBounds(bounds, { padding: [25, 25], maxZoom: 14 });
      } else {
        const curCenter = map.getCenter();
        const dist = Math.hypot(curCenter.lat - centerLat, curCenter.lng - centerLng);
        // Hanya geser jika ada perubahan pusat signifikan (> 0.005) agar tidak mengganggu popup dari klik marker
        if (dist > 0.005) {
          map.panTo([centerLat, centerLng], { animate: true });
        }
      }
    } catch (err) {
      console.warn("Leaflet setView/bounds suppressed:", err);
    }
  }, [centerLat, centerLng, zoom, maxBounds, minZoom, maxZoom, bounds]);

  // Render Markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerMapRef.current.clear();

    points.forEach((point) => {
      if (
        typeof point.latitude !== "number" ||
        typeof point.longitude !== "number" ||
        isNaN(point.latitude) ||
        isNaN(point.longitude)
      ) {
        return;
      }

      let bgClass = "bg-blue-600";
      let borderClass = "border-white ring-2 ring-blue-500/30";
      let iconSvg = "";

      if (point.type === "water_source") {
        if (point.status === "aman" || point.status === "normal") bgClass = "bg-emerald-600";
        else if (point.status === "waspada") bgClass = "bg-amber-600";
        else if (point.status === "kritis") bgClass = "bg-rose-600";
        else bgClass = "bg-sky-600";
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
        else if (point.status === "proses") bgClass = "bg-amber-600";
        else if (point.status === "dibatalkan") bgClass = "bg-rose-600";
        else bgClass = "bg-blue-600";
        borderClass = "border-white ring-2 ring-purple-500/30";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18.5" r="2.5"/><circle cx="7" cy="18.5" r="2.5"/></svg>`;
      } else if (point.type === "drought_prediction") {
        if (point.status === "darurat") bgClass = "bg-rose-600";
        else if (point.status === "tinggi") bgClass = "bg-amber-600";
        else if (point.status === "sedang") bgClass = "bg-sky-600";
        else bgClass = "bg-emerald-600";
        borderClass = "border-white ring-2 ring-rose-500/40";
        iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`;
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

      const typeLabel =
        point.type === "water_source"
          ? "Sumber Air"
          : point.type === "drought_report"
          ? "Laporan Kekeringan"
          : point.type === "fleet_base"
          ? "Pangkalan Armada"
          : point.type === "distribution"
          ? "Sasaran Distribusi"
          : point.type === "drought_prediction"
          ? "Prediksi Kekeringan"
          : "Wilayah Kota";

      let actionBtn = "";
      let verificationBadgeHtml = "";
      if (point.type === "drought_prediction") {
        const vStatus = point.meta?.verification_status || "menunggu_verifikasi";
        if (vStatus === "terverifikasi") {
          verificationBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:3px; padding: 1.5px 6.5px; border-radius: 9999px; font-size: 9.5px; font-weight: 700; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0;">✓ Terverifikasi</span>`;
        } else if (vStatus === "ditolak") {
          verificationBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:3px; padding: 1.5px 6.5px; border-radius: 9999px; font-size: 9.5px; font-weight: 700; background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca;">✕ Ditolak</span>`;
        } else {
          verificationBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:3px; padding: 1.5px 6.5px; border-radius: 9999px; font-size: 9.5px; font-weight: 700; background: #fffbeb; color: #b45309; border: 1px solid #fde68a;">⏳ Menunggu Verifikasi</span>`;
        }

        actionBtn = `<div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
             <span style="font-size: 10px; color: #64748b; font-weight: 600;">Parameter Wilayah</span>
             <button id="btn-edit-${point.id}" type="button" style="display: inline-flex; align-items: center; gap: 4px; padding: 5px 12px; background: #0284c7; color: white; border-radius: 8px; font-size: 11px; font-weight: 700; border: none; cursor: pointer;">✏️ Edit Parameter</button>
           </div>`;
      } else if (point.detailUrl) {
        actionBtn = `<div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; text-align: right;">
             <a href="${point.detailUrl}" style="display: inline-block; padding: 4px 10px; background: #0284c7; color: white; border-radius: 8px; font-size: 11px; font-weight: 700; text-decoration: none;">Lihat Detail &rarr;</a>
           </div>`;
      }

      const popupHtml = `
        <div style="font-family: inherit; font-size: 12px; line-height: 1.4; min-width: 210px; padding: 2px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase;">${typeLabel}</span>
            <span style="display:inline-block; padding: 2px 7px; border-radius: 9999px; font-size: 10px; font-weight: 700; text-transform: uppercase; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1;">${point.status}</span>
          </div>
          ${verificationBadgeHtml ? `<div style="margin-bottom: 5px;">${verificationBadgeHtml}</div>` : ""}
          <h4 style="margin: 0 0 3px; font-size: 14px; font-weight: 800; color: #0f172a;">${point.title}</h4>
          <p style="margin: 0 0 6px; color: #475569; font-size: 11px;">${point.subtitle}</p>
          <div style="font-size: 11px; color: #64748b; display: flex; align-items: center; gap: 4px;">
            <span>📍 ${point.cityName}</span>
          </div>
          ${actionBtn}
        </div>
      `;

      marker.bindPopup(popupHtml, { autoPan: true });

      marker.on("click", (e) => {
        L.DomEvent.stopPropagation(e);
        if (mapRef.current) {
          const currentZ = mapRef.current.getZoom();
          const targetZoom = Math.max(currentZ, 14);
          mapRef.current.flyTo([point.latitude, point.longitude], targetZoom, {
            animate: true,
            duration: 0.6,
          });
        }
        marker.openPopup();
        if (onSelectPointRef.current) {
          onSelectPointRef.current(point);
        }
      });

      marker.on("popupopen", () => {
        const btn = document.getElementById(`btn-edit-${point.id}`);
        if (btn) {
          btn.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (onEditPointRef.current) {
              onEditPointRef.current(point);
            }
          };
        }
      });

      layer.addLayer(marker);
      markerMapRef.current.set(point.id, marker);
    });
  }, [points]);

  // Efek zoom / open popup jika focusedPointId dipicu dari luar
  useEffect(() => {
    if (!focusedPointId || !mapRef.current) return;
    const marker = markerMapRef.current.get(focusedPointId);
    if (marker) {
      const latLng = marker.getLatLng();
      const currentZ = mapRef.current.getZoom();
      const targetZoom = Math.max(currentZ, 14);
      mapRef.current.flyTo(latLng, targetZoom, { animate: true, duration: 0.6 });
      if (!marker.isPopupOpen()) {
        marker.openPopup();
      }
    }
  }, [focusedPointId]);

  return <div ref={containerRef} className="w-full h-full z-10" />;
}
