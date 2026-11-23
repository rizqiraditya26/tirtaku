"use client";

import { useEffect, useRef } from "react";
import L from "@/lib/leaflet-safe";
import "leaflet/dist/leaflet.css";

interface WaterSourceMiniMapProps {
  latitude: number;
  longitude: number;
  name: string;
  cityName?: string;
  statusLabel?: string;
}

export function WaterSourceMiniMap({
  latitude,
  longitude,
  name,
  cityName,
  statusLabel,
}: WaterSourceMiniMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      isNaN(latitude) ||
      isNaN(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return;
    }

    // Inisialisasi peta Leaflet terfokus ke titik koordinat
    const map = L.map(mapContainerRef.current, {
      center: [latitude, longitude],
      zoom: 14,
      scrollWheelZoom: false,
    });

    // Lapisan OpenStreetMap standar
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    // Custom marker icon bergaya tetesan air (Droplet/Waves)
    const customIcon = L.divIcon({
      className: "custom-water-source-marker",
      html: `
        <div style="
          width: 36px;
          height: 36px;
          background: #0284c7;
          border: 3px solid #ffffff;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          box-shadow: 0 4px 10px rgba(0,0,0,0.3);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="
            width: 12px;
            height: 12px;
            background: #ffffff;
            border-radius: 50%;
            transform: rotate(45deg);
          "></div>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 36],
      popupAnchor: [0, -36],
    });

    const marker = L.marker([latitude, longitude], { icon: customIcon }).addTo(map);

    const popupContent = `
      <div style="padding: 4px; font-family: inherit; font-size: 13px;">
        <p style="margin: 0; font-weight: 700; color: #0f172a;">${name}</p>
        ${cityName ? `<p style="margin: 2px 0 0; color: #64748b; font-size: 11px;">${cityName}</p>` : ""}
        ${statusLabel ? `<span style="display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 600; background: #e0f2fe; color: #0369a1;">${statusLabel}</span>` : ""}
        <p style="margin: 6px 0 0; font-size: 10px; color: #94a3b8; font-family: monospace;">
          ${latitude.toFixed(6)}, ${longitude.toFixed(6)}
        </p>
      </div>
    `;

    marker.bindPopup(popupContent, { autoPan: false }).openPopup();
    mapInstanceRef.current = map;

    return () => {
      if (map) {
        try {
          map.stop();
          map.closePopup();
          map.remove();
        } catch {
          // ignore
        }
      }
      mapInstanceRef.current = null;
    };
  }, [latitude, longitude, name, cityName, statusLabel]);

  return (
    <div className="w-full h-64 sm:h-80 rounded-xl overflow-hidden border border-slate-200 relative shadow-2xs">
      <div ref={mapContainerRef} className="w-full h-full z-0" />
      <div className="absolute bottom-2 right-2 z-10 bg-white/90 backdrop-blur-xs px-2.5 py-1 rounded-md text-[10px] font-mono text-slate-600 border border-slate-200 shadow-xs">
        {latitude.toFixed(5)}, {longitude.toFixed(5)}
      </div>
    </div>
  );
}
