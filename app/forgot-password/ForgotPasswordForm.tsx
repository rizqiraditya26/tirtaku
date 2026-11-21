"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle, CheckCircle2, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type FormState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success" }
  | { status: "error"; message: string };

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [formState, setFormState] = useState<FormState>({ status: "idle" });

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const trimmed = email.trim();
    if (!trimmed) {
      setFormState({ status: "error", message: "Email wajib diisi." });
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setFormState({ status: "error", message: "Format email tidak valid." });
      return;
    }

    setFormState({ status: "loading" });

    const supabase = createClient();

    // resetPasswordForEmail selalu merespons sukses agar tidak membocorkan
    // apakah email terdaftar atau tidak (security best practice).
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      // Supabase dapat mengembalikan error rate-limit atau konfigurasi.
      // Pesan disederhanakan agar tidak membocorkan detail internal.
      setFormState({
        status: "error",
        message:
          "Gagal mengirim email. Coba lagi dalam beberapa saat atau hubungi administrator.",
      });
      return;
    }

    setFormState({ status: "success" });
  }

  const isLoading = formState.status === "loading";

  if (formState.status === "success") {
    return (
      <div className="flex flex-col items-center gap-4 text-center py-4">
        <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6 text-green-600" />
        </div>
        <div>
          <p className="font-semibold text-gray-900 text-sm">
            Email terkirim
          </p>
          <p className="text-sm text-gray-500 mt-1 leading-relaxed">
            Jika alamat email terdaftar di sistem, Anda akan menerima tautan
            reset password dalam beberapa menit. Periksa folder Spam jika tidak
            muncul di Kotak Masuk.
          </p>
        </div>
        <Link
          href="/login"
          className="mt-2 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke halaman masuk
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {formState.status === "error" && (
        <div className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{formState.message}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-gray-700 mb-1.5"
        >
          Email terdaftar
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

      <button
        type="submit"
        disabled={isLoading}
        className="w-full h-11 rounded-lg bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 hover:bg-blue-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Mengirim...
          </>
        ) : (
          "Kirim Tautan Reset Password"
        )}
      </button>

      <div className="text-center">
        <Link
          href="/login"
          className="text-sm text-gray-500 hover:text-gray-700 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke halaman masuk
        </Link>
      </div>
    </form>
  );
}
