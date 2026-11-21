export const instant = false;

import Link from "next/link";
import { Users, Droplets, MapPin, ShieldCheck, ArrowRight } from "lucide-react";
import { requireRole } from "@/lib/auth/requireRole";

export default async function AdminPage() {
  const user = await requireRole("admin");

  return (
    <div className="space-y-6">
      {/* Banner Selamat Datang */}
      <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 rounded-2xl p-6 sm:p-8 text-white shadow-sm">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-medium text-white mb-3 backdrop-blur-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Portal Administrator TIRTAKu</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Selamat Datang, {user.full_name || user.email}
          </h1>
          <p className="mt-2 text-blue-100 text-sm sm:text-base leading-relaxed">
            Sistem Informasi Pengelolaan Sumber Air &amp; Distribusi Air Bersih BPBD
            Kota Semarang. Kelola akun petugas operasional dan armada pengemudi
            untuk kesiapsiagaan darurat air bersih.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-blue-700 font-semibold text-sm hover:bg-blue-50 transition-colors shadow-sm"
            >
              <Users className="w-4 h-4" />
              <span>Kelola Pengguna</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* Info Wilayah Operasional Prototipe */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Wilayah Operasional
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Kota Semarang, Jawa Tengah
            </p>
            <p className="text-[11px] text-blue-600 font-medium mt-1">
              Prototipe Tunggal (Single-City Scope)
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Cakupan Layanan
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Distribusi Air Bersih BPBD
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              Sumber air, armada &amp; laporan warga
            </p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              Manajemen Tim
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Akun Petugas &amp; Driver Armada
            </p>
            <Link
              href="/admin/users"
              className="text-[11px] text-blue-600 font-semibold hover:underline mt-1 inline-block"
            >
              Buka Manajemen Pengguna &rarr;
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
