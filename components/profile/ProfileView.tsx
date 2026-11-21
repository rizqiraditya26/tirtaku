"use client";

import { useState } from "react";
import {
  User,
  ShieldCheck,
  MapPin,
  Mail,
  Phone,
  Calendar,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Building2,
  Info,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/lib/auth/requireRole";
import { ROLE_LABELS } from "@/types/database";

interface ProfileDetail {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: string;
  city_id: string | null;
  city_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface ProfileViewProps {
  initialUser: AuthenticatedUser;
  profileDetail: ProfileDetail;
}

export function ProfileView({ initialUser, profileDetail }: ProfileViewProps) {
  // State Edit Profil (Hanya full_name dan phone yang dapat diedit)
  const [fullName, setFullName] = useState(
    profileDetail.full_name ?? initialUser.full_name ?? ""
  );
  const [phone, setPhone] = useState(
    profileDetail.phone ?? initialUser.phone ?? ""
  );
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // State Ubah Password (Supabase Auth)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Handler Simpan Data Pribadi
  async function handleUpdateProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    if (!cleanName || cleanName.length < 2) {
      setProfileError("Nama lengkap minimal 2 karakter.");
      return;
    }

    if (cleanPhone && cleanPhone.length < 8) {
      setProfileError("Nomor telepon minimal 8 digit.");
      return;
    }

    setProfileSaving(true);
    const supabase = createClient();

    try {
      // Keamanan: Hanya kolom full_name dan phone yang dikirimkan.
      // Database trigger protect_profile_roles akan menolak jika ada perubahan role, city_id, is_active, dll.
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: cleanName,
          phone: cleanPhone || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profileDetail.id);

      if (error) {
        throw new Error(error.message);
      }

      setProfileSuccess("Data profil Anda berhasil diperbarui.");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal memperbarui profil.";
      setProfileError(message);
    } finally {
      setProfileSaving(false);
    }
  }

  // Handler Ubah Password (Supabase Auth)
  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword || newPassword.length < 6) {
      setPasswordError("Password baru wajib diisi minimal 6 karakter.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi password tidak cocok dengan password baru.");
      return;
    }

    setPasswordSaving(true);
    const supabase = createClient();

    try {
      // Password diubah melalui Supabase Auth, tidak pernah disimpan di tabel profiles
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        throw new Error(error.message);
      }

      setPasswordSuccess("Password akun Anda berhasil diperbarui. Gunakan password baru untuk sesi berikutnya.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Gagal memperbarui password.";
      setPasswordError(message);
    } finally {
      setPasswordSaving(false);
    }
  }

  const roleLabel = ROLE_LABELS[initialUser.role] || profileDetail.role;
  const isSuperadmin = initialUser.role === "superadmin";

  const getFormattedDate = (dateStr?: string | null) => {
    if (!dateStr) return "-";
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return "-";
      return d.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch {
      return "-";
    }
  };

  const displayName = fullName || initialUser.full_name || initialUser.email || "Pengguna";
  const userInitials = (displayName.trim().substring(0, 2) || "US").toUpperCase();

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header Halaman */}
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Profil &amp; Pengaturan Akun
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Kelola informasi identitas pribadi dan keamanan kata sandi akun Anda.
        </p>
      </div>

      {/* 1. INFORMASI KEAMANAN & IDENTITAS SISTEM (READ-ONLY) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-base shadow-sm ${
                isSuperadmin
                  ? "bg-gradient-to-tr from-amber-500 to-red-600"
                  : "bg-gradient-to-tr from-blue-600 to-cyan-500"
              }`}
            >
              {userInitials}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {displayName}
              </h2>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                    isSuperadmin
                      ? "bg-amber-50 text-amber-800 border-amber-200"
                      : "bg-blue-50 text-blue-700 border-blue-200"
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{roleLabel}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Akun Aktif</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Grid Parameter Keamanan Terkendali */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-slate-400 font-medium block text-[11px] mb-1">
              Alamat Email (Akun Login)
            </span>
            <div className="flex items-center gap-2 font-semibold text-slate-800 break-all">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span>{profileDetail.email}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-slate-400 font-medium block text-[11px] mb-1">
              Wilayah Operasional
            </span>
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              {isSuperadmin ? (
                <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
              ) : (
                <MapPin className="w-4 h-4 text-blue-500 shrink-0" />
              )}
              <span>{profileDetail.city_name || (isSuperadmin ? "Cakupan Nasional" : "Tidak Terikat Kota")}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="text-slate-400 font-medium block text-[11px] mb-1">
              Terdaftar Sejak
            </span>
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <span suppressHydrationWarning>{getFormattedDate(profileDetail.created_at)}</span>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-amber-50/70 border-t border-amber-100/80 flex items-start gap-2.5 text-xs text-amber-900">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Role kewenangan, penugasan wilayah kota, dan status aktif akun Anda ditentukan secara terpusat oleh kebijakan operasional sistem dan tidak dapat diubah secara mandiri.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* 2. FORM EDIT DATA PRIBADI */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 mb-5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Data Pribadi
                </h3>
                <p className="text-xs text-slate-500">
                  Perbarui nama lengkap dan kontak telepon Anda.
                </p>
              </div>
            </div>

            {profileSuccess && (
              <div className="mb-4 flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{profileSuccess}</span>
              </div>
            )}

            {profileError && (
              <div className="mb-4 flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    disabled={profileSaving}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full h-10 px-3 pl-9 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                  />
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nomor Telepon / WhatsApp
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    disabled={profileSaving}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contoh: 08123456789"
                    className="w-full h-10 px-3 pl-9 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                  />
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60 shadow-xs"
                >
                  {profileSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* 3. FORM UBAH PASSWORD */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 mb-5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Ubah Kata Sandi
                </h3>
                <p className="text-xs text-slate-500">
                  Ganti kata sandi akun login Anda secara aman.
                </p>
              </div>
            </div>

            {passwordSuccess && (
              <div className="mb-4 flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {passwordError && (
              <div className="mb-4 flex items-start gap-2 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    required
                    disabled={passwordSaving}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full h-10 px-3 pl-9 pr-10 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                  />
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    disabled={passwordSaving}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full h-10 px-3 pl-9 pr-10 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                  />
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-60 shadow-xs"
                >
                  {passwordSaving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Memperbarui...</span>
                    </>
                  ) : (
                    <span>Perbarui Password</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
