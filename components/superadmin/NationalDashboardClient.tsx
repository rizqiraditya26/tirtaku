"use client";

import { useState, useMemo } from "react";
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
  MapPin,
  Search,
  Filter,
  ExternalLink,
} from "lucide-react";
import type {
  NationalDashboardStats,
  MapPoint,
  City,
  CityOperationalSummary,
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
  citySummaries: CityOperationalSummary[];
}

export function NationalDashboardClient({
  stats,
  cities,
  mapPoints,
  userName,
  citySummaries,
}: NationalDashboardClientProps) {
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [tableSearch, setTableSearch] = useState<string>("");
  const [tableStatusFilter, setTableStatusFilter] = useState<"all" | "active" | "inactive" | "deleted">("all");

  // Perhitungan statistik kontekstual (Nasional atau Kota Tertentu)
  const currentCitySummary = useMemo(() => {
    if (selectedCityId === "all") return null;
    return citySummaries.find((c) => c.id === selectedCityId) || null;
  }, [selectedCityId, citySummaries]);

  // Titik peta yang difilter jika kota dipilih
  const displayPoints = useMemo(() => {
    if (selectedCityId === "all") return mapPoints;
    const selectedCity = cities.find((c) => c.id === selectedCityId);
    if (!selectedCity) return mapPoints;
    return mapPoints.filter(
      (p) => p.cityName.toLowerCase() === selectedCity.name.toLowerCase()
    );
  }, [selectedCityId, cities, mapPoints]);

  // Filter daftar tabel ringkasan kota (urutkan aktif di atas, lalu nama A-Z)
  const filteredCitySummaries = useMemo(() => {
    return citySummaries
      .filter((c) => {
        const matchSearch =
          c.name.toLowerCase().includes(tableSearch.toLowerCase()) ||
          (c.province && c.province.toLowerCase().includes(tableSearch.toLowerCase()));

        const matchStatus =
          tableStatusFilter === "all"
            ? !c.deleted_at
            : tableStatusFilter === "active"
            ? c.is_active && !c.deleted_at
            : tableStatusFilter === "inactive"
            ? !c.is_active && !c.deleted_at
            : !!c.deleted_at;

        return matchSearch && matchStatus;
      })
      .sort((a, b) => {
        // Status aktif pertama (true sebelum false)
        if (a.is_active !== b.is_active) {
          return a.is_active ? -1 : 1;
        }
        // Sekunder: urutkan abjad nama kota A-Z
        return a.name.localeCompare(b.name, "id");
      });
  }, [citySummaries, tableSearch, tableStatusFilter]);

  // Total volume air rencana & aktual
  const plannedVolumeDisplay = currentCitySummary
    ? currentCitySummary.totalPlannedVolume
    : stats.totalPlannedVolume ?? stats.distributions.totalPlannedVolume ?? 0;

  const actualVolumeDisplay = currentCitySummary
    ? currentCitySummary.totalActualVolume
    : stats.totalActualVolume ?? stats.distributions.totalActualVolume ?? 0;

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
              href="/superadmin/cities"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs hover:bg-amber-400 transition-colors shadow-sm"
            >
              <Building2 className="w-4 h-4" />
              <span>Kelola Wilayah Kota</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <Link
              href="/superadmin/users"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold text-xs hover:bg-slate-700 transition-colors border border-slate-700 shadow-sm"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Kelola Administrator Kota</span>
            </Link>

            <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800/80 text-slate-300 text-xs border border-slate-700/60">
              <Building2 className="w-3.5 h-3.5 text-amber-400" />
              <span>{cities.filter((c) => !c.deleted_at).length} Wilayah Kota/Kabupaten Terdaftar</span>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar Filter Wilayah Operasional */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Filter className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-900 block">
              Lingkup Pemantauan Data
            </span>
            <span className="text-[11px] text-slate-500">
              {selectedCityId === "all"
                ? "Menampilkan agregasi data seluruh wilayah nasional"
                : `Menampilkan data khusus wilayah: ${
                    cities.find((c) => c.id === selectedCityId)?.name || ""
                  }`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedCityId}
              onChange={(e) => setSelectedCityId(e.target.value)}
              className="w-full text-xs font-semibold pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
            >
              <option value="all">🇮🇩 Seluruh Indonesia (Nasional)</option>
              {cities
                .filter((city) => !city.deleted_at)
                .map((city) => (
                  <option key={city.id} value={city.id}>
                    📍 {city.name} {city.province ? `(${city.province})` : ""}{" "}
                    {!city.is_active ? "• (Nonaktif)" : ""}
                  </option>
                ))}
            </select>
          </div>

          {selectedCityId !== "all" && (
            <button
              onClick={() => setSelectedCityId("all")}
              className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors shrink-0"
            >
              Kembali ke Nasional
            </button>
          )}
        </div>
      </div>

      {/* Grid Statistik Utama (KPI Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {/* Kota / Wilayah */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              {currentCitySummary ? "Status Kota" : "Kota Terdaftar"}
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-gray-900 truncate">
            {currentCitySummary
              ? currentCitySummary.deleted_at
                ? "Terhapus"
                : currentCitySummary.is_active
                ? "Aktif"
                : "Nonaktif"
              : `${cities.filter((c) => c.is_active && !c.deleted_at).length} / ${cities.filter((c) => !c.deleted_at).length}`}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5 truncate">
            {currentCitySummary
              ? currentCitySummary.province || "Wilayah Operasional"
              : "Kota aktif beroperasi"}
          </p>
        </div>

        {/* Administrator Aktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              Admin Kota
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-amber-600">
            {currentCitySummary
              ? currentCitySummary.activeAdmins
              : stats.activeAdmins}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Admin operasional aktif
          </p>
        </div>

        {/* Tim Lapangan (Petugas & Driver) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              Tim Lapangan
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-purple-600">
            {currentCitySummary
              ? currentCitySummary.activeOfficers + currentCitySummary.activeDrivers
              : stats.activeOfficers + stats.activeDrivers}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5 truncate">
            {currentCitySummary
              ? `${currentCitySummary.activeOfficers} Petugas • ${currentCitySummary.activeDrivers} Driver`
              : `${stats.activeOfficers} Petugas • ${stats.activeDrivers} Driver`}
          </p>
        </div>

        {/* Laporan Kekeringan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              Kekeringan
            </span>
            <div className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-red-600">
            {currentCitySummary
              ? currentCitySummary.droughtReportsCount
              : stats.droughtReports.total}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {currentCitySummary
              ? "Laporan masyarakat"
              : `${stats.droughtReports.menunggu + stats.droughtReports.diverifikasi} antre respon`}
          </p>
        </div>

        {/* Volume Air Rencana */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              Rencana Pasokan
            </span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
              <Droplets className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-sky-600 truncate">
            {(plannedVolumeDisplay || 0).toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Liter kebutuhan air
          </p>
        </div>

        {/* Volume Air Tersalurkan */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
              Tersalurkan
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-xl font-extrabold text-emerald-600 truncate">
            {(actualVolumeDisplay || 0).toLocaleString("id-ID")}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Liter realisasi selesai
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

        <DynamicNationalMap
          points={displayPoints}
          cities={cities}
          selectedCityId={selectedCityId}
          onSelectCity={setSelectedCityId}
        />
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
                  Total: {currentCitySummary ? currentCitySummary.waterSourcesCount : stats.waterSources.total} titik sumber air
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
                  Total: {currentCitySummary ? currentCitySummary.fleetsCount : stats.fleets.total} unit armada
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
                  Status Penyaluran Air
                </h3>
                <p className="text-[11px] text-gray-500">
                  Total: {currentCitySummary ? currentCitySummary.activeDistributionsCount + currentCitySummary.completedDistributionsCount : stats.distributions.total} misi penyaluran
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

      {/* TABEL RINGKASAN KOTA & DISTRIBUSI (design.md §5.2) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-sm text-slate-900">
                Tabel Ringkasan Operasional Wilayah Kota &amp; Distribusi
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Rincian kesiapan sumber daya dan realisasi distribusi air bersih per kota/kabupaten.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {/* Search */}
            <div className="relative flex-1 sm:w-48">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari kota / provinsi..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            {/* Filter Status */}
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs shrink-0">
              <button
                onClick={() => setTableStatusFilter("all")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  tableStatusFilter === "all"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Semua
              </button>
              <button
                onClick={() => setTableStatusFilter("active")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  tableStatusFilter === "active"
                    ? "bg-white text-emerald-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Aktif
              </button>
              <button
                onClick={() => setTableStatusFilter("inactive")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  tableStatusFilter === "inactive"
                    ? "bg-white text-slate-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Nonaktif
              </button>
              <button
                onClick={() => setTableStatusFilter("deleted")}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  tableStatusFilter === "deleted"
                    ? "bg-white text-rose-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Terhapus
              </button>
            </div>

            <Link
              href="/superadmin/cities"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-lg text-xs font-bold transition-colors shrink-0"
            >
              <span>Kelola Kota</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Tabel Data */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4">Wilayah Kota</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Admin</th>
                <th className="py-3 px-3 text-center">Tim Lapangan</th>
                <th className="py-3 px-3 text-center">Sumber Air</th>
                <th className="py-3 px-3 text-center">Armada</th>
                <th className="py-3 px-3 text-center">Kekeringan</th>
                <th className="py-3 px-3 text-center">Distribusi Aktif</th>
                <th className="py-3 px-4 text-right">Rencana / Realisasi Volume</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCitySummaries.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400">
                    Tidak ada kota yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredCitySummaries.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      selectedCityId === c.id ? "bg-amber-50/40" : ""
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>{c.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 pl-5">
                        {c.province || "—"}
                      </div>
                    </td>

                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.deleted_at
                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                            : c.is_active
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-slate-100 text-slate-600 border border-slate-200"
                        }`}
                      >
                        {c.deleted_at ? "Terhapus" : c.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-center font-semibold text-slate-700">
                      {c.activeAdmins}
                    </td>

                    <td className="py-3 px-3 text-center">
                      <span className="font-semibold text-slate-700">
                        {c.activeOfficers + c.activeDrivers}
                      </span>
                      <span className="block text-[10px] text-slate-400">
                        ({c.activeOfficers}p • {c.activeDrivers}d)
                      </span>
                    </td>

                    <td className="py-3 px-3 text-center font-semibold text-slate-700">
                      {c.waterSourcesCount}
                    </td>

                    <td className="py-3 px-3 text-center font-semibold text-slate-700">
                      {c.fleetsCount}
                    </td>

                    <td className="py-3 px-3 text-center font-semibold text-slate-700">
                      {c.droughtReportsCount}
                    </td>

                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[11px] ${
                          c.activeDistributionsCount > 0
                            ? "bg-sky-50 text-sky-700 border border-sky-200"
                            : "text-slate-400"
                        }`}
                      >
                        {c.activeDistributionsCount} aktif
                      </span>
                      {c.completedDistributionsCount > 0 && (
                        <span className="block text-[10px] text-emerald-600">
                          {c.completedDistributionsCount} selesai
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="font-bold text-slate-900">
                        {(c.totalPlannedVolume || 0).toLocaleString("id-ID")} L
                      </div>
                      <div className="text-[10px] text-emerald-600 font-medium">
                        Tersalur: {(c.totalActualVolume || 0).toLocaleString("id-ID")} L
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 justify-center">
                        <button
                          onClick={() => setSelectedCityId(c.id)}
                          className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          title="Fokuskan peta ke wilayah ini"
                        >
                          Fokus Peta
                        </button>
                        <Link
                          href={`/superadmin/cities?search=${encodeURIComponent(c.name)}`}
                          className="p-1 rounded-md text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition-colors"
                          title="Kelola data kota ini"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
