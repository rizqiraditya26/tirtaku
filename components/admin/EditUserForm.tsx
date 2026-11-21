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
  MapPin,
} from "lucide-react";
import type { UserListItem } from "@/types/database";
import { ROLE_LABELS } from "@/types/database";

interface EditUserFormProps {
  userId: string;
}

export function EditUserForm({ userId }: EditUserFormProps) {
  const router = useRouter();

  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
  });
  const [targetUser, setTargetUser] = useState<UserListItem | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function fetchUserDetail() {
      setIsLoadingUser(true);
      setLoadError(null);
      try {
        const res = await fetch(`/api/admin/users/${userId}`, { cache: "no-store" });
        const data = await res.json();

        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data pengguna.");
        }

        const user = data.user;
        setTargetUser(user);
        setForm({
          full_name: user.full_name || "",
          email: user.email || "",
          phone: user.phone || "",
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
      const res = await fetch(`/api/admin/users/${userId}`, {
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
        router.push("/admin/users");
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
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
        <p className="text-sm text-gray-500 font-medium">Memuat data pengguna...</p>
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
          href="/admin/users"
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
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-blue-600 transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Manajemen Pengguna</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Edit Data Pengguna
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Perbarui informasi nama, email, dan nomor telepon akun {targetUser.full_name || targetUser.email}.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 self-start sm:self-auto">
            <MapPin className="w-3.5 h-3.5" />
            {targetUser.city_name || "Kota Semarang"}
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

          {/* Role Pengguna (Read-only) */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Role Pengguna
            </label>
            <div className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              {targetUser.role === "admin" && (
                <div className="w-9 h-9 rounded-xl bg-purple-100 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                </div>
              )}
              {targetUser.role === "officer" && (
                <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                </div>
              )}
              {targetUser.role === "driver" && (
                <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                  <Truck className="w-4 h-4 text-amber-600" />
                </div>
              )}
              <div>
                <p className="text-xs font-bold text-gray-900">
                  {ROLE_LABELS[targetUser.role]}
                </p>
                <p className="text-[11px] text-gray-500">
                  Role akun pengguna telah ditetapkan dan tidak dapat diubah.
                </p>
              </div>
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
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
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
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Perubahan email akan disinkronkan langsung ke akun autentikasi login.
              </p>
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
                className="w-full h-10 px-3.5 text-sm bg-white border border-gray-300 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Wilayah Operasional
              </label>
              <div className="flex items-center gap-2 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>{targetUser.city_name || "Kota Semarang"}</span>
                <span className="text-[11px] text-gray-400 font-normal ml-auto">
                  Wilayah operasional bersifat tetap
                </span>
              </div>
            </div>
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
