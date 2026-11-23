"use client";

import { useState, useEffect, useTransition, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Waves,
  ArrowLeft,
  Building2,
  MapPin,
  AlertTriangle,
  Clock,
  Droplets,
  RefreshCw,
  Lock,
  Sliders,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type {
  RawWaterSource,
  City,
  MeasurementParameter,
  MeasurementUnit,
} from "@/types/database";
import {
  RAW_WATER_SOURCES,
  PARAMETER_UNITS,
  MEASUREMENT_PARAMETERS_INFO,
  MEASUREMENT_UNITS_LABEL,
} from "@/types/database";

interface CreateWaterSourceFormProps {
  role: "superadmin" | "admin" | "officer";
  currentCityId?: string | null;
  currentCityName?: string | null;
}

export function CreateWaterSourceForm({
  role,
  currentCityId,
  currentCityName,
}: CreateWaterSourceFormProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  // State form
  const [cityId, setCityId] = useState<string>(currentCityId || "");
  const [name, setName] = useState("");
  const [rawWaterSource, setRawWaterSource] = useState<RawWaterSource>("air_permukaan");
  const [capacityLiter, setCapacityLiter] = useState<string>("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");

  // Parameter & Pengukuran Terkini (Fokus pada Ketinggian Muka Air / TMA - Sensor JSN-SR04T)
  const selectedParam: MeasurementParameter = "water_level";
  const [selectedUnit, setSelectedUnit] = useState<MeasurementUnit>("cm");
  const [currentValue, setCurrentValue] = useState<string>("");

  // Ambang Batas Opsional
  const [showThresholds, setShowThresholds] = useState(false);
  const [warningThreshold, setWarningThreshold] = useState<string>("");
  const [criticalThreshold, setCriticalThreshold] = useState<string>("");

  function handleRawWaterSourceChange(newSource: RawWaterSource) {
    setRawWaterSource(newSource);
  }

  // Daftar kota untuk Superadmin
  const [cities, setCities] = useState<City[]>([]);
  const [loadingCities, setLoadingCities] = useState(isSuperadmin);

  // Status submission
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Fungsi pengosongan data formulir setelah simpan atau batal
  const resetForm = useCallback(() => {
    setName("");
    setRawWaterSource("air_permukaan");
    setCapacityLiter("");
    setAddress("");
    setLatitude("");
    setLongitude("");
    setSelectedUnit("cm");
    setCurrentValue("");
    setShowThresholds(false);
    setWarningThreshold("");
    setCriticalThreshold("");
    setError(null);
  }, []);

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

    // Validasi dasar
    if (!name.trim() || name.trim().length < 3) {
      setError("Nama sumber air wajib diisi minimal 3 karakter.");
      return;
    }

    if (isSuperadmin && !cityId) {
      setError("Superadmin wajib memilih wilayah kota operasional.");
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

    if (currentValue) {
      const valNum = Number(currentValue);
      if (isNaN(valNum) || valNum < 0) {
        setError("Nilai data pengukuran saat ini tidak boleh bernilai negatif.");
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
          address: address.trim() || null,
          latitude: latitude.trim() ? Number(latitude) : null,
          longitude: longitude.trim() ? Number(longitude) : null,
          initial_parameter: selectedParam,
          initial_unit: selectedUnit,
          initial_value: currentValue.trim() ? Number(currentValue) : null,
          warning_threshold: warningThreshold.trim() ? Number(warningThreshold) : null,
          critical_threshold: criticalThreshold.trim() ? Number(criticalThreshold) : null,
        };

        if (isSuperadmin) {
          payload.city_id = cityId;
        }

        const res = await fetch("/api/water-sources", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyimpan sumber air baru.");
        }

        resetForm();
        router.push(`${basePath}/water-sources`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  const currentParamInfo = MEASUREMENT_PARAMETERS_INFO[selectedParam];
  const currentUnits = PARAMETER_UNITS[selectedParam] || [];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Breadcrumb & Tombol Kembali */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <button
          type="button"
          onClick={() => {
            resetForm();
            router.push(`${basePath}/water-sources`);
          }}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Sumber Air</span>
        </button>
      </div>

      {/* Header Formulir */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
            <Waves className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Pendaftaran Sumber Air Baru
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Daftarkan titik sumber daya air dengan parameter dan data pengukuran spesifik
            </p>
          </div>
        </div>
      </div>

      {/* Alert Informasi Status Awal */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/80 text-amber-900 text-xs sm:text-sm flex items-start gap-3 shadow-2xs">
        <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Ketentuan Verifikasi Awal:</p>
          <p className="text-xs text-amber-800 leading-relaxed">
            Sumber air baru yang didaftarkan akan berstatus verifikasi{" "}
            <strong>Menunggu Verifikasi</strong>. Setelah data pengukuran dicek lapangan,
            petugas dapat memverifikasi kelayakannya langsung dengan satu klik.
          </p>
        </div>
      </div>

      {/* Formulir */}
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

        {/* Bagian 1: Wilayah Kota */}
        <div className="space-y-2 border-b border-slate-100 pb-5">
          <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
            Wilayah Operasional Kota <span className="text-rose-500">*</span>
          </label>
          {isSuperadmin ? (
            loadingCities ? (
              <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Memuat daftar kota aktif...</span>
              </div>
            ) : (
              <div className="relative">
                <select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  required
                  className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.province ? `(${c.province})` : ""}
                    </option>
                  ))}
                </select>
                <Building2 className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            )
          ) : (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-sm font-medium">
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{currentCityName || "Kota Penugasan Anda"}</span>
              <span className="text-xs text-slate-400 ml-auto">
                (Otomatis sesuai wilayah akun)
              </span>
            </div>
          )}
        </div>

        {/* Bagian 2: Informasi Dasar & Asal Air Baku */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 flex items-start gap-3">
            <Droplets className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-bold text-blue-900 block">
                Fasilitas Pasokan Air: Bak Penampungan / Reservoir Air Bersih
              </span>
              <span className="text-[11px] text-blue-700 leading-relaxed block mt-0.5">
                Seluruh titik pasokan armada truk tangki diseragamkan sebagai fasilitas reservoir air bersih (stasiun pengisian / hidran PDAM Tirta Moedal).
              </span>
            </div>
          </div>

          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Droplets className="w-4 h-4 text-blue-600" />
            <span>Identitas Fasilitas Reservoir</span>
          </h3>

          {/* Nama */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Nama Fasilitas / Stasiun Pengisian <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Reservoir PDAM IPA Kaligarang, Hidran Moedal"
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
                    onClick={() => handleRawWaterSourceChange(s.value)}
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
                      onChange={() => handleRawWaterSourceChange(s.value)}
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

          {/* Kapasitas Wadah Reservoir (Liter) */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Kapasitas Wadah Reservoir (Liter) <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min="1"
              step="any"
              value={capacityLiter}
              onChange={(e) => setCapacityLiter(e.target.value)}
              placeholder="Contoh: 100000"
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
            />
            <span className="text-[11px] text-slate-400 block">
              Total daya tampung fisik bak reservoir air bersih.
            </span>
          </div>
        </div>

        {/* Bagian 3: Parameter & Data Pengukuran Saat Ini */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-600" />
              <span>Parameter &amp; Data Pengukuran Awal</span>
            </h3>
            <span className="text-xs text-slate-400">
              Sensor JSN-SR04T / Manual Peilschaal
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Parameter Pengukuran Tunggal */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Parameter Pengukuran Utama
              </label>
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-800 flex items-center justify-between">
                <span>{currentParamInfo?.label || "Ketinggian Muka Air (TMA)"}</span>
                <span className="text-[11px] font-mono bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-200">
                  JSN-SR04T
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block">
                {currentParamInfo?.description || "Ketinggian level muka air dari dasar bak penampungan"}
              </span>
            </div>

            {/* Pilihan Satuan */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Satuan Pengukuran
              </label>
              {currentUnits.length > 1 ? (
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(e.target.value as MeasurementUnit)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {currentUnits.map((u) => (
                    <option key={u} value={u}>
                      {MEASUREMENT_UNITS_LABEL[u] || u}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-800">
                  {MEASUREMENT_UNITS_LABEL[selectedUnit] || selectedUnit}
                </div>
              )}
              <span className="text-[11px] text-slate-400 block">
                Pilih satuan pengukuran (rekomendasi sensor ultrasonik: cm).
              </span>
            </div>
          </div>

          {/* Nilai Data Saat Ini */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Tinggi Muka Air (TMA) Terkini Saat Ini (Opsional)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                step="any"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                placeholder="Masukkan tinggi muka air saat ini (contoh: 150)"
                className="w-full pl-3.5 pr-20 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                {selectedUnit}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 block">
              Bila diisi, data ini langsung dicatat sebagai pembacaan awal ketinggian air reservoir.
            </span>
          </div>

          {/* Ambang Batas (Expandable Toggle) */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowThresholds(!showThresholds)}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 transition"
            >
              <span>{showThresholds ? "Sembunyikan Ambang Batas" : "+ Atur Ambang Batas (Threshold) Sekarang"}</span>
              {showThresholds ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showThresholds && (
              <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <p className="text-[11px] text-slate-600">
                  {currentParamInfo?.directionExplanation}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-amber-700">
                      Ambang Waspada ({selectedUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={warningThreshold}
                      onChange={(e) => setWarningThreshold(e.target.value)}
                      placeholder="Misal: 5.0"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-rose-700">
                      Ambang Kritis ({selectedUnit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={criticalThreshold}
                      onChange={(e) => setCriticalThreshold(e.target.value)}
                      placeholder="Misal: 2.0"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bagian 4: Lokasi & Koordinat */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>Lokasi Geografis &amp; Alamat (Opsional)</span>
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Alamat Lengkap / Petunjuk Lokasi
            </label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Contoh: Jl. Waduk Jatibarang No. 1, Kelurahan Jatirejo, Kec. Gunungpati"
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
                placeholder="Contoh: -7.0326"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <span className="text-[11px] text-slate-400 block">Rentang: -90 s/d 90</span>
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
                placeholder="Contoh: 110.3421"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <span className="text-[11px] text-slate-400 block">Rentang: -180 s/d 180</span>
            </div>
          </div>
        </div>

        {/* Tombol Aksi Formulir */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              resetForm();
              router.push(`${basePath}/water-sources`);
            }}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2 shadow-xs cursor-pointer"
          >
            {isPending && <RefreshCw className="w-4 h-4 animate-spin" />}
            <span>Simpan Sumber Air</span>
          </button>
        </div>
      </form>
    </div>
  );
}
