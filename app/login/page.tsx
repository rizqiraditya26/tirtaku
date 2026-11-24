// Server Component — boleh mengekspor instant karena tidak ada "use client"
// instant = false: halaman login tidak perlu validasi instant-navigation
// karena sifatnya interaktif (form auth) dan tidak menjadi tujuan navigasi
// client-side dari halaman lain di aplikasi.
export const instant = false;

import Image from "next/image";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="bg-white rounded-2xl shadow-lg border border-blue-100 overflow-hidden">
          {/* Header strip */}
          <div className="h-1.5 bg-gradient-to-r from-blue-600 to-cyan-500" />

          <div className="p-8 sm:p-10">
            {/* Logo & identitas */}
            <div className="flex flex-col items-center mb-8">
              <div className="relative w-16 h-16 mb-3 flex items-center justify-center">
                <Image
                  src="/logo.png"
                  alt="Logo TIRTAKu"
                  width={64}
                  height={64}
                  priority
                  className="w-full h-full object-contain drop-shadow-sm"
                />
              </div>
              <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                TIRTAKu
              </h1>
              <p className="text-xs font-medium text-blue-600 uppercase tracking-widest mt-0.5">
                Sistem Informasi Air Bersih
              </p>
            </div>

            {/* Judul & deskripsi */}
            <div className="text-center mb-8">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">
                Masuk ke TIRTAKu
              </h2>
              <p className="text-sm text-gray-500 leading-relaxed">
                Platform pengelolaan informasi dan distribusi air bersih untuk
                BPBD.
              </p>
            </div>

            {/* Form (Client Component) */}
            <LoginForm />
          </div>

          {/* Footer */}
          <div className="px-8 pb-6 sm:px-10 text-center">
            <p className="text-xs text-gray-400">
              Untuk bantuan akses, hubungi administrator BPBD setempat.
            </p>
          </div>
        </div>

        {/* Tagline bawah */}
        <p className="text-center text-xs text-gray-400 mt-6">
          &copy; 2026 TIRTAKu &mdash; BPBD
        </p>
      </div>
    </div>
  );
}
