"use client";

import { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  ArrowLeft,
  Building2,
  Phone,
  User,
  MapPin,
  AlertTriangle,
  RefreshCw,
  Droplets,
  Check,
} from "lucide-react";
import type {
  WaterDischargeCondition,
  City,
} from "@/types/database";
import { WATER_DISCHARGE_CONDITIONS } from "@/types/database";

interface CreateReportFormProps {
  role: "superadmin" | "admin" | "officer";
  currentCityId?: string | null;
  currentCityName?: string | null;
}

export function CreateReportForm({
  role,
  currentCityId,
  currentCityName,
}: CreateReportFormProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  // Form states
  const [cityId, setCityId] = useState<string>(currentCityId || "");
  const [reporterName, setReporterName] = useState<string>("");
  const [reporterPhone, setReporterPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [waterDischargeCondition, setWaterDischargeCondition] =
    useState<WaterDischargeCondition>("sedang");
  const [description, setDescription] = useState<string>("");

  // Daftar kota untuk Superadmin
  const [cities, setCities] = useState<City[]>([]);
  const [loadingCities, setLoadingCities] = useState(isSuperadmin);

  // Status submission
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (isSuperadmin) {
      async function loadCities() {
        try {
          const res = await fetch("/api/superadmin/cities");
          const data = await res.json();
          if (res.ok && data.cities) {
            const active = data.cities.filter(
              (c: City) => c.is_active && !c.deleted_at
            );
            setCities(active);
            if (active.length > 0 && !cityId) {
              setCityId(active[0].id);
            }
          }
        } catch (err) {
          console.error("Gagal memuat kota:", err);
        } finally {
          setLoadingCities(false);
        }
      }
      loadCities();
    }
  }, [isSuperadmin, cityId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSuperadmin && !cityId) {
      setError("Wilayah kota wajib dipilih.");
      return;
    }

    if (!reporterName.trim()) {
      setError("Nama pelapor wajib diisi.");
      return;
    }

    if (!reporterPhone.trim()) {
      setError("Nomor telepon pelapor wajib diisi.");
      return;
    }

    const cleanAddress = address.trim();
    if (!cleanAddress || cleanAddress.length < 3) {
      setError("Alamat lengkap lokasi aduan wajib diisi minimal 3 karakter.");
      return;
    }

    if (!waterDischargeCondition) {
      setError("Kondisi debit air wajib dipilih (kecil, sedang, atau besar).");
      return;
    }

    startTransition(async () => {
      try {
        const payload: Record<string, unknown> = {
          city_id: isSuperadmin ? cityId : undefined,
          reporter_name: reporterName.trim(),
          reporter_phone: reporterPhone.trim(),
          address: cleanAddress,
          water_discharge_condition: waterDischargeCondition,
          description: description.trim() || null,
        };

        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal mencatat laporan aduan.");
        }

        router.push(`${basePath}/reports`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12">
      {/* Tombol Kembali & Header */}
      <div>
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 transition mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Catat Laporan Aduan Baru
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Input aduan warga terkait kondisi debit air kekeringan (Mode Pengujian)
              {currentCityName && !isSuperadmin ? ` • Wilayah ${currentCityName}` : ""}
            </p>
          </div>
        </div>
      </div>

      {/* Banner Error */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold">Gagal Menyimpan Laporan</h4>
            <p className="text-xs mt-0.5 text-rose-600">{error}</p>
          </div>
        </div>
      )}

      {/* Form Pencatatan */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-5">
          {/* Pilihan Wilayah Kota (Hanya Superadmin) */}
          {isSuperadmin && (
            <div>
              <label
                htmlFor="citySelect"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Wilayah Kota Penugasan <span className="text-rose-500">*</span>
              </label>
              {loadingCities ? (
                <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Memuat daftar kota...</span>
                </div>
              ) : (
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="citySelect"
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    required
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="" disabled>
                      -- Pilih Kota Tujuan Laporan --
                    </option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.province})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Nama Pelapor */}
          <div>
            <label
              htmlFor="reporterName"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Nama Pelapor <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reporterName"
                type="text"
                required
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Nomor Telepon Pelapor */}
          <div>
            <label
              htmlFor="reporterPhone"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Nomor Telepon <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="reporterPhone"
                type="tel"
                required
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                placeholder="Contoh: 08123456789"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>

          {/* Alamat Lengkap */}
          <div>
            <label
              htmlFor="reportAddress"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Alamat Lengkap Lokasi Aduan <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
              <textarea
                id="reportAddress"
                rows={3}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Tuliskan nama jalan, RT/RW, nomor rumah, dan kelurahan/desa..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Kondisi Debit Air yang Keluar (Radio Cards) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Kondisi Debit Air yang Keluar <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {WATER_DISCHARGE_CONDITIONS.map((cond) => {
                const isSelected = waterDischargeCondition === cond.value;
                return (
                  <button
                    key={cond.value}
                    type="button"
                    onClick={() => setWaterDischargeCondition(cond.value)}
                    className={`p-3.5 rounded-xl border text-left transition-all relative flex flex-col justify-between ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20 shadow-xs"
                        : "border-slate-200 bg-white hover:bg-slate-50/80"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${cond.badgeClass}`}
                        >
                          <Droplets className="w-3 h-3" />
                          {cond.label}
                        </span>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 pt-1 leading-relaxed">
                        {cond.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deskripsi Laporan (Opsional) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="reportDescription"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Deskripsi Laporan
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                Sifatnya opsional
              </span>
            </div>
            <textarea
              id="reportDescription"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Catatan tambahan atau keluhan warga terkait situasi kebutuhan air (opsional)..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3">
          <Link
            href={`${basePath}/reports`}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50 shadow-xs"
          >
            {isPending ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Menyimpan Laporan...</span>
              </>
            ) : (
              <span>Simpan Laporan</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
