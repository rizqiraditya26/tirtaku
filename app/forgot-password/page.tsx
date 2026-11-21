export const instant = false;

import { Droplets } from "lucide-react";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-lg border border-blue-100 overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-blue-600 to-cyan-500" />

          <div className="p-8 sm:p-10">
            <div className="flex flex-col items-center mb-8">
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-blue-600 shadow-md mb-4">
                <Droplets className="w-7 h-7 text-white" strokeWidth={2.5} />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                TIRTAKu
              </h1>
              <p className="text-xs font-medium text-blue-600 uppercase tracking-widest mt-0.5">
                Sistem Informasi Air Bersih
              </p>
            </div>

            <div className="text-center mb-8">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">
                Lupa Password
              </h2>
              <p className="text-sm text-gray-500 leading-relaxed">
                Masukkan alamat email yang terdaftar. Kami akan mengirimkan
                tautan untuk mengatur ulang password Anda.
              </p>
            </div>

            <ForgotPasswordForm />
          </div>

          <div className="px-8 pb-6 sm:px-10 text-center">
            <p className="text-xs text-gray-400">
              Untuk bantuan akses, hubungi administrator BPBD setempat.
            </p>
          </div>
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          &copy; 2026 TIRTAKu &mdash; BPBD
        </p>
      </div>
    </div>
  );
}
