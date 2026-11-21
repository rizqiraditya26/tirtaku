"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Globe2,
  Building2,
  ShieldCheck,
  Users,
  Droplets,
  AlertTriangle,
  Truck,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
} from "@/types/database";

const DynamicNationalMap = dynamic(
  () =>
    import("@/components/superadmin/NationalMap").then(
      (mod) => mod.NationalMap
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[520px] sm:h-[600px] rounded-2xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-400">
        <div className="w-8 h-8 rounded-full border-2 border-slate-300 border-t-amber-500 animate-spin" />
        <span className="text-xs font-medium">Memuat Peta Nasional...</span>
      </div>
    ),
  }
);

interface NationalDashboardClientProps {
  stats: NationalDashboardStats;
  cities: City[];
  mapPoints: MapPoint[];
  userName: string;
}

export function NationalDashboardClient({
  stats,
  cities,
  mapPoints,
  userName,
}: NationalDashboardClientProps) {
  return (
    <div className="space-y-6">
      {/* Banner Komando Nasional */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950 rounded-2xl p-6 sm:p-8 text-white shadow-md border border-slate-800">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-3xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-semibold mb-3 backdrop-blur-xs">
            <Globe2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Pusat Kendali &amp; Pemantauan Nasional TIRTAKu</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Selamat Bertugas, {userName}
          </h1>

          <p className="mt-2 text-slate-300 text-sm sm:text-base leading-relaxed">
            Sistem Pemantauan Terpadu Darurat Kekeringan dan Distribusi Air Bersih
            Nasional. Pantau kesiapsiagaan seluruh kota, kondisi sumber air,
            laporan kekeringan masyarakat, dan pengerahan armada tangki air di
            seluruh Indonesia.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/superadmin/users"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Kelola Administrator Kota</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 text-slate-300 text-xs border border-slate-700/60">
              <Building2 className="w-3.5 h-3.5 text-amber-400" />
              <span>{cities.length} Wilayah Kota/Kabupaten Terdaftar</span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Statistik Utama Nasional */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Kota */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Kota Terdaftar
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">
            {stats.totalCities}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Cakupan wilayah aktif
          </p>
        </div>

        {/* Administrator Aktif */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Admin Kota Aktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {stats.activeAdmins}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Pimpinan operasional kota
          </p>
        </div>

        {/* Petugas & Driver Aktif */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Tim Lapangan Aktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-600">
            {stats.activeOfficers + stats.activeDrivers}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {stats.activeOfficers} Petugas • {stats.activeDrivers} Driver
          </p>
        </div>

        {/* Total Laporan Kekeringan */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Laporan Kekeringan
            </span>
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {stats.droughtReports.total}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {stats.droughtReports.menunggu + stats.droughtReports.diverifikasi}{" "}
            memerlukan tindakan
          </p>
        </div>
      </div>

      {/* PETA NASIONAL INDONESIA (OpenStreetMap & Leaflet) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-amber-500" />
              <span>Peta Pemantauan Geografis Nasional</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visualisasi sebaran sumber air, titik bencana kekeringan, dan sasaran
              distribusi air bersih di seluruh Indonesia.
            </p>
          </div>
          <div className="text-xs text-slate-400 hidden sm:block">
            Tekan penanda untuk melihat rincian lokasi
          </div>
        </div>

        <DynamicNationalMap points={mapPoints} cities={cities} />
      </div>

      {/* Rincian Status Operasional (Sumber Air, Armada, dan Distribusi) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Status Sumber Air */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Droplets className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-900">
                  Kondisi Sumber Air
                </h3>
                <p className="text-[11px] text-gray-500">
                  Total: {stats.waterSources.total} titik sumber air
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
              <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Status Aman
              </span>
              <span className="font-bold text-xs text-emerald-700">
                {stats.waterSources.aman} Titik
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/60 border border-amber-100">
              <span className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Status Waspada
              </span>
              <span className="font-bold text-xs text-amber-700">
                {stats.waterSources.waspada} Titik
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/60 border border-rose-100">
              <span className="text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Status Kritis
              </span>
              <span className="font-bold text-xs text-rose-700">
                {stats.waterSources.kritis} Titik
              </span>
            </div>
          </div>
        </div>

        {/* Status Armada Tangki */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-900">
                  Kesiapan Armada Tangki
                </h3>
                <p className="text-[11px] text-gray-500">
                  Total: {stats.fleets.total} unit truk tangki
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Siaga / Tersedia
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.fleets.tersedia} Unit
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                Sedang Bertugas
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.fleets.bertugas} Unit
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Dalam Pemeliharaan
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.fleets.pemeliharaan} Unit
              </span>
            </div>
          </div>
        </div>

        {/* Status Distribusi Air */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs text-gray-900">
                  Status Distribusi Air
                </h3>
                <p className="text-[11px] text-gray-500">
                  Total: {stats.distributions.total} misi penyaluran
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Dijadwalkan
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.distributions.dijadwalkan} Lokasi
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-500" />
                Dalam Proses
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.distributions.proses} Lokasi
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Selesai Tersalurkan
              </span>
              <span className="font-bold text-xs text-slate-900">
                {stats.distributions.selesai} Lokasi
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
