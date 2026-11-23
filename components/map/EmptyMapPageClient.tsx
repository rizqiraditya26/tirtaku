"use client";

import Link from "next/link";
import { MapPin, ArrowRight, LayoutDashboard, Compass } from "lucide-react";

interface EmptyMapPageClientProps {
  role: "superadmin" | "admin" | "officer";
}

export function EmptyMapPageClient({ role }: EmptyMapPageClientProps) {
  const dashboardHref =
    role === "superadmin"
      ? "/superadmin"
      : role === "officer"
      ? "/officer"
      : "/admin";

  return (
    <div className="space-y-6 max-w-4xl mx-auto py-8">
      {/* Kartu Header Ringkas */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-slate-100 text-slate-600">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Peta Operasional
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Modul visualisasi spasial peta wilayah operasional TIRTAKu.
            </p>
          </div>
        </div>

        <Link
          href={dashboardHref}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 text-xs font-semibold transition shadow-xs self-start sm:self-auto shrink-0"
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Lihat Peta di Dashboard</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Konten Halaman Dikosongkan */}
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center shadow-2xs space-y-4">
        <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <MapPin className="w-8 h-8 text-blue-600" />
        </div>

        <div className="max-w-md mx-auto space-y-2">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            Halaman Peta Operasional Dikosongkan Sementara
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Peta operasional (mencakup persebaran <strong>Sumber Air</strong>, <strong>Lokasi Kekeringan Warga</strong>, dan <strong>Pangkalan Armada Tangki</strong>) saat ini telah dipindahkan langsung ke halaman <strong>Dashboard</strong> utama untuk pemantauan yang lebih cepat dan terpadu.
          </p>
        </div>

        <div className="pt-3">
          <Link
            href={dashboardHref}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold transition shadow-xs"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Kembali ke Halaman Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
