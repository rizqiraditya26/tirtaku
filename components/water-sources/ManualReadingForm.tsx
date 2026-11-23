"use client";

import { useState, useMemo } from "react";
import {
  ClipboardPen,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Sliders,
  Send,
  X,
  Info,
} from "lucide-react";
import type {
  RawWaterSource,
  WaterSourceType,
  WaterSourceMeasurementConfig,
  AvailabilityCondition,
} from "@/types/database";
import {
  MEASUREMENT_PARAMETERS_INFO,
  MEASUREMENT_UNITS_LABEL,
  AVAILABILITY_CONDITIONS,
} from "@/types/database";

interface ManualReadingFormProps {
  waterSourceId: string;
  waterSourceName?: string;
  waterSourceType?: WaterSourceType;
  rawWaterSource?: RawWaterSource;
  capacityLiter?: number | null;
  configs: WaterSourceMeasurementConfig[];
  onSuccess: () => Promise<void> | void;
  canRecord: boolean;
}

/**
 * Mengambil format datetime-local (YYYY-MM-DDTHH:mm) sesuai zona waktu lokal perangkat.
 */
function getLocalDatetimeString(date: Date = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function ManualReadingForm({
  waterSourceId,
  capacityLiter,
  configs,
  onSuccess,
  canRecord,
}: ManualReadingFormProps) {
  // Hanya parameter yang berstatus aktif yang dapat dipilih untuk pengukuran
  const activeConfigs = useMemo(
    () => configs.filter((c) => c.is_active),
    [configs]
  );

  const [explicitConfigId, setExplicitConfigId] = useState<string | null>(null);

  // Parameter yang terpilih: utamakan pilihan pengguna jika masih aktif, atau parameter aktif pertama
  const selectedConfigId = useMemo(() => {
    if (explicitConfigId && activeConfigs.some((c) => c.id === explicitConfigId)) {
      return explicitConfigId;
    }
    return activeConfigs[0]?.id || "";
  }, [explicitConfigId, activeConfigs]);

  const [measuredValue, setMeasuredValue] = useState<string>("");
  const [measuredAt, setMeasuredAt] = useState<string>(getLocalDatetimeString());
  const [notes, setNotes] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Hasil feedback pengukuran yang baru saja berhasil dicatat
  const [lastSaved, setLastSaved] = useState<{
    condition: AvailabilityCondition;
    value: number;
    unit: string;
    paramName: string;
    measuredAt: string;
    updatedVolume?: number | null;
  } | null>(null);

  const selectedConfig = useMemo(
    () => activeConfigs.find((c) => c.id === selectedConfigId),
    [activeConfigs, selectedConfigId]
  );

  const selectedParamInfo = selectedConfig
    ? MEASUREMENT_PARAMETERS_INFO[selectedConfig.parameter]
    : null;

  const selectedUnitLabel = selectedConfig
    ? MEASUREMENT_UNITS_LABEL[selectedConfig.unit] || selectedConfig.unit
    : "";

  // Reset form ke waktu sekarang dan bersihkan input
  const handleResetForm = () => {
    setMeasuredValue("");
    setMeasuredAt(getLocalDatetimeString());
    setNotes("");
    setValidationError(null);
    setApiError(null);
  };

  const handleUseCurrentTime = () => {
    setMeasuredAt(getLocalDatetimeString());
    setValidationError(null);
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setApiError(null);

    if (!selectedConfig) {
      setValidationError("Silakan pilih parameter pengukuran yang ingin dicatat.");
      return;
    }

    if (!measuredValue.trim()) {
      setValidationError("Nilai hasil pengukuran wajib diisi.");
      return;
    }

    const numVal = Number(measuredValue);
    if (isNaN(numVal) || !isFinite(numVal) || numVal < 0) {
      setValidationError("Nilai hasil pengukuran harus berupa angka non-negatif (≥ 0) yang valid.");
      return;
    }

    // Khusus parameter volume: cek apakah melebihi kapasitas
    if (
      selectedConfig.parameter === "volume" &&
      capacityLiter !== null &&
      capacityLiter !== undefined &&
      numVal > capacityLiter
    ) {
      setValidationError(
        `Nilai volume (${numVal.toLocaleString("id-ID")} liter) melebihi kapasitas maksimal sumber air (${capacityLiter.toLocaleString("id-ID")} liter).`
      );
      return;
    }

    if (!measuredAt) {
      setValidationError("Waktu pengukuran wajib ditentukan.");
      return;
    }

    const parsedDate = new Date(measuredAt);
    if (isNaN(parsedDate.getTime())) {
      setValidationError("Format waktu pengukuran tidak valid.");
      return;
    }

    const graceFutureTime = Date.now() + 10 * 60 * 1000;
    if (parsedDate.getTime() > graceFutureTime) {
      setValidationError("Waktu pengukuran tidak boleh mendahului waktu saat ini (di masa depan).");
      return;
    }

    if (notes.trim().length > 500) {
      setValidationError("Catatan pengukuran maksimal 500 karakter.");
      return;
    }

    try {
      setIsSubmitting(true);

      const res = await fetch(`/api/water-sources/${waterSourceId}/measurements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          measurement_config_id: selectedConfig.id,
          measured_value: numVal,
          measured_at: parsedDate.toISOString(),
          notes: notes.trim() || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal mencatat pengukuran manual.");
      }

      // Berhasil
      setLastSaved({
        condition: data.reading.availability_condition as AvailabilityCondition,
        value: numVal,
        unit: selectedUnitLabel,
        paramName: selectedParamInfo?.label || selectedConfig.parameter,
        measuredAt: parsedDate.toLocaleString("id-ID", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        updatedVolume: data.updated_current_volume_liter,
      });

      // Bersihkan input
      setMeasuredValue("");
      setNotes("");
      setMeasuredAt(getLocalDatetimeString());

      // Panggil callback agar parent memperbarui state detail & volume
      await onSuccess();
    } catch (err: unknown) {
      console.error(err);
      setApiError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan sistem saat menyimpan pengukuran."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const conditionMeta = lastSaved
    ? AVAILABILITY_CONDITIONS.find((c) => c.value === lastSaved.condition)
    : null;

  return (
    <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
      {/* Header Form */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <ClipboardPen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-slate-900 text-base">
                Pencatatan Pengukuran Lapangan
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-100/70 text-blue-700">
                Input Manual Petugas
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Catat hasil pemeriksaan fisik lapangan sumber air untuk memperbarui kondisi ketersediaan air.
            </p>
          </div>
        </div>
      </div>

      {/* Banner Feedback Berhasil */}
      {lastSaved && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2 animate-in fade-in duration-200">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <p className="font-bold text-sm text-emerald-800">
                Pengukuran Berhasil Disimpan
              </p>
            </div>
            <button
              onClick={() => setLastSaved(null)}
              className="text-emerald-600 hover:text-emerald-800 p-0.5 rounded-md transition"
              title="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-100">
              <span className="text-slate-500 block">Parameter & Nilai:</span>
              <span className="font-bold text-slate-900">
                {lastSaved.paramName}: {lastSaved.value.toLocaleString("id-ID")}{" "}
                {lastSaved.unit}
              </span>
            </div>

            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-100">
              <span className="text-slate-500 block">Kondisi Ketersediaan:</span>
              <div className="mt-0.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-bold border ${
                    conditionMeta?.badgeClass || "bg-slate-100 text-slate-700"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      conditionMeta?.bgLightClass || "bg-slate-400"
                    }`}
                  />
                  {conditionMeta?.label || lastSaved.condition}
                </span>
              </div>
            </div>

            <div className="bg-white/80 p-2.5 rounded-lg border border-emerald-100">
              <span className="text-slate-500 block">Waktu Pengukuran:</span>
              <span className="font-semibold text-slate-900">
                {lastSaved.measuredAt}
              </span>
            </div>
          </div>

          {lastSaved.updatedVolume !== undefined && (
            <p className="text-[11px] text-emerald-700 mt-1 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                Volume terkini sumber air telah otomatis diperbarui sistem menjadi{" "}
                <strong>
                  {lastSaved.updatedVolume?.toLocaleString("id-ID") ?? "-"} liter
                </strong>
                .
              </span>
            </p>
          )}
        </div>
      )}

      {/* Kondisi 1: Belum ada parameter aktif */}
      {activeConfigs.length === 0 ? (
        <div className="p-5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm text-amber-900">
                Belum Ada Parameter Pengukuran yang Aktif
              </p>
              <p className="text-xs text-amber-800 leading-relaxed">
                Sumber air ini belum memiliki parameter pengukuran yang aktif.
                Silakan tambahkan atau aktifkan parameter pengukuran pada panel{" "}
                <strong>Konfigurasi Parameter</strong> di bawah sebelum mencatat pengukuran fisik.
              </p>
            </div>
          </div>
          <div className="pl-8">
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById("measurement-config-section");
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Buka Konfigurasi Parameter</span>
            </button>
          </div>
        </div>
      ) : (
        /* Kondisi 2: Form siap digunakan */
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* 1. Pemilihan Parameter Pengukuran */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Pilih Parameter Pengukuran Yang Diukur
            </label>

            {activeConfigs.length === 1 ? (
              // Jika hanya 1 parameter aktif, tampilkan kartu sorotan
              <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-2 h-2 rounded-full bg-blue-600" />
                  <div>
                    <span className="font-bold text-sm text-slate-900">
                      {selectedParamInfo?.label || selectedConfig?.parameter}
                    </span>
                    <span className="text-xs text-slate-500 ml-2">
                      ({selectedUnitLabel})
                    </span>
                  </div>
                </div>
                <span className="text-xs font-semibold text-blue-700 bg-blue-100/80 px-2 py-0.5 rounded-md">
                  Parameter Baku Aktif
                </span>
              </div>
            ) : (
              // Jika beberapa parameter aktif (misal sungai: water_level & discharge)
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeConfigs.map((cfg) => {
                  const isSelected = cfg.id === selectedConfigId;
                  const pInfo = MEASUREMENT_PARAMETERS_INFO[cfg.parameter];
                  const uLabel =
                    MEASUREMENT_UNITS_LABEL[cfg.unit] || cfg.unit;

                  return (
                    <button
                      key={cfg.id}
                      type="button"
                      onClick={() => {
                        setExplicitConfigId(cfg.id);
                        setValidationError(null);
                      }}
                      className={`text-left p-3.5 rounded-xl border transition flex items-center justify-between gap-3 ${
                        isSelected
                          ? "border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20 shadow-xs"
                          : "border-slate-200 bg-slate-50/50 hover:bg-slate-100/70"
                      }`}
                    >
                      <div className="space-y-0.5">
                        <p
                          className={`font-bold text-xs ${
                            isSelected ? "text-blue-900" : "text-slate-800"
                          }`}
                        >
                          {pInfo?.label || cfg.parameter}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Satuan: {uLabel}
                        </p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? "border-blue-600 bg-blue-600"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && (
                          <div className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Info detail acuan ambang batas dari parameter yang dipilih */}
            {selectedConfig && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-1">
                <div className="flex items-center justify-between flex-wrap gap-2 font-medium">
                  <span className="text-slate-700">
                    Acuan Ambang Batas Operasional:
                  </span>
                  {selectedConfig.warning_threshold !== null &&
                  selectedConfig.critical_threshold !== null ? (
                    <span className="text-slate-900 font-semibold flex items-center gap-2">
                      <span className="text-amber-700">
                        Waspada:{" "}
                        {selectedConfig.warning_threshold.toLocaleString(
                          "id-ID"
                        )}{" "}
                        {selectedConfig.unit}
                      </span>
                      <span>&bull;</span>
                      <span className="text-rose-700">
                        Kritis:{" "}
                        {selectedConfig.critical_threshold.toLocaleString(
                          "id-ID"
                        )}{" "}
                        {selectedConfig.unit}
                      </span>
                    </span>
                  ) : (
                    <span className="text-amber-700 font-semibold italic">
                      Ambang batas belum ditentukan (hasil kondisi otomatis Belum Diketahui)
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500 pt-0.5">
                  <span>{selectedParamInfo?.directionExplanation}</span>
                  {selectedConfig.parameter === "volume" && capacityLiter && (
                    <span className="font-medium text-blue-600">
                      Kapasitas Maksimal: {capacityLiter.toLocaleString("id-ID")} liter
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Grid Input Nilai & Waktu Pengukuran */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Input Nilai Pengukuran */}
            <div className="space-y-1.5">
              <label
                htmlFor="measuredValueInput"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                2. Nilai Hasil Pengukuran <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="measuredValueInput"
                  type="number"
                  step="any"
                  min="0"
                  value={measuredValue}
                  onChange={(e) => {
                    setMeasuredValue(e.target.value);
                    setValidationError(null);
                  }}
                  disabled={isSubmitting || !canRecord}
                  placeholder={`Masukkan angka hasil pengukuran...`}
                  className="w-full pl-3.5 pr-20 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:opacity-60"
                  required
                />
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                  <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded-md border border-slate-200">
                    {selectedUnitLabel || "-"}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Masukkan nilai riil yang diperoleh dari pemeriksaan fisik lapangan.
              </p>
            </div>

            {/* Input Waktu Pengukuran */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="measuredAtInput"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                >
                  3. Waktu Pengukuran <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleUseCurrentTime}
                  disabled={isSubmitting || !canRecord}
                  className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold hover:underline"
                >
                  Gunakan Waktu Sekarang
                </button>
              </div>
              <div className="relative">
                <input
                  id="measuredAtInput"
                  type="datetime-local"
                  value={measuredAt}
                  onChange={(e) => {
                    setMeasuredAt(e.target.value);
                    setValidationError(null);
                  }}
                  disabled={isSubmitting || !canRecord}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:opacity-60"
                  required
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Waktu aktual saat pembacaan fisik dilakukan oleh petugas.
              </p>
            </div>
          </div>

          {/* 3. Catatan Tambahan (Opsional) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="readingNotesInput"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                4. Catatan Lapangan / Alasan Koreksi (Opsional)
              </label>
              <span
                className={`text-[11px] ${
                  notes.length > 500 ? "text-rose-600 font-bold" : "text-slate-400"
                }`}
              >
                {notes.length}/500
              </span>
            </div>
            <textarea
              id="readingNotesInput"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setValidationError(null);
              }}
              disabled={isSubmitting || !canRecord}
              placeholder="Contoh: Kondisi air tampak jernih; cuaca terik setelah 3 hari tidak hujan; atau catatan koreksi pengukuran..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:opacity-60 resize-y"
            />
          </div>

          {/* Alert Validasi Client */}
          {validationError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Alert Error API */}
          {apiError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{apiError}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleResetForm}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 transition disabled:opacity-50"
            >
              Reset Input
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !canRecord}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Pengukuran...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Simpan Catatan Pengukuran</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
