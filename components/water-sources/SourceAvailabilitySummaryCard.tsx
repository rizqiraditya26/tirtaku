"use client";

import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  HelpCircle,
  Clock,
  Layers,
  Sliders,
} from "lucide-react";
import type {
  RawWaterSource,
  WaterSourceType,
  WaterSourceStatus,
  WaterSourceVerificationStatus,
  WaterSourceAvailabilitySummary,
  WaterSourceMeasurementConfig,
} from "@/types/database";
import {
  AVAILABILITY_CONDITIONS,
  WATER_SOURCE_VERIFICATION_STATUSES,
} from "@/types/database";

interface SourceAvailabilitySummaryCardProps {
  waterSourceName: string;
  waterSourceType?: WaterSourceType;
  rawWaterSource?: RawWaterSource;
  operationalStatus?: WaterSourceStatus;
  verificationStatus?: WaterSourceVerificationStatus;
  summary: WaterSourceAvailabilitySummary | null;
  configs: WaterSourceMeasurementConfig[];
}

export function SourceAvailabilitySummaryCard({
  operationalStatus,
  verificationStatus,
  summary,
  configs,
}: SourceAvailabilitySummaryCardProps) {
  const activeConfigsCount = configs.filter((c) => c.is_active).length;
  const overallCondition = summary?.overall_condition || operationalStatus || "belum_diketahui";
  const activeParams = summary?.active_parameter_count ?? activeConfigsCount;
  const measuredParams = summary?.measured_parameter_count ?? 0;
  const latestMeasuredAt = summary?.latest_measured_at;
  const currentVerification = verificationStatus || summary?.verification_status || "menunggu_verifikasi";

  const conditionMeta = AVAILABILITY_CONDITIONS.find(
    (c) => c.value === overallCondition
  );

  const verificationMeta = WATER_SOURCE_VERIFICATION_STATUSES.find(
    (v) => v.value === currentVerification
  );

  // Deskripsi kondisi ketersediaan
  const getConditionExplanation = () => {
    switch (overallCondition) {
      case "kritis":
        return "Terdapat minimal satu parameter pengukuran aktif yang menyentuh atau melewati ambang batas kritis ketersediaan air.";
      case "waspada":
        return "Terdapat parameter pengukuran aktif yang menyentuh ambang batas waspada ketersediaan air (belum ada parameter kritis).";
      case "normal":
        return "Seluruh parameter pengukuran aktif yang telah diukur berada dalam ambang batas aman normal.";
      case "belum_diketahui":
      default:
        return activeParams === 0
          ? "Belum ada parameter pengukuran aktif yang dikonfigurasi untuk sumber air ini."
          : measuredParams === 0
          ? "Parameter telah dikonfigurasi, namun belum ada catatan pengukuran fisik yang dimasukkan petugas."
          : "Ambang batas belum ditentukan untuk parameter aktif, sehingga kondisi ketersediaan belum dapat dinilai.";
    }
  };

  return (
    <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-slate-900 text-base">
                Ringkasan Kondisi Ketersediaan Air
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                Agregasi Pengukuran Fisik
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Dihitung otomatis oleh database berdasarkan pembacaan terbaru dari setiap parameter aktif.
            </p>
          </div>
        </div>
      </div>

      {/* Hero Badge Kondisi Keseluruhan */}
      <div
        className={`p-5 rounded-2xl border transition flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${
          overallCondition === "kritis"
            ? "bg-rose-50/70 border-rose-200 text-rose-950"
            : overallCondition === "waspada"
            ? "bg-amber-50/70 border-amber-200 text-amber-950"
            : overallCondition === "normal"
            ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
            : "bg-slate-50 border-slate-200 text-slate-900"
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`p-3 rounded-2xl shrink-0 mt-0.5 ${
              overallCondition === "kritis"
                ? "bg-rose-100 text-rose-700"
                : overallCondition === "waspada"
                ? "bg-amber-100 text-amber-700"
                : overallCondition === "normal"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-200 text-slate-700"
            }`}
          >
            {overallCondition === "kritis" ? (
              <AlertCircle className="w-6 h-6" />
            ) : overallCondition === "waspada" ? (
              <AlertTriangle className="w-6 h-6" />
            ) : overallCondition === "normal" ? (
              <CheckCircle2 className="w-6 h-6" />
            ) : (
              <HelpCircle className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Kondisi Ketersediaan Fisik:
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                  conditionMeta?.badgeClass || "bg-slate-100 text-slate-700"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    conditionMeta?.bgLightClass || "bg-slate-400"
                  }`}
                />
                {conditionMeta?.label || overallCondition}
              </span>
            </div>
            <p className="text-xs text-slate-700 font-medium leading-relaxed max-w-2xl">
              {getConditionExplanation()}
            </p>
          </div>
        </div>

        {/* Status Verifikasi Petugas */}
        <div className="bg-white/90 p-3.5 rounded-xl border border-slate-200/80 shadow-2xs shrink-0 md:min-w-[220px]">
          <span className="text-[11px] font-semibold text-slate-500 block">
            Status Verifikasi Petugas:
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                verificationMeta?.badgeClass || "bg-slate-100 text-slate-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  verificationMeta?.bgLightClass || "bg-slate-400"
                }`}
              />
              {verificationMeta?.label || currentVerification}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Divalidasi langsung oleh petugas operasional.
          </p>
        </div>
      </div>

      {/* Grid Metrik Ringkasan Pengukuran */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Metrik 1: Parameter Aktif */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Parameter Pengukuran Aktif</span>
            <Sliders className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {activeParams}{" "}
            <span className="text-xs font-normal text-slate-500">parameter</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {activeParams === 0
              ? "Perlu diatur pada panel konfigurasi"
              : "Siap dilakukan pencatatan berkala"}
          </p>
        </div>

        {/* Metrik 2: Kelengkapan Pengukuran */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Kelengkapan Pengukuran</span>
            <Layers className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {measuredParams} / {activeParams}{" "}
            <span className="text-xs font-normal text-slate-500">terukur</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {activeParams > 0 && measuredParams < activeParams
              ? `Terdapat ${activeParams - measuredParams} parameter belum terukur`
              : activeParams > 0
              ? "Seluruh parameter aktif memiliki data"
              : "-"}
          </p>
        </div>

        {/* Metrik 3: Pengukuran Terakhir */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Pembacaan Terakhir</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-sm font-bold text-slate-900 pt-1 truncate">
            {latestMeasuredAt
              ? new Date(latestMeasuredAt).toLocaleString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Belum pernah diukur"}
          </div>
          <p className="text-[11px] text-slate-500 truncate">
            {latestMeasuredAt ? "Waktu pengukuran lapangan terbaru" : "-"}
          </p>
        </div>
      </div>
    </div>
  );
}
