"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Building2,
  Plus,
  Search,
  Pencil,
  Power,
  Trash2,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  X,
  MapPin,
  Loader2,
  Info,
  ShieldCheck,
  Users,
  Waves,
  ClipboardList,
  AlertTriangle,
} from "lucide-react";
import type { CityListItem } from "@/types/database";

interface CitiesStats {
  totalCities: number;
  activeCities: number;
  inactiveCities: number;
  deletedCities: number;
  citiesWithActiveDistributions: number;
}

export function CitiesManagement() {
  const [cities, setCities] = useState<CityListItem[]>([]);
  const [stats, setStats] = useState<CitiesStats>({
    totalCities: 0,
    activeCities: 0,
    inactiveCities: 0,
    deletedCities: 0,
    citiesWithActiveDistributions: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [alert, setAlert] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Auto-dismiss notifikasi feedback setelah 6 detik
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => {
      setAlert(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [alert]);

  // Filter state (Aktif, Nonaktif, Terhapus, Semua)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "deleted">("active");

  // Modal states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editCity, setEditCity] = useState<CityListItem | null>(null);
  const [toggleCity, setToggleCity] = useState<CityListItem | null>(null);
  const [deleteCity, setDeleteCity] = useState<CityListItem | null>(null);
  const [restoreCity, setRestoreCity] = useState<CityListItem | null>(null);

  // Form state - Tambah Kota
  const [createForm, setCreateForm] = useState({
    name: "",
    province: "",
    latitude: "",
    longitude: "",
    is_active: true,
  });
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Form state - Edit Kota
  const [editForm, setEditForm] = useState({
    name: "",
    province: "",
    latitude: "",
    longitude: "",
    is_active: true,
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Toggle status loading
  const [isSubmittingToggle, setIsSubmittingToggle] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  // Delete status loading
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Restore status loading
  const [isSubmittingRestore, setIsSubmittingRestore] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const fetchCities = useCallback(async () => {
    try {
      const res = await fetch("/api/superadmin/cities", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat daftar kota.");
      }
      setCities(data.cities || []);
      if (data.stats) {
        setStats(data.stats);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data.";
      setAlert({ type: "error", message: msg });
    }
  }, []);

  const refreshCities = async () => {
    await fetchCities();
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      setIsLoading(true);
      await fetchCities();
      if (!ignore) setIsLoading(false);
    }
    load();
    return () => {
      ignore = true;
    };
  }, [fetchCities]);

  // Filter list kota berdasarkan tab status dan pencarian
  const filteredCities = useMemo(() => {
    return cities
      .filter((city) => {
        const q = searchQuery.toLowerCase().trim();
        const matchSearch =
          !q ||
          city.name.toLowerCase().includes(q) ||
          (city.province && city.province.toLowerCase().includes(q));

        const isDeleted = Boolean(city.deleted_at);
        let matchStatus = true;
        if (statusFilter === "active") {
          matchStatus = city.is_active && !isDeleted;
        } else if (statusFilter === "inactive") {
          matchStatus = !city.is_active && !isDeleted;
        } else if (statusFilter === "deleted") {
          matchStatus = isDeleted;
        } else {
          // 'all': hanya tampilkan kota operasional (aktif maupun nonaktif), tidak termasuk terhapus
          matchStatus = !isDeleted;
        }

        return matchSearch && matchStatus;
      })
      .sort((a, b) => {
        // Urutan: Aktif -> Nonaktif -> Terhapus
        const aDeleted = Boolean(a.deleted_at);
        const bDeleted = Boolean(b.deleted_at);
        if (aDeleted !== bDeleted) {
          return aDeleted ? 1 : -1;
        }
        if (a.is_active !== b.is_active) {
          return a.is_active ? -1 : 1;
        }
        return a.name.localeCompare(b.name, "id");
      });
  }, [cities, searchQuery, statusFilter]);

  // Handler Submit Tambah Kota Baru
  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const trimmedName = createForm.name.trim();
    const trimmedProvince = createForm.province.trim();

    if (!trimmedName) {
      setCreateError("Nama wilayah kota/kabupaten wajib diisi.");
      return;
    }

    if (!trimmedProvince) {
      setCreateError("Nama provinsi wajib diisi.");
      return;
    }

    setIsSubmittingCreate(true);

    try {
      const res = await fetch("/api/superadmin/cities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          province: trimmedProvince,
          latitude: createForm.latitude.trim() ? Number(createForm.latitude) : null,
          longitude: createForm.longitude.trim() ? Number(createForm.longitude) : null,
          is_active: createForm.is_active,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menambahkan wilayah kota.");
      }

      setAlert({
        type: "success",
        message: `Wilayah ${data.city?.name || createForm.name} berhasil ditambahkan ke daftar operasional.`,
      });

      // Reset form & tutup modal
      setCreateForm({
        name: "",
        province: "",
        latitude: "",
        longitude: "",
        is_active: true,
      });
      setIsCreateOpen(false);
      refreshCities();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menambahkan kota.";
      setCreateError(msg);
    } finally {
      setIsSubmittingCreate(false);
    }
  }

  // Buka Modal Edit
  function openEditModal(city: CityListItem) {
    if (city.deleted_at) {
      setAlert({
        type: "error",
        message: "Kota yang berstatus terhapus tidak dapat diedit sebelum dipulihkan.",
      });
      return;
    }
    setEditCity(city);
    setEditForm({
      name: city.name,
      province: city.province || "",
      latitude: city.latitude !== null && city.latitude !== undefined ? String(city.latitude) : "",
      longitude: city.longitude !== null && city.longitude !== undefined ? String(city.longitude) : "",
      is_active: city.is_active,
    });
    setEditError(null);
  }

  // Handler Submit Edit Kota
  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editCity) return;
    setEditError(null);

    const trimmedName = editForm.name.trim();
    const trimmedProvince = editForm.province.trim();

    if (!trimmedName) {
      setEditError("Nama wilayah kota/kabupaten wajib diisi.");
      return;
    }

    if (!trimmedProvince) {
      setEditError("Nama provinsi wajib diisi.");
      return;
    }

    setIsSubmittingEdit(true);

    try {
      const res = await fetch(`/api/superadmin/cities/${editCity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          province: trimmedProvince,
          latitude: editForm.latitude.trim() ? Number(editForm.latitude) : null,
          longitude: editForm.longitude.trim() ? Number(editForm.longitude) : null,
          is_active: editForm.is_active,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui data kota.");
      }

      setAlert({
        type: "success",
        message: `Perubahan wilayah ${data.city?.name || editCity.name} berhasil disimpan.`,
      });

      setEditCity(null);
      refreshCities();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui kota.";
      setEditError(msg);
    } finally {
      setIsSubmittingEdit(false);
    }
  }

  // Buka Dialog Toggle Status Aktif / Nonaktif
  function openToggleModal(city: CityListItem) {
    if (city.deleted_at) {
      setAlert({
        type: "error",
        message: "Status kota terhapus tidak dapat diubah langsung. Silakan pulihkan kota terlebih dahulu.",
      });
      return;
    }
    setToggleCity(city);
    setToggleError(null);
  }

  // Handler Konfirmasi Toggle Status Aktif / Nonaktif
  async function handleConfirmToggle() {
    if (!toggleCity) return;
    setToggleError(null);
    setIsSubmittingToggle(true);

    const targetStatus = !toggleCity.is_active;

    try {
      const res = await fetch(`/api/superadmin/cities/${toggleCity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: targetStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status wilayah kota.");
      }

      setAlert({
        type: "success",
        message: `Status wilayah ${toggleCity.name} berhasil diubah menjadi ${
          targetStatus ? "Aktif" : "Nonaktif"
        }.`,
      });

      setToggleCity(null);
      refreshCities();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengubah status kota.";
      setToggleError(msg);
    } finally {
      setIsSubmittingToggle(false);
    }
  }

  // Buka Dialog Soft Delete Kota
  function openDeleteModal(city: CityListItem) {
    setDeleteCity(city);
    setDeleteError(null);
  }

  // Handler Konfirmasi Soft Delete Kota
  async function handleConfirmDelete() {
    if (!deleteCity) return;
    setDeleteError(null);
    setIsSubmittingDelete(true);

    try {
      const res = await fetch(`/api/superadmin/cities/${deleteCity.id}`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus wilayah kota.");
      }

      setAlert({
        type: "success",
        message: data.message || `Wilayah ${deleteCity.name} berhasil dihapus (soft delete).`,
      });

      setDeleteCity(null);
      refreshCities();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal menghapus kota.";
      setDeleteError(msg);
    } finally {
      setIsSubmittingDelete(false);
    }
  }

  // Buka Dialog Pemulihan Kota (Restore)
  function openRestoreModal(city: CityListItem) {
    setRestoreCity(city);
    setRestoreError(null);
  }

  // Handler Konfirmasi Pemulihan Kota (Restore)
  async function handleConfirmRestore() {
    if (!restoreCity) return;
    setRestoreError(null);
    setIsSubmittingRestore(true);

    try {
      const res = await fetch(`/api/superadmin/cities/${restoreCity.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memulihkan wilayah kota.");
      }

      setAlert({
        type: "success",
        message: data.message || `Wilayah ${restoreCity.name} berhasil dipulihkan (status: Nonaktif).`,
      });

      setRestoreCity(null);
      refreshCities();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memulihkan kota.";
      setRestoreError(msg);
    } finally {
      setIsSubmittingRestore(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Header & Tombol Tambah */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              Tingkat Nasional
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Daftar Wilayah Kota / Kabupaten
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            Kelola wilayah operasional BPBD di seluruh Indonesia. Mendukung penonaktifan sementara, soft delete, dan pemulihan arsip kota dengan proteksi integritas riwayat operasional.
          </p>
        </div>

        <button
          onClick={() => {
            setCreateError(null);
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors shadow-xs shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Kota Baru</span>
        </button>
      </div>

      {/* 2. Floating Toast Notification (Top-Right, Auto-dismiss 6 Detik) */}
      {alert && (
        <div className="fixed top-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] sm:w-auto animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto">
          <div
            className={`flex items-start justify-between gap-3 p-4 rounded-2xl border shadow-xl backdrop-blur-md text-xs transition-all ${
              alert.type === "success"
                ? "bg-emerald-50/95 border-emerald-200 text-emerald-900 shadow-emerald-950/10"
                : "bg-rose-50/95 border-rose-200 text-rose-900 shadow-rose-950/10"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {alert.type === "success" ? (
                <div className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded-full bg-rose-100 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                </div>
              )}
              <div className="pr-1">
                <p className="font-bold text-xs">
                  {alert.type === "success" ? "Berhasil" : "Gagal"}
                </p>
                <p className="text-[11px] leading-relaxed mt-0.5 opacity-90">
                  {alert.message}
                </p>
              </div>
            </div>
            <button
              onClick={() => setAlert(null)}
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Kota Aktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Kota Aktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {stats.activeCities}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Beroperasi penuh
          </p>
        </div>

        {/* Kota Nonaktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Kota Nonaktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Power className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {stats.inactiveCities}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Akses ditangguhkan
          </p>
        </div>

        {/* Kota Terhapus (Soft Delete) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Arsip Terhapus
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Trash2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600">
            {stats.deletedCities}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Dapat dipulihkan kembali
          </p>
        </div>

        {/* Total Wilayah Terdaftar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Total Operasional
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {stats.totalCities}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Cakupan aktif &amp; nonaktif
          </p>
        </div>
      </div>

      {/* 4. Toolbar: Pencarian & Tab Status */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama kota atau provinsi..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          />
        </div>

        {/* Tab Status Kategori */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs overflow-x-auto">
          <button
            onClick={() => setStatusFilter("active")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
              statusFilter === "active"
                ? "bg-white text-emerald-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Aktif ({stats.activeCities})
          </button>
          <button
            onClick={() => setStatusFilter("inactive")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
              statusFilter === "inactive"
                ? "bg-white text-amber-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Nonaktif ({stats.inactiveCities})
          </button>
          <button
            onClick={() => setStatusFilter("deleted")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
              statusFilter === "deleted"
                ? "bg-white text-rose-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Terhapus ({stats.deletedCities})
          </button>
          <button
            onClick={() => setStatusFilter("all")}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 cursor-pointer ${
              statusFilter === "all"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-900"
            }`}
          >
            Semua ({cities.length})
          </button>
        </div>
      </div>

      {/* 5. Tabel Daftar Kota */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 sm:px-6">Wilayah Kota / Kabupaten</th>
                <th className="py-3.5 px-4">Provinsi</th>
                <th className="py-3.5 px-4">Koordinat Geografis</th>
                <th className="py-3.5 px-4 hidden lg:table-cell">Rekapitulasi Operasional</th>
                <th className="py-3.5 px-4">Status Wilayah</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                      <span>Memuat data wilayah kota...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredCities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2 max-w-sm mx-auto">
                      <Building2 className="w-8 h-8 text-slate-300" />
                      <p className="font-semibold text-slate-700">
                        {statusFilter === "deleted"
                          ? "Tidak ada kota dalam arsip Terhapus"
                          : "Tidak ada kota yang ditemukan"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {searchQuery
                          ? "Coba ubah kata kunci pencarian Anda."
                          : statusFilter === "deleted"
                          ? "Kota yang di-soft delete akan tercatat dan dapat dipulihkan melalui tab ini."
                          : "Tambahkan wilayah kota operasional baru untuk memulai."}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCities.map((city) => {
                  const isDeleted = Boolean(city.deleted_at);

                  return (
                    <tr
                      key={city.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isDeleted ? "bg-rose-50/30" : !city.is_active ? "bg-slate-50/40" : ""
                      }`}
                    >
                      {/* Nama Kota */}
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                              isDeleted
                                ? "bg-rose-100 text-rose-700"
                                : city.is_active
                                ? "bg-blue-100 text-blue-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {city.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{city.name}</span>
                              {city.activeDistributionsCount > 0 && !isDeleted && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200"
                                  title="Sedang ada penyaluran air aktif"
                                >
                                  {city.activeDistributionsCount} Misi Aktif
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              ID: {city.id.substring(0, 8)}...
                              {city.updated_at && (
                                <span> • Diperbarui: {new Date(city.updated_at).toLocaleDateString("id-ID")}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Provinsi */}
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {city.province || <span className="text-slate-400 italic">Belum diisi</span>}
                      </td>

                      {/* Koordinat */}
                      <td className="py-3.5 px-4">
                        {typeof city.latitude === "number" && typeof city.longitude === "number" ? (
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-mono">
                            <MapPin className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>
                              {city.latitude.toFixed(4)}, {city.longitude.toFixed(4)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Belum diatur</span>
                        )}
                      </td>

                      {/* Rekapitulasi Operasional */}
                      <td className="py-3.5 px-4 hidden lg:table-cell">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold"
                            title="Admin Kota Aktif"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            {city.adminCount} Admin
                          </span>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold"
                            title="Tim Lapangan (Petugas & Driver)"
                          >
                            <Users className="w-3 h-3" />
                            {city.officerCount + city.driverCount} Tim
                          </span>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-semibold"
                            title="Sumber Air"
                          >
                            <Waves className="w-3 h-3" />
                            {city.waterSourceCount} Sumber
                          </span>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold"
                            title="Laporan & Distribusi"
                          >
                            <ClipboardList className="w-3 h-3" />
                            {city.totalDistributionsCount} Distribusi
                          </span>
                        </div>
                      </td>

                      {/* Status Wilayah (Aktif / Nonaktif / Terhapus) */}
                      <td className="py-3.5 px-4">
                        {isDeleted ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <Trash2 className="w-3 h-3 text-rose-600" />
                            <span>Terhapus</span>
                          </span>
                        ) : city.is_active ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Aktif</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Nonaktif</span>
                          </span>
                        )}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1 justify-end">
                          {isDeleted ? (
                            // Aksi Kota Terhapus: Hanya tombol Pulihkan
                            <button
                              onClick={() => openRestoreModal(city)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                              title="Pulihkan wilayah ini kembali ke kategori Nonaktif"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Pulihkan</span>
                            </button>
                          ) : (
                            // Aksi Kota Aktif / Nonaktif
                            <>
                              <button
                                onClick={() => openEditModal(city)}
                                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                                title="Ubah Nama & Koordinat Kota"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => openToggleModal(city)}
                                className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                                  city.is_active
                                    ? "text-emerald-700 bg-emerald-50/80 hover:bg-emerald-100 border-emerald-200"
                                    : "text-slate-500 bg-slate-100 hover:bg-slate-200 border-slate-200"
                                }`}
                                title={
                                  city.is_active
                                    ? "Klik untuk menonaktifkan wilayah ini"
                                    : "Klik untuk mengaktifkan wilayah ini"
                                }
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => openDeleteModal(city)}
                                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                                title="Hapus Wilayah (Soft Delete)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ============================================================== */}
      {/* MODAL 1: TAMBAH KOTA BARU                                      */}
      {/* ============================================================== */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Tambah Wilayah Kota Operasional
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Pendaftaran wilayah baru BPBD untuk cakupan TIRTAKu
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Wilayah Kota / Kabupaten <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="Contoh: Kota Surakarta"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Provinsi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={createForm.province}
                  onChange={(e) => setCreateForm({ ...createForm, province: e.target.value })}
                  placeholder="Contoh: Jawa Tengah"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude (Lintang)
                  </label>
                  <input
                    type="text"
                    value={createForm.latitude}
                    onChange={(e) => setCreateForm({ ...createForm, latitude: e.target.value })}
                    placeholder="Contoh: -7.5666"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude (Bujur)
                  </label>
                  <input
                    type="text"
                    value={createForm.longitude}
                    onChange={(e) => setCreateForm({ ...createForm, longitude: e.target.value })}
                    placeholder="Contoh: 110.8166"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-400">
                Catatan: Koordinat bersifat opsional, namun jika diisi harus berpasangan (latitude dan longitude) serta berada di wilayah Indonesia.
              </p>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="create_is_active"
                  checked={createForm.is_active}
                  onChange={(e) => setCreateForm({ ...createForm, is_active: e.target.checked })}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                />
                <label htmlFor="create_is_active" className="text-xs text-slate-700 cursor-pointer font-medium">
                  Aktifkan wilayah operasional ini segera setelah pendaftaran
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingCreate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Wilayah Kota</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: EDIT WILAYAH KOTA                                     */}
      {/* ============================================================== */}
      {editCity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Ubah Data Wilayah Kota
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Memperbarui data {editCity.name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditCity(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Wilayah Kota / Kabupaten <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Provinsi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.province}
                  onChange={(e) => setEditForm({ ...editForm, province: e.target.value })}
                  placeholder="Contoh: Jawa Tengah"
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Latitude (Lintang)
                  </label>
                  <input
                    type="text"
                    value={editForm.latitude}
                    onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
                    placeholder="Kosongkan jika belum ada"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Longitude (Bujur)
                  </label>
                  <input
                    type="text"
                    value={editForm.longitude}
                    onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
                    placeholder="Kosongkan jika belum ada"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="edit_is_active"
                  checked={editForm.is_active}
                  onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 cursor-pointer"
                />
                <label htmlFor="edit_is_active" className="text-xs text-slate-700 cursor-pointer font-medium">
                  Status Wilayah Aktif
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditCity(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: TOGGLE STATUS AKTIF / NONAKTIF                         */}
      {/* ============================================================== */}
      {toggleCity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  toggleCity.is_active
                    ? "bg-amber-50 text-amber-600"
                    : "bg-emerald-50 text-emerald-600"
                }`}
              >
                <Power className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-slate-900">
                  {toggleCity.is_active
                    ? `Nonaktifkan Wilayah ${toggleCity.name}?`
                    : `Aktifkan Kembali Wilayah ${toggleCity.name}?`}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {toggleCity.is_active ? (
                    <>
                      Menonaktifkan wilayah akan <strong className="text-rose-600 font-semibold">mencabut hak akses operasional</strong> seluruh akun Administrator, Petugas, dan Driver di kota ini hingga diaktifkan kembali. Data dan akun tidak akan terhapus.
                    </>
                  ) : (
                    <>
                      Mengaktifkan kembali wilayah ini akan memulihkan akses operasional bagi seluruh akun pengguna aktif yang terdaftar di kota ini.
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Peringatan jika kota memiliki distribusi aktif */}
            {toggleCity.is_active && toggleCity.activeDistributionsCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">Peringatan Distribusi Aktif:</span>
                  <span>
                    Kota ini masih memiliki <strong>{toggleCity.activeDistributionsCount} misi distribusi air aktif</strong>. Database akan menolak penonaktifan jika misi tersebut belum diselesaikan atau dibatalkan.
                  </span>
                </div>
              </div>
            )}

            {toggleError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{toggleError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setToggleCity(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmToggle}
                disabled={isSubmittingToggle}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white transition-colors disabled:opacity-50 cursor-pointer ${
                  toggleCity.is_active
                    ? "bg-amber-600 hover:bg-amber-500"
                    : "bg-emerald-600 hover:bg-emerald-500"
                }`}
              >
                {isSubmittingToggle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {toggleCity.is_active ? "Ya, Nonaktifkan" : "Ya, Aktifkan Kembali"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: SOFT DELETE KOTA                                      */}
      {/* ============================================================== */}
      {deleteCity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-slate-900">
                  Hapus Wilayah {deleteCity.name}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Apakah Anda yakin ingin menghapus wilayah <strong className="text-slate-800">{deleteCity.name}</strong>?
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-100 text-xs text-rose-900 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-[11px] leading-relaxed">
                  <p className="font-bold text-rose-950">Konsekuensi Soft Delete:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-rose-800">
                    <li>Kota akan dipindahkan ke tab arsip <strong>Terhapus</strong>.</li>
                    <li>Akses seluruh akun admin, officer, dan driver kota ini akan dicabut.</li>
                    <li>Seluruh data historis laporan, armada, dan distribusi <strong>tetap tersimpan aman</strong>.</li>
                    <li>Kota terhapus dapat Anda pulihkan kembali sewaktu-waktu melalui tab Terhapus.</li>
                  </ul>
                </div>
              </div>
            </div>

            {deleteCity.activeDistributionsCount > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span className="text-[11px] leading-relaxed">
                  <strong>Peringatan Integritas:</strong> Kota ini tercatat masih memiliki <strong>{deleteCity.activeDistributionsCount} distribusi air aktif</strong>. Database akan menolak penghapusan sampai seluruh distribusi berstatus selesai atau dibatalkan.
                </span>
              </div>
            )}

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeleteCity(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isSubmittingDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {isSubmittingDelete && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus Wilayah (Soft Delete)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 5: PEMULIHAN KOTA (RESTORE)                               */}
      {/* ============================================================== */}
      {restoreCity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-bold text-sm text-slate-900">
                  Pulihkan Wilayah {restoreCity.name}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Wilayah <strong className="text-slate-800">{restoreCity.name}</strong> akan dikembalikan dari arsip Terhapus ke daftar kota.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-[11px] leading-relaxed">
                  <p className="font-bold text-emerald-950">Aturan Pemulihan:</p>
                  <p>
                    Kota yang dipulihkan akan masuk ke kategori <strong>Nonaktif</strong> secara default. Anda dapat mengaktifkannya kembali secara terpisah melalui tombol power toggle setelah operasional wilayah dipastikan siap.
                  </p>
                </div>
              </div>
            </div>

            {restoreError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{restoreError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRestoreCity(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                disabled={isSubmittingRestore}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {isSubmittingRestore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Pulihkan Wilayah</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
