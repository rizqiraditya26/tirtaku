"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  AlertTriangle,
  RefreshCw,
  ClipboardPen,
  Clock,
  CheckCircle2,
} from "lucide-react";
import type {
  WaterSource,
  WaterSourceMeasurementConfig,
} from "@/types/database";
import {
  RAW_WATER_SOURCES,
  WATER_SOURCE_STATUSES,
} from "@/types/database";
import { ManualReadingForm } from "./ManualReadingForm";

interface NewMeasurementRecordPageProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function NewMeasurementRecordPage({
  id,
  role,
}: NewMeasurementRecordPageProps) {
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [waterSource, setWaterSource] = useState<WaterSource | null>(null);
  const [configs, setConfigs] = useState<WaterSourceMeasurementConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [wsRes, cfgRes] = await Promise.all([
        fetch(`/api/water-sources/${id}`, { cache: "no-store" }),
        fetch(`/api/water-sources/${id}/measurement-configs`, { cache: "no-store" }),
      ]);

      const wsData = await wsRes.json();
      const cfgData = await cfgRes.json();

      if (!wsRes.ok) {
        throw new Error(wsData.error || "Gagal memuat detail sumber air.");
      }

      setWaterSource(wsData.waterSource);
      if (cfgRes.ok && cfgData.configs) {
        setConfigs(cfgData.configs);
      }
    } catch (err: unknown) {
      console.error("Gagal refresh data pengukuran:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    }
  }, [id]);

  useEffect(() => {
    let ignore = false;

    async function initialFetch() {
      try {
        const [wsRes, cfgRes] = await Promise.all([
          fetch(`/api/water-sources/${id}`, { cache: "no-store" }),
          fetch(`/api/water-sources/${id}/measurement-configs`, { cache: "no-store" }),
        ]);

        const wsData = await wsRes.json();
        const cfgData = await cfgRes.json();
        if (ignore) return;

        if (!wsRes.ok) {
          throw new Error(wsData.error || "Gagal memuat detail sumber air.");
        }

        setWaterSource(wsData.waterSource);
        if (cfgRes.ok && cfgData.configs) {
          setConfigs(cfgData.configs);
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal memuat data pengukuran:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initialFetch();
    return () => {
      ignore = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto p-12 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat form pencatatan pengukuran...</p>
      </div>
    );
  }

  if (error || !waterSource) {
    return (
      <div className="max-w-3xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Sumber Air Tidak Ditemukan
        </h2>
        <p className="text-sm text-slate-500">{error || "Data sumber air tidak ditemukan."}</p>
        <Link
          href={`${basePath}/water-sources`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Sumber Air</span>
        </Link>
      </div>
    );
  }

  const rawSourceLabel =
    RAW_WATER_SOURCES.find((s) => s.value === (waterSource.raw_water_source || waterSource.type))?.label ||
    "Air Permukaan";

  const statusObj = WATER_SOURCE_STATUSES.find(
    (s) => s.value === waterSource.status
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Breadcrumb & Navigasi Kembali */}
      <div className="flex items-center justify-between text-sm text-slate-500">
        <Link
          href={`${basePath}/water-sources/${id}`}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Detail Sumber Air</span>
        </Link>
        <Link
          href={`${basePath}/water-sources`}
          className="text-xs text-slate-400 hover:text-slate-600"
        >
          Daftar Sumber Air
        </Link>
      </div>

      {/* Ringkasan Sumber Air yang Diukur */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <ClipboardPen className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                Pencatatan Pengukuran Manual
              </h1>
              <p className="text-xs text-slate-500">
                Pencatatan hasil uji lapangan kondisi fisik fasilitas bak reservoir air bersih
              </p>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Nama Fasilitas</span>
            <span className="font-bold text-slate-900 text-sm">{waterSource.name}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Asal Air Baku</span>
            <span className="font-semibold text-slate-700">{rawSourceLabel}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Wilayah Kota</span>
            <span className="font-semibold text-slate-700 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              {waterSource.city_name}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Kondisi Terkini</span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                statusObj?.badgeClass || "bg-slate-100 text-slate-600"
              }`}
            >
              {statusObj?.label || waterSource.status}
            </span>
          </div>
        </div>
      </div>

      {/* Alert Aturan Bisnis */}
      <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200/80 text-blue-900 text-xs sm:text-sm flex items-start gap-3 shadow-2xs">
        <Clock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Ketentuan Pengukuran Lapangan:</p>
          <p className="text-xs text-blue-800 leading-relaxed">
            Data pembacaan yang tersimpan bersifat <strong>permanen (immutable)</strong>.
            Kondisi ketersediaan fisik akan dihitung secara otomatis oleh sistem berdasarkan
            ambang batas parameter aktif. Setelah pengukuran berhasil dicatat oleh petugas, status sumber air
            akan langsung berstatus <strong>Terverifikasi</strong>.
          </p>
        </div>
      </div>

      {/* Form Pencatatan Pengukuran */}
      <ManualReadingForm
        waterSourceId={id}
        waterSourceName={waterSource.name}
        rawWaterSource={waterSource.raw_water_source || waterSource.type}
        waterSourceType={waterSource.raw_water_source || waterSource.type}
        capacityLiter={waterSource.capacity_liter}
        configs={configs}
        onSuccess={async () => {
          setSaveSuccess(true);
          await loadData();
        }}
        canRecord={true}
      />

      {/* Feedback sukses dan navigasi balik */}
      {saveSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Pengukuran berhasil disimpan dan status ketersediaan diperbarui.</span>
          </div>
          <Link
            href={`${basePath}/water-sources/${id}`}
            className="font-bold text-emerald-700 hover:underline ml-2"
          >
            Lihat Detail Sumber Air &rarr;
          </Link>
        </div>
      )}
    </div>
  );
}
