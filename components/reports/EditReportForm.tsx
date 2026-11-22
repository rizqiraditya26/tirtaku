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
  Lock,
} from "lucide-react";
import type {
  DroughtReport,
  DroughtReportSeverity,
  DroughtReportStatus,
} from "@/types/database";
import {
  DROUGHT_REPORT_SEVERITIES,
  DROUGHT_REPORT_STATUSES,
} from "@/types/database";

interface EditReportFormProps {
  id: string;
  role: "superadmin" | "admin" | "officer";
}

export function EditReportForm({ id, role }: EditReportFormProps) {
  const router = useRouter();
  const isSuperadmin = role === "superadmin";
  const isOfficer = role === "officer";
  const basePath = isSuperadmin ? "/superadmin" : isOfficer ? "/officer" : "/admin";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form states
  const [cityName, setCityName] = useState<string>("");
  const [reporterName, setReporterName] = useState<string>("");
  const [reporterPhone, setReporterPhone] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [severity, setSeverity] = useState<DroughtReportSeverity>("sedang");
  const [status, setStatus] = useState<DroughtReportStatus>("menunggu");
  const [description, setDescription] = useState<string>("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    async function fetchReport() {
      try {
        setLoading(true);
        setLoadError(null);

        const res = await fetch(`/api/reports/${id}`);
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data laporan.");
        }

        const r: DroughtReport = data.report;
        setCityName(r.city_name || "Kota Penugasan");
        setReporterName(r.reporter_name || "");
        setReporterPhone(r.reporter_phone || "");
        setAddress(r.address || "");
        setSeverity(r.severity);
        setStatus(r.status);
        setDescription(r.description || "");
        setLatitude(r.latitude !== null && r.latitude !== undefined ? String(r.latitude) : "");
        setLongitude(r.longitude !== null && r.longitude !== undefined ? String(r.longitude) : "");
      } catch (err: unknown) {
        console.error("Gagal memuat laporan:", err);
        setLoadError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        setLoading(false);
      }
    }

    fetchReport();
  }, [id]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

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
          reporter_name: reporterName.trim() || null,
          reporter_phone: reporterPhone.trim() || null,
          address: cleanAddress,
          severity,
          status,
          description: description.trim() || null,
          latitude: latitude.trim() ? Number(latitude) : null,
          longitude: longitude.trim() ? Number(longitude) : null,
        };

        const res = await fetch(`/api/reports/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui laporan.");
        }

        // Sesuai aturan: setelah dari halaman edit lanjut ke halaman daftar
        router.push(`${basePath}/reports`);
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
        <p className="text-sm font-medium">Memuat data laporan...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-4">
        <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">
          Gagal Memuat Laporan
        </h2>
        <p className="text-sm text-slate-500">{loadError}</p>
        <Link
          href={`${basePath}/reports`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar</span>
        </Link>
      </div>
    );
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
              Edit Laporan Kekeringan
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Perbarui rincian aduan warga, tingkat keparahan, kontak, atau status penanganan
            </p>
          </div>
        </div>
      </div>

      {/* Formulir Edit */}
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

        {/* Bagian 1: Wilayah Kota (Terkunci) */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>Wilayah Kota Operasional</span>
          </h3>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Kota Penugasan
              </label>
              <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                Terkunci Permanen
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                {cityName}
              </span>
              <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-200/70 text-slate-700">
                Kota Terdaftar
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Wilayah kota pada laporan tidak dapat dipindahkan setelah dicatat demi konsistensi data riwayat distribusi air.
            </p>
          </div>
        </div>

        {/* Bagian 2: Kontak Pelapor WhatsApp */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-600" />
            <span>Kontak Pelapor</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Nama Pelapor
              </label>
              <input
                type="text"
                placeholder="Nama pelapor"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Nomor Telepon / WhatsApp</span>
              </label>
              <input
                type="text"
                placeholder="Nomor WA pelapor"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Bagian 3: Lokasi & Deskripsi */}
        <div className="space-y-4 border-b border-slate-100 pb-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-rose-600" />
            <span>Lokasi dan Isi Aduan</span>
          </h3>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Alamat Lengkap / Keterangan Lokasi <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Isi Pesan Aduan / Keterangan Tambahan
            </label>
            <textarea
              rows={3}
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
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Bagian 4: Severity & Status Penanganan */}
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Keparahan dan Status Penanganan</span>
          </h3>

          {/* Severity */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700">
              Tingkat Keparahan (Severity)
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
                      name="severity_choice_edit"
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

          {/* Status Penanganan */}
          <div className="space-y-2 pt-2">
            <label className="text-xs font-semibold text-slate-700">
              Status Penanganan Laporan
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {DROUGHT_REPORT_STATUSES.map((st) => {
                const isSelected = status === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setStatus(st.value)}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2 ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/60 shadow-2xs"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="status_choice_edit"
                      checked={isSelected}
                      onChange={() => setStatus(st.value)}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        {st.label}
                      </span>
                      <span className="text-[10px] text-slate-500 block mt-0.5">
                        {st.description}
                      </span>
                    </div>
                  </button>
                );
              })}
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
            <span>Simpan Perubahan</span>
          </button>
        </div>
      </form>
    </div>
  );
}
