"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import {
  Truck,
  CheckCircle2,
  AlertTriangle,
  Play,
  MapPin,
  Calendar,
  Waves,
  RefreshCw,
  Clock,
  X,
  FileText,
  Check,
  Droplets,
} from "lucide-react";
import type { WaterDistribution } from "@/types/database";

function formatDateOnly(dateStr?: string | null) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function DriverTasksList() {
  const [tasks, setTasks] = useState<WaterDistribution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"active" | "history">("active");

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Transition state
  const [isUpdating, startUpdateTransition] = useTransition();

  // Modal Selesaikan Tugas
  const [completingTask, setCompletingTask] = useState<WaterDistribution | null>(null);
  const [actualVolume, setActualVolume] = useState("");
  const [completionNotes, setCompletionNotes] = useState("");
  const [completionError, setCompletionError] = useState<string | null>(null);

  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const res = await fetch("/api/distributions", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat tugas pengemudi.");
      }

      setTasks(data.distributions || []);
    } catch (err: unknown) {
      console.error("Gagal load tugas driver:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const res = await fetch("/api/distributions", { cache: "no-store" });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat tugas pengemudi.");
        }

        setTasks(data.distributions || []);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load tugas driver:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initialLoad();
    return () => {
      ignore = true;
    };
  }, []);

  // Handler: Mulai Penugasan (dijadwalkan -> proses)
  function handleStartTask(task: WaterDistribution) {
    setError(null);

    startUpdateTransition(async () => {
      try {
        const res = await fetch(`/api/distributions/${task.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "proses",
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memulai tugas distribusi.");
        }

        setToastMessage(`Tugas ke "${task.target_name}" sedang berjalan.`);
        await fetchTasks();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memulai tugas.");
      }
    });
  }

  // Handler: Buka Modal Selesaikan Tugas (proses -> selesai)
  function handleOpenCompleteModal(task: WaterDistribution) {
    setCompletingTask(task);
    setActualVolume(task.volume_liter.toString());
    setCompletionNotes("");
    setCompletionError(null);
  }

  // Handler: Submit Selesaikan Tugas
  function handleCompleteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!completingTask) return;
    setCompletionError(null);

    const volNum = Number(actualVolume);
    if (isNaN(volNum) || volNum <= 0) {
      setCompletionError("Volume aktual yang didistribusikan wajib berupa angka positif lebih dari 0 liter.");
      return;
    }

    startUpdateTransition(async () => {
      try {
        const res = await fetch(`/api/distributions/${completingTask.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "selesai",
            actual_volume_liter: volNum,
            notes: completionNotes.trim() || undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyelesaikan tugas distribusi.");
        }

        setCompletingTask(null);
        setToastMessage(`Distribusi ${volNum.toLocaleString("id-ID")} L ke "${completingTask.target_name}" selesai!`);
        await fetchTasks();
      } catch (err: unknown) {
        setCompletionError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  // Pisahkan tugas aktif dan riwayat
  const activeTasks = tasks.filter(
    (t) => t.status === "dijadwalkan" || t.status === "proses"
  );
  const historyTasks = tasks.filter(
    (t) => t.status === "selesai" || t.status === "dibatalkan"
  );

  return (
    <div className="max-w-xl mx-auto space-y-5 pb-20">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-center justify-between shadow-xs transition-all">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-medium">{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Global Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => fetchTasks()}
            className="text-rose-600 hover:underline font-semibold"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Header Ringkas Mobile-First */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Tugas Distribusi
          </h2>
          <p className="text-xs text-slate-500">
            Penyaluran bantuan air bersih tangki
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchTasks()}
          disabled={loading}
          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition shadow-2xs"
          title="Muat Ulang Tugas"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-blue-600" : ""}`} />
        </button>
      </div>

      {/* Switcher Tab: Tugas Aktif vs Riwayat */}
      <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl">
        <button
          type="button"
          onClick={() => setActiveTab("active")}
          className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "active"
              ? "bg-white text-blue-600 shadow-xs"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <span>Tugas Aktif</span>
          {activeTasks.length > 0 && (
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">
              {activeTasks.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeTab === "history"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <span>Riwayat ({historyTasks.length})</span>
        </button>
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto text-blue-600" />
          <p className="text-xs font-medium">Memuat jadwal tugas Anda...</p>
        </div>
      ) : activeTab === "active" ? (
        /* KONTEN TAB: TUGAS AKTIF */
        activeTasks.length === 0 ? (
          <div className="p-10 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-400 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 text-emerald-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">
              Tidak Ada Tugas Berjalan
            </h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
              Semua penugasan saat ini telah diselesaikan. Anda siap menerima jadwal distribusi berikutnya dari posko induk.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activeTasks.map((task) => {
              const isInProgress = task.status === "proses";

              return (
                <div
                  key={task.id}
                  className={`bg-white rounded-2xl border ${
                    isInProgress
                      ? "border-amber-400 shadow-md ring-2 ring-amber-400/20"
                      : "border-blue-200 shadow-sm"
                  } p-5 space-y-4 transition`}
                >
                  {/* Status Banner */}
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                        isInProgress
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-blue-100 text-blue-800 border border-blue-200"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isInProgress ? "bg-amber-500 animate-pulse" : "bg-blue-500"
                        }`}
                      />
                      <span>
                        {isInProgress ? "Sedang Dalam Rute" : "Siap Diberangkatkan"}
                      </span>
                    </span>

                    <span className="text-xs text-slate-500 flex items-center gap-1 font-medium">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatDateOnly(task.scheduled_date)}</span>
                    </span>
                  </div>

                  {/* Target & Alamat Tujuan */}
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                      {task.target_name}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 flex items-start gap-1.5 leading-relaxed">
                      <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>{task.target_address || "Alamat lengkap belum dicantumkan"}</span>
                    </p>
                  </div>

                  {/* Rincian Muatan & Armada */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium flex items-center gap-1.5">
                        <Droplets className="w-4 h-4 text-blue-600" />
                        <span>Volume Rencana:</span>
                      </span>
                      <span className="font-extrabold text-blue-700 text-sm font-mono">
                        {task.volume_liter.toLocaleString("id-ID")} Liter
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60">
                      <span className="text-slate-500 font-medium flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-slate-500" />
                        <span>Armada Truk:</span>
                      </span>
                      <span className="font-bold text-slate-800 font-mono">
                        {task.fleet_plate_number || "-"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60">
                      <span className="text-slate-500 font-medium flex items-center gap-1.5">
                        <Waves className="w-4 h-4 text-sky-600" />
                        <span>Titik Ambil Air:</span>
                      </span>
                      <span className="font-semibold text-slate-800 truncate max-w-[170px]">
                        {task.water_source_name || "-"}
                      </span>
                    </div>
                  </div>

                  {/* Catatan Distribusi (Jika Ada) */}
                  {task.notes && (
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs text-amber-900 space-y-0.5">
                      <span className="font-bold flex items-center gap-1 text-[11px] uppercase tracking-wider text-amber-800">
                        <FileText className="w-3.5 h-3.5" />
                        <span>Catatan Posko</span>
                      </span>
                      <p className="text-xs leading-relaxed">{task.notes}</p>
                    </div>
                  )}

                  {/* Tombol Aksi Driver */}
                  <div className="pt-2">
                    {!isInProgress ? (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStartTask(task)}
                        className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition shadow-md flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                      >
                        {isUpdating ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Play className="w-4 h-4 fill-white" />
                        )}
                        <span>Mulai Penugasan (Dalam Rute)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleOpenCompleteModal(task)}
                        className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition shadow-md flex items-center justify-center gap-2 active:scale-[0.99] disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Selesaikan & Catat Volume Aktual</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* KONTEN TAB: RIWAYAT TUGAS */
        historyTasks.length === 0 ? (
          <div className="p-10 text-center text-slate-400 space-y-2 bg-white rounded-2xl border border-slate-200 shadow-2xs">
            <Clock className="w-10 h-10 mx-auto text-slate-300" />
            <h3 className="text-sm font-bold text-slate-700">Belum Ada Riwayat</h3>
            <p className="text-xs text-slate-500">
              Riwayat tugas distribusi yang telah selesai atau dibatalkan akan tercatat di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {historyTasks.map((t) => {
              const isCompleted = t.status === "selesai";

              return (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                        isCompleted
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {isCompleted ? "Selesai Didistribusikan" : "Dibatalkan"}
                    </span>
                    <span className="text-slate-400 font-medium">
                      {formatDateOnly(t.scheduled_date)}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 line-clamp-1">
                      {t.target_name}
                    </h4>
                    <p className="text-xs text-slate-500 truncate">
                      {t.target_address || "Alamat tidak dicantumkan"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-slate-500">
                      Armada: <strong className="font-mono text-slate-800">{t.fleet_plate_number || "-"}</strong>
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {t.actual_volume_liter
                        ? `${t.actual_volume_liter.toLocaleString("id-ID")} L`
                        : `${t.volume_liter.toLocaleString("id-ID")} L (Rencana)`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Modal Dialog: Input Penyelesaian Distribusi */}
      {completingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Selesaikan Distribusi Air
                  </h3>
                  <p className="text-xs text-slate-500">
                    Catat volume air aktual yang disalurkan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletingTask(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Info */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
              <p>
                <span className="font-semibold text-slate-600">Tujuan:</span>{" "}
                <span className="font-bold text-slate-900">{completingTask.target_name}</span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Rencana:</span>{" "}
                <span className="font-mono text-slate-700">
                  {completingTask.volume_liter.toLocaleString("id-ID")} Liter
                </span>
              </p>
              {completingTask.fleet_capacity_liter && (
                <p>
                  <span className="font-semibold text-slate-600">Kapasitas Tangki Armada:</span>{" "}
                  <span className="font-mono font-bold text-slate-800">
                    {completingTask.fleet_capacity_liter.toLocaleString("id-ID")} Liter
                  </span>
                </p>
              )}
            </div>

            {completionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{completionError}</span>
              </div>
            )}

            <form onSubmit={handleCompleteSubmit} className="space-y-4">
              {/* Volume Aktual */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Volume Air Aktual Terdistribusi <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    placeholder="Contoh: 5000"
                    value={actualVolume}
                    onChange={(e) => setActualVolume(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 pr-12"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    Liter
                  </span>
                </div>
                {completingTask.fleet_capacity_liter && Number(actualVolume) > completingTask.fleet_capacity_liter ? (
                  <p className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 flex items-center gap-1.5 mt-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>Volume melebihi kapasitas 1 tangki armada ({completingTask.fleet_capacity_liter.toLocaleString("id-ID")} L) — dihitung sebagai pengiriman bertahap (multi-ritase).</span>
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-1">
                    * Masukkan jumlah liter air bersih yang berhasil disalurkan ke tandon warga.
                  </p>
                )}
              </div>

              {/* Catatan Serah Terima / Lapangan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Catatan Serah Terima (Opsional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Contoh: Diserahkan kepada Pak RT 03, pengisian 2 tandon umum lancar."
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCompletingTask(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50"
                >
                  {isUpdating ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Konfirmasi Selesai</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
