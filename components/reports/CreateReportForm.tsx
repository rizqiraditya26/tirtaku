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
  Info,
} from "lucide-react";
import type {
  DroughtReportSeverity,
  DroughtReportStatus,
  City,
} from "@/types/database";
import { DROUGHT_REPORT_SEVERITIES } from "@/types/database";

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
  const [severity, setSeverity] = useState<DroughtReportSeverity>("sedang");
  const [status, setStatus] = useState<DroughtReportStatus>("menunggu");
  const [description, setDescription] = useState<string>("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");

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
      setError("Superadmin wajib memilih wilayah kota laporan.");
      return;
    }

    const cleanAddress = address.trim();
    if (!cleanAddress || cleanAddress.length < 3) {
      setError("Alamat atau keterangan titik lokasi aduan wajib diisi minimal 3 karakter.");
      return;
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
          city_id: isSuperadmin ? cityId : undefined,
          reporter_name: reporterName.trim() || null,
          reporter_phone: reporterPhone.trim() || null,
          address: cleanAddress,
          severity,
          status,
          description: description.trim() || null,
          latitude: latitude.trim() ? Number(latitude) : null,
          longitude: longitude.trim() ? Number(longitude) : null,
        };

        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal mencatat laporan.");
        }

        router.push(`${basePath}/reports`);
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Breadcrumb Navigasi */}
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-blue-600 font-medium transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Laporan</span>
        </Link>
      </div>

      {/* Header Formulir */}
      <div className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Catat Laporan Kekeringan Baru
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Pencatatan pesan aduan warga yang diterima petugas melalui WhatsApp
            </p>
          </div>
        </div>

        {/* Banner Penjelasan Manual */}
        <div className="mt-3 p-3.5 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-900 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold">Dicatat Manual dari WhatsApp:</p>
            <p className="text-blue-800">
              Formulir ini digunakan petugas untuk mendokumentasikan aduan krisis air yang dikirimkan warga via WhatsApp ke sistem TIRTAKu. Data tidak diterima otomatis dari pihak ketiga.
            </p>
          </div>
        </div>
      </div>

      {/* Formulir Input */}
      <form
        onSubmit={handleSubmit}
        className="bg-white p-6 sm:p-7 rounded-2xl border border-slate-200 shadow-2xs space-y-6"
      >
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Bagian 1: Wilayah Kota */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>Cakupan Wilayah Operasional</span>
          </h3>

          {isSuperadmin ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Wilayah Kota Laporan <span className="text-rose-500">*</span>
              </label>
              {loadingCities ? (
                <div className="p-2.5 text-xs text-slate-400 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Memuat daftar kota...</span>
                </div>
              ) : (
                <select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.province})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-400" />
              <span>
                Wilayah Penugasan: <strong>{currentCityName || "Kota Penugasan"}</strong> (ditetapkan otomatis oleh server)
              </span>
            </div>
          )}
        </div>

        {/* Bagian 2: Kontak Pelapor WhatsApp */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-600" />
            <span>Identitas Pelapor (Opsional)</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Nama Pelapor
              </label>
              <input
                type="text"
                placeholder="Contoh: Bpk. Bambang / Ibu Siti"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-[11px] text-slate-400 block">
                Boleh dikosongkan jika pelapor tidak menyebutkan nama (Anonim).
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Nomor Telepon / WhatsApp</span>
              </label>
              <input
                type="text"
                placeholder="Contoh: 081234567890"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
              <span className="text-[11px] text-slate-400 block">
                Nomor WA pelapor untuk konfirmasi atau koordinasi armada.
              </span>
            </div>
          </div>
        </div>

        {/* Bagian 3: Lokasi & Deskripsi Aduan */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-rose-600" />
            <span>Lokasi dan Isi Aduan</span>
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Alamat Lengkap / Titik Lokasi Kekeringan <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              placeholder="Contoh: RT 03 / RW 02 Kelurahan Sekaran, Kec. Gunungpati (Dekat Balai Warga)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Isi Pesan Aduan / Deskripsi Situasi (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder="Contoh: Sudah 4 hari air sumur kering, warga sekitar 30 KK membutuhkan bantuan suplai truk tangki air bersih untuk kebutuhan masak dan minum."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Koordinat GPS Opsional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Latitude (Opsional)
              </label>
              <input
                type="number"
                step="any"
                placeholder="-7.0500"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Longitude (Opsional)
              </label>
              <input
                type="number"
                step="any"
                placeholder="110.4100"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
          <span className="text-[11px] text-slate-400 block">
            Isi Latitude &amp; Longitude secara berpasangan bila warga membagikan titik lokasi (*share location*).
          </span>
        </div>

        {/* Bagian 4: Tingkat Keparahan & Status Awal */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Klasifikasi Keparahan &amp; Status Awal</span>
          </h3>

          {/* Pilihan Severity */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700">
              Tingkat Keparahan (Severity) <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DROUGHT_REPORT_SEVERITIES.map((sv) => {
                const isSelected = severity === sv.value;
                return (
                  <button
                    key={sv.value}
                    type="button"
                    onClick={() => setSeverity(sv.value)}
                    className={`p-3.5 rounded-xl border text-left transition flex items-start gap-2.5 ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/60 shadow-2xs"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="severity_choice"
                      checked={isSelected}
                      onChange={() => setSeverity(sv.value)}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">
                          {sv.label}
                        </span>
                        <span className={`w-2 h-2 rounded-full ${sv.bgLightClass}`} />
                      </div>
                      <span className="text-[11px] text-slate-500 mt-0.5 block leading-relaxed">
                        {sv.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status Awal Laporan */}
          <div className="space-y-2 pt-2">
            <label className="text-xs font-semibold text-slate-700">
              Status Awal Laporan <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setStatus("menunggu")}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  status === "menunggu"
                    ? "border-amber-500 bg-amber-50/50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="initial_status_choice"
                  checked={status === "menunggu"}
                  onChange={() => setStatus("menunggu")}
                  className="mt-0.5 text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Menunggu Verifikasi
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    Laporan baru dicatat dan menunggu konfirmasi lapangan oleh petugas.
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStatus("diverifikasi")}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  status === "diverifikasi"
                    ? "border-blue-500 bg-blue-50/50"
                    : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <input
                  type="radio"
                  name="initial_status_choice"
                  checked={status === "diverifikasi"}
                  onChange={() => setStatus("diverifikasi")}
                  className="mt-0.5 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">
                    Langsung Diverifikasi
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    Pilih opsi ini jika petugas sudah memvalidasi kebenaran aduan saat mencatat.
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Tombol Aksi */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <Link
            href={`${basePath}/reports`}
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
            <span>Simpan Laporan</span>
          </button>
        </div>
      </form>
    </div>
  );
}
