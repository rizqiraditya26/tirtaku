"use client";

import { useEffect, useRef } from "react";
import L from "@/lib/leaflet-safe";
import "leaflet/dist/leaflet.css";

interface ReportMiniMapProps {
  latitude: number;
  longitude: number;
  reporterName?: string | null;
  address?: string | null;
  severityLabel?: string;
}

export function ReportMiniMap({
  latitude,
  longitude,
  reporterName,
  address,
  severityLabel,
}: ReportMiniMapProps) {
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

    const map = L.map(mapContainerRef.current, {
      center: [latitude, longitude],
      zoom: 14,
      scrollWheelZoom: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const customIcon = L.divIcon({
      className: "custom-report-marker",
      html: `
        <div style="
          width: 34px;
          height: 34px;
          background: #ea580c;
          border: 3px solid #ffffff;
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          box-shadow: 0 4px 10px rgba(0,0,0,0.3);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <div style="
            width: 10px;
            height: 10px;
            background: #ffffff;
            border-radius: 50%;
            transform: rotate(45deg);
          "></div>
        </div>
      `,
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      popupAnchor: [0, -34],
    });

    const marker = L.marker([latitude, longitude], { icon: customIcon }).addTo(map);

    const popupContent = `
      <div style="padding: 4px; font-family: inherit; font-size: 13px;">
        <p style="margin: 0; font-weight: 700; color: #0f172a;">${reporterName || "Titik Aduan Kekeringan"}</p>
        ${address ? `<p style="margin: 2px 0 0; color: #64748b; font-size: 11px;">${address}</p>` : ""}
        ${severityLabel ? `<span style="display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 9999px; font-size: 10px; font-weight: 600; background: #ffedd5; color: #c2410c;">Tingkat: ${severityLabel}</span>` : ""}
        <p style="margin: 6px 0 0; font-size: 10px; color: #94a3b8; font-family: monospace;">
          ${latitude.toFixed(5)}, ${longitude.toFixed(5)}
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
  }, [latitude, longitude, reporterName, address, severityLabel]);

  return (
    <div
      ref={mapContainerRef}
      className="w-full h-64 rounded-xl overflow-hidden border border-slate-200 z-10 shadow-inner"
    />
  );
}
