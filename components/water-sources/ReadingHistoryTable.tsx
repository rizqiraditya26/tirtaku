"use client";

import { useEffect, useState, useMemo } from "react";
import {
  History,
  RefreshCw,
  Filter,
  AlertTriangle,
  User,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";
import type {
  WaterSourceReading,
  WaterSourceMeasurementConfig,
  MeasurementParameter,
} from "@/types/database";
import {
  MEASUREMENT_PARAMETERS_INFO,
  MEASUREMENT_UNITS_LABEL,
  AVAILABILITY_CONDITIONS,
} from "@/types/database";

interface ReadingHistoryTableProps {
  waterSourceId: string;
  configs?: WaterSourceMeasurementConfig[];
  refreshSignal?: number;
}

export function ReadingHistoryTable({
  waterSourceId,
  configs = [],
  refreshSignal = 0,
}: ReadingHistoryTableProps) {
  const [readings, setReadings] = useState<WaterSourceReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedParamFilter, setSelectedParamFilter] = useState<string>("all");
  const [manualReloadCount, setManualReloadCount] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const res = await fetch(`/api/water-sources/${waterSourceId}/measurements`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat riwayat pengukuran.");
        }

        setReadings(data.readings || []);
        setError(null);
      } catch (err: unknown) {
        if (ignore) return;
        console.error(err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [waterSourceId, refreshSignal, manualReloadCount]);

  const filteredReadings = useMemo(() => {
    if (selectedParamFilter === "all") return readings;
    return readings.filter(
      (r) =>
        (r.parameter || (r as unknown as { config?: { parameter?: string } }).config?.parameter) ===
        selectedParamFilter
    );
  }, [readings, selectedParamFilter]);

  const getConditionBadge = (condition: string) => {
    const meta = AVAILABILITY_CONDITIONS.find((c) => c.value === condition);
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
          meta?.badgeClass || "bg-slate-100 text-slate-700"
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            meta?.bgLightClass || "bg-slate-400"
          }`}
        />
        {meta?.label || condition}
      </span>
    );
  };

  return (
    <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-slate-900 text-base">
                Riwayat Pengukuran Sumber Air
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                Log Catatan Fisik (Append-Only)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan hasil pengukuran lapangan yang dimasukkan secara manual oleh petugas berwenang.
            </p>
          </div>
        </div>

        {/* Filter & Refresh */}
        <div className="flex items-center gap-2 self-start sm:self-center">
          {configs.length > 1 && (
            <div className="relative">
              <select
                value={selectedParamFilter}
                onChange={(e) => setSelectedParamFilter(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">Semua Parameter</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.parameter}>
                    {MEASUREMENT_PARAMETERS_INFO[c.parameter]?.label || c.parameter}
                  </option>
                ))}
              </select>
              <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          <button
            onClick={() => {
              setLoading(true);
              setManualReloadCount((c) => c + 1);
            }}
            disabled={loading}
            title="Muat Ulang Riwayat"
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Catatan Integritas Data */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          Catatan riwayat pengukuran bersifat permanen dan tidak dapat diubah atau dihapus. Jika terjadi kesalahan, masukkan pembacaan baru dengan catatan koreksi.
        </span>
      </div>

      {/* Tabel Data */}
      {loading ? (
        <div className="p-10 text-center text-slate-400 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-blue-500" />
          <p className="text-xs">Memuat riwayat pengukuran...</p>
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      ) : filteredReadings.length === 0 ? (
        <div className="p-10 text-center border-2 border-dashed border-slate-100 rounded-xl space-y-2">
          <History className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">
            Belum Ada Catatan Pengukuran
          </p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            {selectedParamFilter !== "all"
              ? "Belum ada riwayat pengukuran untuk parameter yang dipilih."
              : "Gunakan formulir Pencatatan Pengukuran Lapangan di atas untuk menambahkan hasil pembacaan fisik pertama."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-3.5">Waktu Pengukuran</th>
                <th className="py-3 px-3.5">Parameter &amp; Satuan</th>
                <th className="py-3 px-3.5">Nilai Terukur</th>
                <th className="py-3 px-3.5">Kondisi Hasil</th>
                <th className="py-3 px-3.5">Petugas Pencatat</th>
                <th className="py-3 px-3.5">Catatan Lapangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReadings.map((reading) => {
                // Resolusi parameter dan satuan dari relasi config jika belum di-flatten
                const configData = (reading as unknown as { config?: { parameter?: MeasurementParameter; unit?: string } }).config;
                const param = reading.parameter || configData?.parameter;
                const unit = reading.unit || configData?.unit;

                const paramLabel = param
                  ? MEASUREMENT_PARAMETERS_INFO[param]?.label || param
                  : "Parameter";
                const unitLabel = unit
                  ? MEASUREMENT_UNITS_LABEL[unit as keyof typeof MEASUREMENT_UNITS_LABEL] || unit
                  : "";

                const recorderData = (reading as unknown as { recorder?: { full_name?: string } }).recorder;
                const recorderName =
                  reading.recorded_by_name || recorderData?.full_name || "Petugas";

                return (
                  <tr key={reading.id} className="hover:bg-slate-50/70 transition">
                    {/* Waktu */}
                    <td className="py-3 px-3.5 font-medium text-slate-900 whitespace-nowrap">
                      {new Date(reading.measured_at).toLocaleString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>

                    {/* Parameter */}
                    <td className="py-3 px-3.5">
                      <span className="font-semibold text-slate-800 block">
                        {paramLabel}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        ({unitLabel})
                      </span>
                    </td>

                    {/* Nilai Terukur */}
                    <td className="py-3 px-3.5 font-bold text-slate-900 whitespace-nowrap">
                      {reading.measured_value.toLocaleString("id-ID")}{" "}
                      <span className="text-slate-500 font-normal">
                        {unitLabel}
                      </span>
                    </td>

                    {/* Kondisi Hasil */}
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      {getConditionBadge(reading.availability_condition)}
                    </td>

                    {/* Petugas */}
                    <td className="py-3 px-3.5 text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        <span>{recorderName}</span>
                      </span>
                    </td>

                    {/* Catatan */}
                    <td className="py-3 px-3.5 text-slate-500 max-w-xs truncate">
                      {reading.notes ? (
                        <span className="inline-flex items-center gap-1.5" title={reading.notes}>
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{reading.notes}</span>
                        </span>
                      ) : (
                        <span className="text-slate-300 italic">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
