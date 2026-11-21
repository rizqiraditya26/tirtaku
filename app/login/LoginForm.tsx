"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { UserRole } from "@/types/database";
import { ROLE_REDIRECT } from "@/types/database";

type FormState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string };

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formState, setFormState] = useState<FormState>({ status: "idle" });

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!email.trim() || !password) {
      setFormState({
        status: "error",
        message: "Email dan password wajib diisi.",
      });
      return;
    }

    setFormState({ status: "loading" });

    const supabase = createClient();

    // 1. Autentikasi dengan Supabase Auth
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

    if (authError || !authData.user) {
      setFormState({
        status: "error",
        message: "Email atau password salah. Silakan periksa kembali.",
      });
      return;
    }

    // 2. Ambil profil dari tabel profiles
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, is_active, city_id")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setFormState({
        status: "error",
        message: "Profil akun tidak ditemukan. Hubungi administrator sistem.",
      });
      return;
    }

    // 3. Periksa status aktif
    if (!profile.is_active) {
      await supabase.auth.signOut();
      setFormState({
        status: "error",
        message:
          "Akun Anda tidak aktif. Hubungi administrator untuk mengaktifkan akun.",
      });
      return;
    }

    // 4. Periksa status wilayah kota untuk non-superadmin (admin, officer, driver)
    const role = profile.role as UserRole;
    if (role !== "superadmin") {
      if (!profile.city_id) {
        await supabase.auth.signOut();
        setFormState({
          status: "error",
          message:
            "Akun Anda belum memiliki penugasan wilayah operasional kota.",
        });
        return;
      }

      const { data: cityData } = await supabase
        .from("cities")
        .select("name, is_active, deleted_at")
        .eq("id", profile.city_id)
        .maybeSingle();

      if (!cityData || !cityData.is_active || cityData.deleted_at !== null) {
        await supabase.auth.signOut();
        setFormState({
          status: "error",
          message: `Wilayah operasional ${
            cityData?.name ?? "akun"
          } saat ini berstatus nonaktif atau telah dihapus. Akses akun ditangguhkan.`,
        });
        return;
      }
    }

    // 5. Periksa role dan arahkan ke halaman yang sesuai
    const destination = ROLE_REDIRECT[role];

    if (!destination) {
      await supabase.auth.signOut();
      setFormState({
        status: "error",
        message: "Role akun tidak dikenali. Hubungi administrator sistem.",
      });
      return;
    }

    router.replace(destination);
  }

  const isLoading = formState.status === "loading";

  return (
    <form onSubmit={handleLogin} noValidate className="space-y-5">
      {/* Pesan error */}
      {formState.status === "error" && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{formState.message}</span>
        </div>
      )}

      {/* Email */}
      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-gray-700 mb-1.5"
        >
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          disabled={isLoading}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@instansi.go.id"
          className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all duration-150 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50 disabled:cursor-not-allowed"
        />
      </div>

      {/* Password */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-gray-700"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline transition-colors"
          >
            Lupa password?
          </Link>
        </div>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={isLoading}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full h-11 rounded-lg border border-gray-300 bg-white px-3.5 pr-11 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all duration-150 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50 disabled:cursor-not-allowed"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            disabled={isLoading}
            aria-label={
              showPassword ? "Sembunyikan password" : "Tampilkan password"
            }
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 disabled:cursor-not-allowed transition-colors"
          >
            {showPassword ? (
              <EyeOff className="w-4.5 h-4.5" />
            ) : (
              <Eye className="w-4.5 h-4.5" />
            )}
          </button>
        </div>
      </div>

      {/* Tombol login */}
      <button
        type="submit"
        disabled={isLoading}
        className="w-full h-11 rounded-lg bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 hover:bg-blue-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 mt-2"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Memproses...
          </>
        ) : (
          "Masuk"
        )}
      </button>
    </form>
  );
}
