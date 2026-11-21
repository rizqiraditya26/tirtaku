"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  UserPlus,
  ShieldCheck,
  UserCheck,
  Truck,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Info,
  CheckCircle2,
} from "lucide-react";
import type { City } from "@/types/database";
import { ROLE_LABELS } from "@/types/database";

export function SuperadminCreateUserForm() {
  const router = useRouter();

  const [cities, setCities] = useState<City[]>([]);
  const [isLoadingCities, setIsLoadingCities] = useState(true);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    city_id: "",
    role: "admin" as "admin" | "officer" | "driver",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function fetchCities() {
      try {
        const res = await fetch("/api/superadmin/cities", { cache: "no-store" });
        const data = await res.json();
        if (!ignore && data.cities) {
          const activeCities = (data.cities as City[]).filter(
            (c) => c.is_active && !c.deleted_at
          );
          setCities(activeCities);
          if (activeCities.length > 0) {
            setForm((prev) => ({ ...prev, city_id: activeCities[0].id }));
          }
        }
      } catch {
        // Fallback
      } finally {
        if (!ignore) {
          setIsLoadingCities(false);
        }
      }
    }
    fetchCities();
    return () => {
      ignore = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/superadmin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat akun pengguna.");
      }

      setSuccessMessage(
        `Akun ${form.full_name} (${ROLE_LABELS[form.role]}) berhasil dibuat. Mengalihkan...`
      );

      setTimeout(() => {
        router.push("/superadmin/users");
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
          href="/superadmin/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-amber-600 transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Manajemen Pengguna</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Tambah Pengguna Operasional
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Daftarkan akun Administrator, Petugas, atau Pengemudi di seluruh wilayah kota terdaftar.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 self-start sm:self-auto">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
            Tingkat Nasional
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
              Pilih Role Akun <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label
                className={`flex flex-col items-center justify-center p-3.5 rounded-xl border text-center cursor-pointer transition-all ${
                  form.role === "admin"
                    ? "border-purple-500 bg-purple-50/60 ring-1 ring-purple-500 text-purple-900"
                    : "border-slate-200 hover:bg-slate-50 text-gray-700"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="admin"
                  checked={form.role === "admin"}
                  onChange={() => setForm({ ...form, role: "admin" })}
                  className="sr-only"
                />
                <ShieldCheck className="w-5 h-5 mb-1.5 text-purple-600" />
                <span className="text-xs font-bold">Admin</span>
                <span className="text-[10px] text-gray-500">Pimpinan Kota</span>
              </label>

              <label
                className={`flex flex-col items-center justify-center p-3.5 rounded-xl border text-center cursor-pointer transition-all ${
                  form.role === "officer"
                    ? "border-blue-500 bg-blue-50/60 ring-1 ring-blue-500 text-blue-900"
                    : "border-slate-200 hover:bg-slate-50 text-gray-700"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="officer"
                  checked={form.role === "officer"}
                  onChange={() => setForm({ ...form, role: "officer" })}
                  className="sr-only"
                />
                <UserCheck className="w-5 h-5 mb-1.5 text-blue-600" />
                <span className="text-xs font-bold">Petugas</span>
                <span className="text-[10px] text-gray-500">Operasional</span>
              </label>

              <label
                className={`flex flex-col items-center justify-center p-3.5 rounded-xl border text-center cursor-pointer transition-all ${
                  form.role === "driver"
                    ? "border-amber-500 bg-amber-50/60 ring-1 ring-amber-500 text-amber-900"
                    : "border-slate-200 hover:bg-slate-50 text-gray-700"
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value="driver"
                  checked={form.role === "driver"}
                  onChange={() => setForm({ ...form, role: "driver" })}
                  className="sr-only"
                />
                <Truck className="w-5 h-5 mb-1.5 text-amber-600" />
                <span className="text-xs font-bold">Pengemudi</span>
                <span className="text-[10px] text-gray-500">Sopir Tangki</span>
              </label>
            </div>
          </div>

          {/* 2. Informasi Akun */}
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
                placeholder="cth. Ir. Budi Wicaksono"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Email Akun <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="pengguna@tirtaku.id"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Password Awal <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-10 pl-3.5 pr-10 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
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
                Nomor Telepon <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="cth. 081234567890"
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Wilayah Kota Penugasan <span className="text-rose-500">*</span>
              </label>
              <select
                required
                disabled={isLoadingCities}
                value={form.city_id}
                onChange={(e) => setForm({ ...form, city_id: e.target.value })}
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 cursor-pointer disabled:opacity-50"
              >
                <option value="">Pilih Kota Aktif...</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.province ? `(${c.province})` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3.5 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Kewenangan Role {ROLE_LABELS[form.role]}</span>
            </p>
            <p className="text-amber-800 text-[11px] leading-relaxed">
              {form.role === "admin" &&
                "Administrator berwenang mengelola petugas, pengemudi, armada, dan seluruh data operasional di kota yang ditugaskan."}
              {form.role === "officer" &&
                "Petugas berwenang mencatat dan memverifikasi sumber air, laporan kekeringan, serta membuat penugasan distribusi."}
              {form.role === "driver" &&
                "Pengemudi bertugas mengantar air bersih dan melaporkan progres distribusi melalui aplikasi mobile/lapangan."}
            </p>
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <Link
              href="/superadmin/users"
              className="px-4 py-2.5 text-xs font-semibold text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors shadow-sm disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Akun...</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 text-amber-400" />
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
