"use client";

import { useEffect, useState } from "react";
import {
  FileText,
  RefreshCw,
  AlertTriangle,
  ArrowRight,
  User,
  Shield,
  MessageSquare,
} from "lucide-react";
import type {
  WaterSourceStatusHistory,
} from "@/types/database";
import { WATER_SOURCE_STATUSES } from "@/types/database";

interface StatusHistoryTableProps {
  waterSourceId: string;
  refreshSignal?: number;
}

export function StatusHistoryTable({
  waterSourceId,
  refreshSignal = 0,
}: StatusHistoryTableProps) {
  const [history, setHistory] = useState<WaterSourceStatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manualReloadCount, setManualReloadCount] = useState(0);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const res = await fetch(`/api/water-sources/${waterSourceId}/status-history`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat riwayat status operasional.");
        }

        setHistory(data.history || []);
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

  const getStatusBadge = (status: string) => {
    if (status === "terhapus") {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border bg-rose-50 text-rose-700 border-rose-200">
          Terhapus
        </span>
      );
    }
    if (status === "dipulihkan") {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
          Dipulihkan
        </span>
      );
    }
    const s =
      WATER_SOURCE_STATUSES.find((item) => item.value === status) ||
      (status === "terverifikasi"
        ? { label: "Terverifikasi", badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200", bgLightClass: "bg-emerald-500" }
        : null);

    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
          s?.badgeClass || "bg-slate-100 text-slate-700"
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            s?.bgLightClass || "bg-slate-400"
          }`}
        />
        {s?.label || status}
      </span>
    );
  };

  return (
    <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-slate-900 text-base">
                Riwayat Perubahan Status Operasional
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                Log Audit Resmi (RPC)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan audit perubahan status operasional sumber air beserta alasan resmi yang wajib dicatat.
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setLoading(true);
            setManualReloadCount((c) => c + 1);
          }}
          disabled={loading}
          title="Muat Ulang Riwayat Status"
          className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Tabel Data */}
      {loading ? (
        <div className="p-10 text-center text-slate-400 space-y-2">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto text-blue-500" />
          <p className="text-xs">Memuat riwayat status operasional...</p>
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      ) : history.length === 0 ? (
        <div className="p-10 text-center border-2 border-dashed border-slate-100 rounded-xl space-y-2">
          <FileText className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-semibold text-slate-700">
            Belum Ada Riwayat Perubahan Status
          </p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Status sumber air belum pernah diubah sejak pendaftaran awal. Setiap perubahan status operasional melalui tombol &quot;Perbarui Status&quot; akan tercatat otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-3.5">Waktu Perubahan</th>
                <th className="py-3 px-3.5">Perubahan Status</th>
                <th className="py-3 px-3.5">Diubah Oleh</th>
                <th className="py-3 px-3.5">Alasan Perubahan Resmi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition">
                  {/* Waktu */}
                  <td className="py-3 px-3.5 font-medium text-slate-900 whitespace-nowrap">
                    {new Date(item.changed_at).toLocaleString("id-ID", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>

                  {/* Transisi Status */}
                  <td className="py-3 px-3.5 whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {getStatusBadge(item.old_status)}
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                      {getStatusBadge(item.new_status)}
                    </div>
                  </td>

                  {/* Diubah Oleh */}
                  <td className="py-3 px-3.5 text-slate-600 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-medium text-slate-800">
                        {item.changed_by_name || "Petugas Sistem"}
                      </span>
                      {item.changed_by_role && (
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">
                          ({item.changed_by_role})
                        </span>
                      )}
                    </span>
                  </td>

                  {/* Alasan */}
                  <td className="py-3 px-3.5 text-slate-700 max-w-sm">
                    {item.change_note ? (
                      <div className="flex items-start gap-1.5" title={item.change_note}>
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{item.change_note}</span>
                      </div>
                    ) : (
                      <span className="text-slate-300 italic">
                        Tanpa catatan alasan
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
