"use client";

import { useState, useTransition } from "react";
import {
  Sliders,
  Plus,
  Edit2,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  HelpCircle,
  ToggleLeft,
  ToggleRight,
  Lock,
  Activity,
} from "lucide-react";
import type {
  WaterSourceMeasurementConfig,
  MeasurementParameter,
  MeasurementUnit,
  RawWaterSource,
  WaterSourceType,
} from "@/types/database";
import {
  PARAMETER_UNITS,
  MEASUREMENT_PARAMETERS_INFO,
  MEASUREMENT_UNITS_LABEL,
} from "@/types/database";

interface MeasurementConfigPanelProps {
  waterSourceId: string;
  waterSourceName: string;
  waterSourceType?: WaterSourceType;
  rawWaterSource?: RawWaterSource;
  initialConfigs: WaterSourceMeasurementConfig[];
  onConfigsUpdated: () => void;
  canManage: boolean; // Superadmin, Admin, Officer = true; Driver = false
}

export function MeasurementConfigPanel({
  waterSourceId,
  waterSourceName,
  initialConfigs,
  onConfigsUpdated,
  canManage,
}: MeasurementConfigPanelProps) {
  // Modal states
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editTarget, setEditTarget] =
    useState<WaterSourceMeasurementConfig | null>(null);

  // Form states - Add (Fasilitas bak reservoir menggunakan parameter tunggal Ketinggian Muka Air / TMA)
  const allowedParameters: MeasurementParameter[] = ["water_level"];
  const existingParamKeys = initialConfigs.map((c) => c.parameter);
  const availableToAdd = allowedParameters.filter(
    (p) => !existingParamKeys.includes(p)
  );

  const [selectedParam, setSelectedParam] = useState<MeasurementParameter>(
    availableToAdd[0] || "water_level"
  );
  const [selectedUnit, setSelectedUnit] = useState<MeasurementUnit>(
    PARAMETER_UNITS[availableToAdd[0] || "water_level"]?.[0] || "cm"
  );
  const [addWarning, setAddWarning] = useState("");
  const [addCritical, setAddCritical] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [isAdding, startAddTransition] = useTransition();

  // Form states - Edit
  const [editWarning, setEditWarning] = useState("");
  const [editCritical, setEditCritical] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);
  const [isEditing, startEditTransition] = useTransition();

  // Toggle quick state
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Saat parameter tambah dipilih, sinkronkan unit default
  function handleParamChange(param: MeasurementParameter) {
    setSelectedParam(param);
    const units = PARAMETER_UNITS[param] || [];
    if (units.length > 0) {
      setSelectedUnit(units[0]);
    }
  }

  // Buka Modal Edit
  function handleOpenEdit(config: WaterSourceMeasurementConfig) {
    setEditTarget(config);
    setEditWarning(
      config.warning_threshold !== null ? String(config.warning_threshold) : ""
    );
    setEditCritical(
      config.critical_threshold !== null ? String(config.critical_threshold) : ""
    );
    setEditIsActive(config.is_active);
    setEditError(null);
  }

  // Submit Tambah Konfigurasi
  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);

    const hasWarn = addWarning.trim() !== "";
    const hasCrit = addCritical.trim() !== "";

    if (hasWarn !== hasCrit) {
      setAddError(
        "Ambang batas waspada dan kritis harus sama-sama diisi atau sama-sama dikosongkan (keduanya belum ditentukan)."
      );
      return;
    }

    startAddTransition(async () => {
      try {
        const payload: Record<string, unknown> = {
          parameter: selectedParam,
          unit: selectedUnit,
          warning_threshold: hasWarn ? Number(addWarning) : null,
          critical_threshold: hasCrit ? Number(addCritical) : null,
          is_active: true,
        };

        const res = await fetch(
          `/api/water-sources/${waterSourceId}/measurement-configs`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menambahkan konfigurasi parameter.");
        }

        setAddModalOpen(false);
        setAddWarning("");
        setAddCritical("");
        setToastMessage(data.message || "Konfigurasi parameter berhasil ditambahkan.");
        onConfigsUpdated();
      } catch (err: unknown) {
        setAddError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      }
    });
  }

  // Submit Edit Konfigurasi
  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);

    const hasWarn = editWarning.trim() !== "";
    const hasCrit = editCritical.trim() !== "";

    if (hasWarn !== hasCrit) {
      setEditError(
        "Ambang batas waspada dan kritis harus sama-sama diisi atau sama-sama dikosongkan."
      );
      return;
    }

    startEditTransition(async () => {
      try {
        const payload: Record<string, unknown> = {
          warning_threshold: hasWarn ? Number(editWarning) : null,
          critical_threshold: hasCrit ? Number(editCritical) : null,
          is_active: editIsActive,
        };

        const res = await fetch(
          `/api/water-sources/${waterSourceId}/measurement-configs/${editTarget.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui konfigurasi parameter.");
        }

        setEditTarget(null);
        setToastMessage(data.message || "Konfigurasi parameter berhasil diperbarui.");
        onConfigsUpdated();
      } catch (err: unknown) {
        setEditError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      }
    });
  }

  // Toggle Cepat Aktif/Nonaktif
  async function handleQuickToggle(config: WaterSourceMeasurementConfig) {
    if (!canManage || togglingId) return;
    setTogglingId(config.id);

    try {
      const nextState = !config.is_active;
      const res = await fetch(
        `/api/water-sources/${waterSourceId}/measurement-configs/${config.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: nextState }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status konfigurasi.");
      }

      setToastMessage(
        `Parameter "${MEASUREMENT_PARAMETERS_INFO[config.parameter]?.label}" berhasil ${
          nextState ? "diaktifkan" : "dinonaktifkan"
        }.`
      );
      onConfigsUpdated();
    } catch (err: unknown) {
      console.error(err);
      alert(err instanceof Error ? err.message : "Gagal mengubah status.");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
            <Sliders className="w-5 h-5 text-blue-600" />
            <h3>Konfigurasi Parameter Pengukuran</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Metode parameter fisik lapangan dan ambang batas peringatan untuk sumber air{" "}
            <strong>{waterSourceName}</strong>.
          </p>
        </div>

        {canManage && availableToAdd.length > 0 && (
          <button
            onClick={() => {
              setSelectedParam(availableToAdd[0]);
              const units = PARAMETER_UNITS[availableToAdd[0]] || [];
              if (units.length > 0) setSelectedUnit(units[0]);
              setAddWarning("");
              setAddCritical("");
              setAddError(null);
              setAddModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Parameter</span>
          </button>
        )}
      </div>

      {/* Daftar Konfigurasi Parameter */}
      {initialConfigs.length === 0 ? (
        <div className="p-8 text-center text-slate-400 space-y-2 border border-dashed border-slate-200 rounded-xl">
          <Activity className="w-8 h-8 mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            Belum ada parameter pengukuran yang dikonfigurasi
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Fasilitas bak reservoir mendukung parameter:{" "}
            {allowedParameters
              .map((p) => MEASUREMENT_PARAMETERS_INFO[p]?.label)
              .join(", ")}
            . Tambahkan konfigurasi parameter untuk mulai memantau secara manual.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {initialConfigs.map((cfg) => {
            const info = MEASUREMENT_PARAMETERS_INFO[cfg.parameter];
            const hasThresholds =
              cfg.warning_threshold !== null && cfg.critical_threshold !== null;
            const isToggling = togglingId === cfg.id;

            return (
              <div
                key={cfg.id}
                className={`p-4 rounded-xl border transition ${
                  cfg.is_active
                    ? "border-slate-200 bg-white hover:border-slate-300"
                    : "border-slate-200 bg-slate-50/60 opacity-80"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  {/* Info Parameter */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm">
                        {info?.label || cfg.parameter}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                        {MEASUREMENT_UNITS_LABEL[cfg.unit] || cfg.unit}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          cfg.is_active
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {cfg.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                      {cfg.has_readings && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          <Lock className="w-3 h-3 text-amber-600" />
                          <span>Parameter &amp; Satuan Terkunci (Ada Pembacaan)</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{info?.description}</p>
                    <p className="text-[11px] text-slate-400 italic">
                      {info?.directionExplanation}
                    </p>
                  </div>

                  {/* Actions */}
                  {canManage && (
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Tombol Toggle Aktif/Nonaktif */}
                      <button
                        onClick={() => handleQuickToggle(cfg)}
                        disabled={isToggling}
                        title={
                          cfg.is_active
                            ? "Nonaktifkan parameter"
                            : "Aktifkan kembali parameter"
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          cfg.is_active
                            ? "border-slate-200 text-slate-600 hover:bg-slate-50"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {isToggling ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : cfg.is_active ? (
                          <ToggleRight className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <ToggleLeft className="w-4 h-4 text-slate-400" />
                        )}
                        <span>{cfg.is_active ? "Nonaktifkan" : "Aktifkan"}</span>
                      </button>

                      {/* Tombol Edit Ambang Batas */}
                      <button
                        onClick={() => handleOpenEdit(cfg)}
                        title="Edit Ambang Batas"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-blue-50 transition"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Bagian Ambang Batas (Threshold Display) */}
                <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2 text-xs">
                  {hasThresholds ? (
                    <div className="flex items-center gap-4 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-orange-500" />
                        <span className="text-slate-500 font-medium">Ambang Waspada:</span>
                        <strong className="text-slate-900 font-mono">
                          {cfg.warning_threshold} {cfg.unit}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span className="text-slate-500 font-medium">Ambang Kritis:</span>
                        <strong className="text-slate-900 font-mono">
                          {cfg.critical_threshold} {cfg.unit}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 text-[11px]">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="font-semibold">Ambang batas belum ditentukan.</span>
                      <span className="text-amber-600/90">
                        (Kondisi pengukuran belum dapat dievaluasi secara otomatis)
                      </span>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 font-mono">
                    Arah: {cfg.threshold_direction}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL TAMBAH PARAMETER */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <Sliders className="w-5 h-5 text-blue-600" />
                <h3>Tambah Konfigurasi Parameter</h3>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-4">
              {/* Pilihan Parameter */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Parameter Pengukuran <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedParam}
                  onChange={(e) =>
                    handleParamChange(e.target.value as MeasurementParameter)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {availableToAdd.map((p) => (
                    <option key={p} value={p}>
                      {MEASUREMENT_PARAMETERS_INFO[p]?.label} ({p})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  {MEASUREMENT_PARAMETERS_INFO[selectedParam]?.description}
                </p>
              </div>

              {/* Pilihan Satuan */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Satuan Nilai <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(e.target.value as MeasurementUnit)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {(PARAMETER_UNITS[selectedParam] || []).map((u) => (
                    <option key={u} value={u}>
                      {MEASUREMENT_UNITS_LABEL[u] || u}
                    </option>
                  ))}
                </select>
              </div>

              {/* Penjelasan Arah Threshold */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                  <span>Arah Ambang Batas:</span>
                </div>
                <p className="font-semibold text-blue-700">
                  {MEASUREMENT_PARAMETERS_INFO[selectedParam]?.directionLabel}
                </p>
                <p className="text-[11px] text-slate-500">
                  {MEASUREMENT_PARAMETERS_INFO[selectedParam]?.directionExplanation}
                </p>
              </div>

              {/* Ambang Batas (Opsional) */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Ambang Batas Kondisi (Opsional)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Boleh dikosongkan (keduanya NULL)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-orange-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                      Ambang Waspada
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={addWarning}
                      onChange={(e) => setAddWarning(e.target.value)}
                      placeholder="Misal: 100"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Ambang Kritis
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={addCritical}
                      onChange={(e) => setAddCritical(e.target.value)}
                      placeholder="Misal: 50"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 italic">
                  * Catatan: Jika salah satu ambang diisi, pasangannya wajib diisi
                  mengikuti aturan arah ambang. Jika belum ada keputusan operasional,
                  kosongkan kedua nilai di atas.
                </p>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  disabled={isAdding}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAdding}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
                >
                  {isAdding && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Parameter</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT KONFIGURASI / AMBANG BATAS */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <Edit2 className="w-4 h-4 text-blue-600" />
                <h3>
                  Edit Ambang Batas:{" "}
                  {MEASUREMENT_PARAMETERS_INFO[editTarget.parameter]?.label}
                </h3>
              </div>
              <button
                onClick={() => setEditTarget(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {/* Info Terkunci */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Satuan Pengukuran
                  </span>
                  <span className="font-semibold text-slate-800">
                    {MEASUREMENT_UNITS_LABEL[editTarget.unit] || editTarget.unit}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">
                    Arah Ambang
                  </span>
                  <span className="font-semibold text-slate-800">
                    {editTarget.threshold_direction}
                  </span>
                </div>
              </div>

              {editTarget.has_readings && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Konfigurasi ini telah memiliki data riwayat pengukuran. Parameter,
                    satuan, dan arah ambang tidak dapat diubah lagi demi menjaga integritas data historis.
                  </span>
                </div>
              )}

              {/* Status Aktif */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="text-xs font-bold text-slate-800 block">
                    Status Parameter
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Konfigurasi nonaktif tidak akan dihitung dalam ringkasan kondisi keseluruhan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditIsActive(!editIsActive)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    editIsActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }`}
                >
                  {editIsActive ? (
                    <ToggleRight className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <ToggleLeft className="w-4 h-4 text-slate-400" />
                  )}
                  <span>{editIsActive ? "Aktif" : "Nonaktif"}</span>
                </button>
              </div>

              {/* Input Ambang Batas */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Nilai Ambang Batas
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEditWarning("");
                      setEditCritical("");
                    }}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-semibold"
                  >
                    Kosongkan Ambang Batas
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-orange-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
                      Ambang Waspada
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={editWarning}
                      onChange={(e) => setEditWarning(e.target.value)}
                      placeholder="NULL (belum ditentukan)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Ambang Kritis
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={editCritical}
                      onChange={(e) => setEditCritical(e.target.value)}
                      placeholder="NULL (belum ditentukan)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 italic">
                  * Arah threshold:{" "}
                  <strong>
                    {
                      MEASUREMENT_PARAMETERS_INFO[editTarget.parameter]
                        ?.directionLabel
                    }
                  </strong>
                  .
                </p>
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  disabled={isEditing}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-1.5 shadow-xs"
                >
                  {isEditing && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
