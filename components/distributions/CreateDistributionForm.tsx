"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Truck,
  AlertTriangle,
  RefreshCw,
  MapPin,
  Flame,
} from "lucide-react";
import type { City } from "@/types/database";

interface CreateDistributionFormProps {
  role: "superadmin" | "admin" | "officer";
  currentCityId?: string | null;
  currentCityName?: string | null;
}

interface AvailableDriver {
  id: string;
  full_name: string;
  phone: string | null;
  city_id: string;
  is_busy?: boolean;
}

interface AvailableFleet {
  id: string;
  plate_number: string;
  capacity_liter: number;
  city_id: string;
  owner_institution: string | null;
  is_busy?: boolean;
}

interface AvailableWaterSource {
  id: string;
  name: string;
  city_id: string;
  status: string;
}

interface AvailableReport {
  id: string;
  reporter_name: string;
  address: string;
  city_id: string;
}

interface DroughtPredictionOption {
  id: string;
  village_name: string;
  district_name: string | null;
  latitude: number;
  longitude: number;
  probability_7d: number;
  risk_level: string;
  city_id: string;
}

export function CreateDistributionForm({
  role,
  currentCityId,
}: CreateDistributionFormProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  // Form states
  const [cityId, setCityId] = useState<string>(currentCityId || "");
  const [selectedPredictionId, setSelectedPredictionId] = useState<string>("");
  const [targetName, setTargetName] = useState("");
  const [targetAddress, setTargetAddress] = useState("");
  const [volumeLiter, setVolumeLiter] = useState("5000");
  const [driverId, setDriverId] = useState("");
  const [fleetId, setFleetId] = useState("");
  const [waterSourceId, setWaterSourceId] = useState("");
  const [reportId, setReportId] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [notes, setNotes] = useState("");

  // Data options
  const [cities, setCities] = useState<City[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);
  const [availableFleets, setAvailableFleets] = useState<AvailableFleet[]>([]);
  const [availableWaterSources, setAvailableWaterSources] = useState<AvailableWaterSource[]>([]);
  const [availableReports, setAvailableReports] = useState<AvailableReport[]>([]);
  const [droughtPredictions, setDroughtPredictions] = useState<DroughtPredictionOption[]>([]);

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, startSubmitTransition] = useTransition();

  // Reset semua field input rute distribusi
  function resetForm() {
    setSelectedPredictionId("");
    setTargetName("");
    setTargetAddress("");
    setVolumeLiter("5000");
    setDriverId("");
    setFleetId("");
    setWaterSourceId("");
    setReportId("");
    setLatitude("");
    setLongitude("");
    setNotes("");
    setError(null);
  }

  // Handler Batal: bersihkan input dan kembali ke daftar
  function handleCancel() {
    resetForm();
    router.push(`${basePath}/distributions`);
  }

  // Load available options from API
  useEffect(() => {
    let ignore = false;

    async function loadOptions() {
      try {
        setLoadingOptions(true);
        setError(null);

        const params = new URLSearchParams();
        if (isSuperadmin && cityId) {
          params.set("city_id", cityId);
        }

        const res = await fetch(`/api/distributions?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat opsi entitas distribusi.");
        }

        if (data.cities) {
          setCities(data.cities);
          if (data.cities.length > 0 && !cityId) {
            setCityId(data.cities[0].id);
          }
        }
        if (data.availableDrivers) setAvailableDrivers(data.availableDrivers);
        if (data.availableFleets) setAvailableFleets(data.availableFleets);
        if (data.availableWaterSources) setAvailableWaterSources(data.availableWaterSources);
        if (data.availableReports) setAvailableReports(data.availableReports);
        if (data.droughtPredictions) setDroughtPredictions(data.droughtPredictions);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load opsi distribusi:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoadingOptions(false);
        }
      }
    }

    loadOptions();
    return () => {
      ignore = true;
    };
  }, [cityId, isSuperadmin]);

  // Handler saat memilih wilayah dari dropdown prediksi kekeringan (Points 1 & 2)
  function handleSelectPrediction(predId: string) {
    setSelectedPredictionId(predId);
    if (!predId) {
      setTargetName("");
      setTargetAddress("");
      setLatitude("");
      setLongitude("");
      return;
    }

    const selected = droughtPredictions.find((p) => p.id === predId);
    if (!selected) return;

    // 1. Nama Lokasi
    const locName = selected.district_name
      ? `${selected.village_name}, Kec. ${selected.district_name}`
      : selected.village_name;
    setTargetName(locName);

    // 2. Alamat Lengkap Otomatis
    const addr = selected.district_name
      ? `Kel. ${selected.village_name}, Kec. ${selected.district_name}`
      : `Kel. ${selected.village_name}`;
    setTargetAddress(addr);

    // 3. Koordinat Latitude & Longitude Otomatis
    setLatitude(selected.latitude !== null && selected.latitude !== undefined ? selected.latitude.toString() : "");
    setLongitude(selected.longitude !== null && selected.longitude !== undefined ? selected.longitude.toString() : "");
  }

  // Submit Handler
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanTarget = targetName.trim();
    if (!cleanTarget || cleanTarget.length < 3) {
      setError("Silakan pilih Nama Lokasi / Warga Tujuan dari daftar dropdown.");
      return;
    }

    const volNum = Number(volumeLiter);
    if (isNaN(volNum) || volNum <= 0) {
      setError("Volume rencana distribusi air wajib berupa angka positif lebih dari 0 liter.");
      return;
    }

    if (!driverId) {
      setError("Pengemudi (Driver) wajib dipilih.");
      return;
    }

    if (!fleetId) {
      setError("Armada tangki air wajib dipilih.");
      return;
    }

    if (!waterSourceId) {
      setError("Sumber air pengambilan wajib dipilih.");
      return;
    }

    if (isSuperadmin && !cityId) {
      setError("Superadmin wajib memilih wilayah kota distribusi.");
      return;
    }

    if ((latitude && !longitude) || (!latitude && longitude)) {
      setError("Koordinat latitude dan longitude harus diisi berpasangan.");
      return;
    }

    startSubmitTransition(async () => {
      try {
        const res = await fetch("/api/distributions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city_id: isSuperadmin ? cityId : undefined,
            target_name: cleanTarget,
            target_address: targetAddress.trim() || null,
            volume_liter: volNum,
            driver_id: driverId,
            fleet_id: fleetId,
            water_source_id: waterSourceId,
            report_id: reportId || null,
            latitude: latitude.trim() ? Number(latitude) : null,
            longitude: longitude.trim() ? Number(longitude) : null,
            notes: notes.trim() || null,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal membuat draft distribusi air.");
        }

        resetForm();
        router.push(`${basePath}/distributions`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  // Filter pilihan sesuai kota
  const filteredDrivers = isSuperadmin && cityId
    ? availableDrivers.filter((d) => d.city_id === cityId)
    : availableDrivers;

  const filteredFleets = isSuperadmin && cityId
    ? availableFleets.filter((f) => f.city_id === cityId)
    : availableFleets;

  const filteredSources = isSuperadmin && cityId
    ? availableWaterSources.filter((s) => s.city_id === cityId)
    : availableWaterSources;

  const filteredReports = isSuperadmin && cityId
    ? availableReports.filter((r) => r.city_id === cityId)
    : availableReports;

  // Selected fleet info
  const selectedFleet = filteredFleets.find((f) => f.id === fleetId);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Tombol Kembali & Judul Halaman */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleCancel}
          className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition shadow-2xs"
          title="Kembali ke Daftar Distribusi"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Buat Rute Distribusi Air Bersih
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Penetapan lokasi target tujuan dan alokasi sumber daya (status awal: Menunggu Verifikasi)
          </p>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <h4 className="font-bold">Gagal Menyimpan Rute</h4>
            <p className="text-xs text-rose-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Formulir Utama */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Card 1: Informasi Wilayah & Target Tujuan */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <MapPin className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Lokasi &amp; Target Tujuan Distribusi
            </h2>
          </div>

          {/* Wilayah Kota (Superadmin) */}
          {isSuperadmin && (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Wilayah Kota Operasional <span className="text-rose-500">*</span>
              </label>
              <select
                value={cityId}
                onChange={(e) => {
                  setCityId(e.target.value);
                  resetForm();
                }}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="" disabled>-- Pilih Kota --</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.province})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dropdown Wilayah dari Peta Prediksi Kekeringan (Point 1 & 2) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Nama Lokasi / Warga Tujuan <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] font-medium text-blue-600 flex items-center gap-1">
                <Flame className="w-3 h-3 text-rose-500" />
                <span>Urutan risiko tertinggi di atas</span>
              </span>
            </div>
            <select
              value={selectedPredictionId}
              onChange={(e) => handleSelectPrediction(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white font-medium text-slate-800"
            >
              <option value="">-- Pilih Nama Lokasi / Warga Tujuan --</option>
              {droughtPredictions.map((pred) => (
                <option key={pred.id} value={pred.id}>
                  {pred.village_name}
                  {pred.district_name ? `, Kec. ${pred.district_name}` : ""} — Peluang: {Math.round(pred.probability_7d)}% ({pred.risk_level.toUpperCase()})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              * Memilih wilayah akan otomatis mengisi alamat lengkap dan koordinat GPS berdasarkan data peta prediksi kekeringan.
            </p>
          </div>

          {/* Alamat Lengkap */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Alamat Lengkap Lokasi Pengantaran
            </label>
            <textarea
              rows={2}
              placeholder="Contoh: Jl. Menoreh Utara No. 12, Kelurahan Pongangan, Kecamatan Gunungpati"
              value={targetAddress}
              onChange={(e) => setTargetAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Koordinat GPS Otomatis / Opsional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Latitude Target (Otomatis / Opsional)
              </label>
              <input
                type="number"
                step="any"
                placeholder="Contoh: -7.0543"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Longitude Target (Otomatis / Opsional)
              </label>
              <input
                type="number"
                step="any"
                placeholder="Contoh: 110.4321"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Card 2: Pengemudi, Armada Tangki & Sumber Air */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Truck className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Penugasan Pengemudi, Armada &amp; Sumber Air
            </h2>
          </div>

          {/* Volume Rencana Air */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Volume Rencana Penyaluran Air <span className="text-rose-500">*</span>
            </label>
            <div className="relative max-w-sm">
              <input
                type="number"
                min="1"
                step="1"
                required
                placeholder="Contoh: 5000"
                value={volumeLiter}
                onChange={(e) => setVolumeLiter(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 pr-14 text-slate-900"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                Liter
              </span>
            </div>
            {selectedFleet && (
              <div className="mt-1.5 space-y-0.5">
                <p className="text-[11px] text-slate-500">
                  Kapasitas tangki armada ({selectedFleet.plate_number}):{" "}
                  <span className="font-mono font-bold text-slate-800">
                    {selectedFleet.capacity_liter.toLocaleString("id-ID")} Liter
                  </span>
                </p>
                {Number(volumeLiter) > selectedFleet.capacity_liter && (
                  <p className="text-xs text-blue-600">
                    * Kapasitas tangki berada di bawah target volume. Penyaluran dapat diselesaikan melalui pengiriman bertahap (multi-ritase).
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Grid: Pengemudi & Armada Tangki */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Pengemudi (Driver) <span className="text-rose-500">*</span>
              </label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                required
                disabled={loadingOptions}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50"
              >
                <option value="" disabled>-- Pilih Pengemudi --</option>
                {filteredDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} {d.phone ? `(${d.phone})` : ""} {d.is_busy ? "• [Sedang Bertugas]" : "• [Siaga]"}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                * Pengemudi dapat dipilih bersamaan di beberapa draft sebelum dijadwalkan.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Unit Armada Truk Tangki <span className="text-rose-500">*</span>
              </label>
              <select
                value={fleetId}
                onChange={(e) => setFleetId(e.target.value)}
                required
                disabled={loadingOptions}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50"
              >
                <option value="" disabled>-- Pilih Armada Tangki --</option>
                {filteredFleets.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.plate_number} ({f.capacity_liter.toLocaleString("id-ID")} L) {f.is_busy ? "• [Sedang Bertugas]" : "• [Siaga Tersedia]"}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                * Kapasitas tangki diperbolehkan di bawah target realisasi.
              </p>
            </div>
          </div>

          {/* Sumber Air Pengambilan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Sumber Air Pasokan (Aman / Normal) <span className="text-rose-500">*</span>
            </label>
            <select
              value={waterSourceId}
              onChange={(e) => setWaterSourceId(e.target.value)}
              required
              disabled={loadingOptions}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50"
            >
              <option value="" disabled>-- Pilih Titik Ambil Air Bersih --</option>
              {filteredSources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Status: {s.status.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Laporan Terkait (Opsional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Tautkan ke Laporan Aduan Warga (Opsional)
            </label>
            <select
              value={reportId}
              onChange={(e) => setReportId(e.target.value)}
              disabled={loadingOptions}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-50"
            >
              <option value="">-- Tidak ditautkan ke laporan aduan --</option>
              {filteredReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reporter_name} — {r.address}
                </option>
              ))}
            </select>
          </div>

          {/* Catatan Distribusi */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Catatan Khusus Operasional (Opsional)
            </label>
            <textarea
              rows={2}
              placeholder="Contoh: Akses gang sempit, disalurkan ke tandon masjid RT 03"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={handleCancel}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting || loadingOptions}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition shadow-xs disabled:opacity-50"
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Truck className="w-4 h-4" />
            )}
            <span>Simpan Rute (Menunggu Verifikasi)</span>
          </button>
        </div>
      </form>
    </div>
  );
}
