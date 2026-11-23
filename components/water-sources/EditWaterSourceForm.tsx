"use client";

import { useState, useEffect, useTransition, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Waves,
  ArrowLeft,
  MapPin,
  AlertTriangle,
  Droplets,
  RefreshCw,
  Lock,
  Sliders,
} from "lucide-react";
import type {
  WaterSource,
  RawWaterSource,
  WaterSourceMeasurementConfig,
} from "@/types/database";
import { RAW_WATER_SOURCES } from "@/types/database";
import { MeasurementConfigPanel } from "./MeasurementConfigPanel";

interface EditWaterSourceFormProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function EditWaterSourceForm({ id, role }: EditWaterSourceFormProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form states
  const [cityName, setCityName] = useState("");
  const [name, setName] = useState("");
  const [rawWaterSource, setRawWaterSource] = useState<RawWaterSource>("air_permukaan");
  const [capacityLiter, setCapacityLiter] = useState<string>("");
  const [currentVolumeLiter, setCurrentVolumeLiter] = useState<string>("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");

  // Konfigurasi Parameter (Dipusatkan di halaman Edit)
  const [configs, setConfigs] = useState<WaterSourceMeasurementConfig[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const fetchConfigs = useCallback(async () => {
    try {
      const res = await fetch(`/api/water-sources/${id}/measurement-configs`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.configs) {
        setConfigs(data.configs);
      }
    } catch (err) {
      console.error("Gagal memuat konfigurasi parameter:", err);
    }
  }, [id]);

  useEffect(() => {
    async function fetchSource() {
      try {
        setLoading(true);
        setLoadError(null);

        const res = await fetch(`/api/water-sources/${id}`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data sumber air.");
        }

        const ws: WaterSource = data.waterSource;
        const rawVal = (ws.raw_water_source || ws.type || "air_permukaan") as RawWaterSource;
        setName(ws.name || "");
        setRawWaterSource(rawVal);
        setCityName(ws.city_name || "Kota Penugasan");
        setCapacityLiter(
          ws.capacity_liter !== null && ws.capacity_liter !== undefined
            ? String(ws.capacity_liter)
            : ""
        );
        setCurrentVolumeLiter(
          ws.current_volume_liter !== null && ws.current_volume_liter !== undefined
            ? String(ws.current_volume_liter)
            : ""
        );
        setAddress(ws.address || "");
        setLatitude(
          ws.latitude !== null && ws.latitude !== undefined
            ? String(ws.latitude)
            : ""
        );
        setLongitude(
          ws.longitude !== null && ws.longitude !== undefined
            ? String(ws.longitude)
            : ""
        );

        // Muat konfigurasi parameter
        await fetchConfigs();
      } catch (err: unknown) {
        console.error("Gagal memuat data sumber air:", err);
        setLoadError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      } finally {
        setLoading(false);
      }
    }

    fetchSource();
  }, [id, fetchConfigs]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim() || name.trim().length < 3) {
      setError("Nama sumber air wajib diisi minimal 3 karakter.");
      return;
    }

    if (!capacityLiter.trim()) {
      setError("Kapasitas wadah reservoir wajib diisi.");
      return;
    }
    const capNum = Number(capacityLiter);
    if (isNaN(capNum) || capNum <= 0) {
      setError("Kapasitas wadah reservoir harus berupa angka lebih besar dari 0 liter.");
      return;
    }

    if (currentVolumeLiter) {
      const volNum = Number(currentVolumeLiter);
      if (isNaN(volNum) || volNum < 0) {
        setError("Volume air terkini tidak boleh bernilai negatif.");
        return;
      }
      if (volNum > capNum) {
        setError("Volume air terkini tidak boleh melebihi kapasitas wadah reservoir.");
        return;
      }
    }

    const hasLat = latitude.trim() !== "";
    const hasLong = longitude.trim() !== "";
    if (hasLat !== hasLong) {
      setError(
        "Koordinat Latitude dan Longitude harus diisi berpasangan atau keduanya dikosongkan."
      );
      return;
    }

    if (hasLat && hasLong) {
      const latNum = Number(latitude);
      const longNum = Number(longitude);
      if (isNaN(latNum) || latNum < -90 || latNum > 90) {
        setError("Nilai Latitude harus berada di antara -90 dan 90 derajat.");
        return;
      }
      if (isNaN(longNum) || longNum < -180 || longNum > 180) {
        setError("Nilai Longitude harus berada di antara -180 dan 180 derajat.");
        return;
      }
    }

    startTransition(async () => {
      try {
        const payload: Record<string, unknown> = {
          name: name.trim(),
          raw_water_source: rawWaterSource,
          capacity_liter: capNum,
          current_volume_liter: currentVolumeLiter ? Number(currentVolumeLiter) : null,
          address: address.trim() || null,
          latitude: latitude.trim() ? Number(latitude) : null,
          longitude: longitude.trim() ? Number(longitude) : null,
        };

        const res = await fetch(`/api/water-sources/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui data sumber air.");
        }

        router.push(`${basePath}/water-sources`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto p-12 text-center text-slate-400 space-y-3">
        <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
        <p className="text-sm font-medium">Memuat formulir edit sumber air...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Gagal Memuat Sumber Air
        </h2>
        <p className="text-sm text-slate-500">{loadError}</p>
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
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Breadcrumb & Tombol Kembali */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link
          href={`${basePath}/water-sources`}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Sumber Air</span>
        </Link>
      </div>

      {/* Header Formulir */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
            <Waves className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Edit Data Sumber Air
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Perbarui identitas fisik, kapasitas, alamat, koordinat, dan konfigurasi parameter pengukuran
            </p>
          </div>
        </div>
      </div>

      {/* Formulir Data Sumber Air */}
      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-2xs space-y-6"
      >
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">Kesalahan Formulir:</p>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Bagian 1: Wilayah Kota (Terkunci Sesuai Constraint DB) */}
        <div className="space-y-2 border-b border-slate-100 pb-5">
          <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
            Wilayah Operasional Kota
          </label>
          <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-sm font-medium">
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            <span>{cityName}</span>
            <span className="text-xs text-slate-400 ml-auto">
              (Wilayah kota tidak dapat diubah setelah dibuat)
            </span>
          </div>
        </div>

        {/* Bagian 2: Informasi Dasar */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Droplets className="w-4 h-4 text-blue-600" />
            <span>Identitas Sumber Air</span>
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Nama Sumber Air <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Asal Air Baku */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Asal Air Baku <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {RAW_WATER_SOURCES.map((s) => {
                const isSelected = rawWaterSource === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => setRawWaterSource(s.value)}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/50 shadow-2xs"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="raw_water_source"
                      checked={isSelected}
                      onChange={() => setRawWaterSource(s.value)}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {s.label}
                      </span>
                      <span className="text-[11px] text-slate-500 mt-0.5 block">
                        {s.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bagian 3: Kapasitas & Volume Wadah Reservoir */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Droplets className="w-4 h-4 text-cyan-600" />
            <span>Kapasitas dan Volume Air Wadah Reservoir</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Kapasitas Maksimum (Liter) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={capacityLiter}
                onChange={(e) => setCapacityLiter(e.target.value)}
                placeholder="Misal: 100000"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Volume Air Terkini (Liter)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={currentVolumeLiter}
                onChange={(e) => setCurrentVolumeLiter(e.target.value)}
                placeholder="Misal: 75000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Bagian 4: Lokasi & Koordinat */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>Lokasi Geografis &amp; Alamat</span>
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Alamat Lengkap / Petunjuk Lokasi
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Latitude (Garis Lintang)
              </label>
              <input
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Longitude (Garis Bujur)
              </label>
              <input
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Tombol Aksi */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <Link
            href={`${basePath}/water-sources`}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={isPending}
            className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2 shadow-xs"
          >
            {isPending && <RefreshCw className="w-4 h-4 animate-spin" />}
            <span>Simpan Perubahan</span>
          </button>
        </div>
      </form>

      {/* Bagian 5: Konfigurasi Parameter Terpusat di Halaman Edit */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-5 h-5 text-indigo-600" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Konfigurasi Parameter &amp; Ambang Batas Pengukuran
            </h2>
            <p className="text-xs text-slate-500">
              Pusat pengelolaan parameter pengukuran, unit satuan, serta ambang batas waspada dan kritis
            </p>
          </div>
        </div>

        <MeasurementConfigPanel
          waterSourceId={id}
          waterSourceName={name}
          rawWaterSource={rawWaterSource}
          initialConfigs={configs}
          onConfigsUpdated={fetchConfigs}
          canManage={true}
        />
      </div>
    </div>
  );
}
