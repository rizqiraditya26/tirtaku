"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Pencil,
  ShieldCheck,
  UserCheck,
  Truck,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import type { City, UserListItem } from "@/types/database";

interface SuperadminEditUserFormProps {
  userId: string;
}

export function SuperadminEditUserForm({ userId }: SuperadminEditUserFormProps) {
  const router = useRouter();

  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [cities, setCities] = useState<City[]>([]);
  const [targetUser, setTargetUser] = useState<UserListItem | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    city_id: "",
    role: "admin" as "admin" | "officer" | "driver",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function fetchUserDetail() {
      setIsLoadingUser(true);
      setLoadError(null);
      try {
        const res = await fetch(`/api/superadmin/users/${userId}`, { cache: "no-store" });
        const data = await res.json();

        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data pengguna.");
        }

        const user = data.user;
        const activeCities = ((data.cities || []) as City[]).filter(
          (c) => c.is_active && !c.deleted_at
        );

        setTargetUser(user);
        setCities(activeCities);
        setForm({
          full_name: user.full_name || "",
          email: user.email || "",
          phone: user.phone || "",
          city_id: user.city_id || "",
          role: (user.role === "superadmin" ? "admin" : user.role) as "admin" | "officer" | "driver",
        });
      } catch (err: unknown) {
        if (ignore) return;
        const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data.";
        setLoadError(msg);
      } finally {
        if (!ignore) {
          setIsLoadingUser(false);
        }
      }
    }

    fetchUserDetail();

    return () => {
      ignore = true;
    };
  }, [userId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch(`/api/superadmin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui data pengguna.");
      }

      setSuccessMessage(`Data pengguna ${form.full_name} berhasil diperbarui. Mengalihkan...`);

      setTimeout(() => {
        router.push("/superadmin/users");
        router.refresh();
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui pengguna.";
      setError(msg);
      setIsSubmitting(false);
    }
  }

  if (isLoadingUser) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500 font-medium">Memuat data pengguna operasional...</p>
      </div>
    );
  }

  if (loadError || !targetUser) {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-white rounded-2xl border border-slate-200 shadow-2xs text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 mx-auto flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-gray-900">Tidak Dapat Mengedit Pengguna</h2>
          <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
            {loadError || "Data pengguna tidak ditemukan atau Anda tidak memiliki akses untuk mengeditnya."}
          </p>
        </div>
        <Link
          href="/superadmin/users"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Manajemen Pengguna</span>
        </Link>
      </div>
    );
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
              Edit Pengguna Operasional
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Perbarui profil, role, atau pindahkan penugasan wilayah untuk akun {targetUser.full_name || targetUser.email}.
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

          {/* Role Selection */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-2">
              Role Pengguna <span className="text-rose-500">*</span>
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

          {/* Form Fields */}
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
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Perubahan email akan disinkronkan langsung ke akun login Supabase Auth.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Nomor Telepon
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Wilayah Kota Penugasan <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={form.city_id}
                onChange={(e) => setForm({ ...form, city_id: e.target.value })}
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 cursor-pointer"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.province ? `(${c.province})` : ""}
                  </option>
                ))}
              </select>
            </div>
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
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors shadow-sm disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Pencil className="w-4 h-4" />
                  <span>Simpan Perubahan</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
