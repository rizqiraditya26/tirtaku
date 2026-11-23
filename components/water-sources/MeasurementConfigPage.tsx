"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sliders,
  Building2,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import type {
  WaterSource,
  WaterSourceMeasurementConfig,
} from "@/types/database";
import { MeasurementConfigPanel } from "./MeasurementConfigPanel";

interface MeasurementConfigPageProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function MeasurementConfigPage({ id, role }: MeasurementConfigPageProps) {
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [waterSource, setWaterSource] = useState<WaterSource | null>(null);
  const [configs, setConfigs] = useState<WaterSourceMeasurementConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [wsRes, cfgRes] = await Promise.all([
        fetch(`/api/water-sources/${id}`, { cache: "no-store" }),
        fetch(`/api/water-sources/${id}/measurement-configs`, { cache: "no-store" }),
      ]);

      const wsData = await wsRes.json();
      const cfgData = await cfgRes.json();

      if (!wsRes.ok) {
        throw new Error(wsData.error || "Gagal memuat detail sumber air.");
      }
      if (!cfgRes.ok) {
        throw new Error(cfgData.error || "Gagal memuat konfigurasi parameter.");
      }

      setWaterSource(wsData.waterSource);
      setConfigs(cfgData.configs || []);
    } catch (err: unknown) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let ignore = false;
    async function initial() {
      try {
        const [wsRes, cfgRes] = await Promise.all([
          fetch(`/api/water-sources/${id}`, { cache: "no-store" }),
          fetch(`/api/water-sources/${id}/measurement-configs`, { cache: "no-store" }),
        ]);

        const wsData = await wsRes.json();
        const cfgData = await cfgRes.json();
        if (ignore) return;

        if (!wsRes.ok) throw new Error(wsData.error || "Gagal memuat detail.");
        if (!cfgRes.ok) throw new Error(cfgData.error || "Gagal memuat konfigurasi.");

        setWaterSource(wsData.waterSource);
        setConfigs(cfgData.configs || []);
      } catch (err: unknown) {
        if (ignore) return;
        setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    initial();
    return () => {
      ignore = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto p-12 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat konfigurasi parameter pengukuran...</p>
      </div>
    );
  }

  if (error || !waterSource) {
    return (
      <div className="max-w-4xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Sumber Air Tidak Ditemukan
        </h2>
        <p className="text-sm text-slate-500">{error || "Data tidak ditemukan."}</p>
        <Link
          href={`${basePath}/water-sources`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb Navigasi */}
      <div className="flex items-center gap-2 text-sm text-slate-500 flex-wrap">
        <Link
          href={`${basePath}/water-sources`}
          className="text-slate-600 hover:text-blue-600 font-medium transition"
        >
          Sumber Air
        </Link>
        <span>&rsaquo;</span>
        <Link
          href={`${basePath}/water-sources/${id}`}
          className="text-slate-600 hover:text-blue-600 font-medium transition"
        >
          {waterSource.name}
        </Link>
        <span>&rsaquo;</span>
        <span className="text-slate-900 font-semibold">Konfigurasi Parameter</span>
      </div>

      {/* Header Info */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Sliders className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Parameter Pengukuran: {waterSource.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-2 mt-0.5">
                <span className="font-medium">Bak Reservoir Air Bersih</span>
                <span>&bull;</span>
                <span className="flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  {waterSource.city_name}
                </span>
              </p>
            </div>
          </div>

          <Link
            href={`${basePath}/water-sources/${id}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Detail</span>
          </Link>
        </div>
      </div>

      {/* Panel Konfigurasi Parameter */}
      <MeasurementConfigPanel
        waterSourceId={id}
        waterSourceName={waterSource.name}
        rawWaterSource={waterSource.raw_water_source || waterSource.type}
        initialConfigs={configs}
        onConfigsUpdated={loadData}
        canManage={true}
      />
    </div>
  );
}
