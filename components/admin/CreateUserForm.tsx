"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  UserPlus,
  UserCheck,
  Truck,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Info,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { ROLE_LABELS } from "@/types/database";

export function CreateUserForm() {
  const router = useRouter();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    role: "officer" as "officer" | "driver",
  });
  const [cityName, setCityName] = useState("Kota Operasional");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Ambil nama kota dari endpoint admin users
  useEffect(() => {
    let ignore = false;
    async function fetchCityInfo() {
      try {
        const res = await fetch("/api/admin/users", { cache: "no-store" });
        const data = await res.json();
        if (!ignore && data.city?.name) {
          setCityName(data.city.name);
        }
      } catch {
        // Fallback default
      }
    }
    fetchCityInfo();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat pengguna baru.");
      }

      setSuccessMessage(
        `Akun ${form.full_name} (${ROLE_LABELS[form.role]}) berhasil dibuat. Mengalihkan...`
      );

      // Tunggu 1 detik agar pengguna sempat melihat notifikasi lalu alihkan
      setTimeout(() => {
        router.push("/admin/users");
        router.refresh();
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat pengguna.";
      setError(msg);
      setIsSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Tombol Kembali & Breadcrumb Navigasi */}
      <div>
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-blue-600 transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Manajemen Pengguna</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Tambah Pengguna Baru
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Daftarkan akun petugas operasional atau pengemudi armada untuk wilayah {cityName}.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 self-start sm:self-auto">
            <MapPin className="w-3.5 h-3.5" />
            {cityName}
          </span>
        </div>
      </div>

      {/* Card Form */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* 1. Pemilihan Role */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2">
              Role Akun Pengguna <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  form.role === "officer"
                    ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="officer"
                  checked={form.role === "officer"}
                  onChange={() => setForm({ ...form, role: "officer" })}
                  className="mt-1 text-blue-600"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                    <UserCheck className="w-4 h-4 text-blue-600" />
                    <span>Petugas (Officer)</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                    Mencatat sumber air, memverifikasi laporan kekeringan, dan membuat penugasan distribusi.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  form.role === "driver"
                    ? "border-amber-500 bg-amber-50/50 ring-1 ring-amber-500"
                    : "border-slate-200 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="driver"
                  checked={form.role === "driver"}
                  onChange={() => setForm({ ...form, role: "driver" })}
                  className="mt-1 text-amber-600"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                    <Truck className="w-4 h-4 text-amber-600" />
                    <span>Pengemudi (Driver)</span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">
                    Menerima tugas pengiriman air, memperbarui progres, dan menyelesaikan penyaluran.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* 2. Informasi Pribadi */}
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="cth. Ahmad Fauzi"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Alamat Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ahmad.fauzi@bpbd.tirtaku.id"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Password Awal Akun <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-10 pl-3.5 pr-10 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Nomor Telepon / WhatsApp <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="cth. 081234567890"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Wilayah Operasional
              </label>
              <div className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>{cityName}</span>
                <span className="text-[11px] text-gray-400 font-normal ml-auto">
                  Terkunci otomatis sesuai wilayah kota akun Anda
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-blue-50/60 rounded-xl border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Akun pengguna yang dibuat akan langsung aktif dan dapat masuk ke aplikasi menggunakan email dan password yang ditetapkan di atas.
            </p>
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <Link
              href="/admin/users"
              className="px-4 py-2.5 text-xs font-semibold text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Akun...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Buat Akun Pengguna</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
