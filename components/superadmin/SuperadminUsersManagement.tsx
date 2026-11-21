"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ShieldCheck,
  UserPlus,
  Search,
  RotateCw,
  Eye,
  Pencil,
  Power,
  AlertCircle,
  CheckCircle2,
  X,
  Phone,
  Loader2,
  Info,
  Building2,
} from "lucide-react";
import type { UserListItem, City } from "@/types/database";

interface AdminStats {
  total: number;
  active: number;
  inactive: number;
}

export function SuperadminUsersManagement() {
  const [admins, setAdmins] = useState<UserListItem[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    active: 0,
    inactive: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [alert, setAlert] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Auto-dismiss notifikasi setelah 6 detik
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => {
      setAlert(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [alert]);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<UserListItem | null>(null);
  const [editUser, setEditUser] = useState<UserListItem | null>(null);
  const [toggleUser, setToggleUser] = useState<UserListItem | null>(null);

  // Form states - Create Admin
  const [createForm, setCreateForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    city_id: "",
  });
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Form states - Edit Admin
  const [editForm, setEditForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    city_id: "",
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Toggle status loading
  const [isSubmittingToggle, setIsSubmittingToggle] = useState(false);

  const refreshAdmins = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/superadmin/users", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data administrator.");
      }

      setAdmins(data.users || []);
      setCities(data.cities || []);
      setStats(data.stats || { total: 0, active: 0, inactive: 0 });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data.";
      setAlert({ type: "error", message: msg });
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        const res = await fetch("/api/superadmin/users", { cache: "no-store" });
        const data = await res.json();

        if (ignore) return;
        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data administrator.");
        }

        setAdmins(data.users || []);
        setCities(data.cities || []);
        setStats(data.stats || { total: 0, active: 0, inactive: 0 });
      } catch (err: unknown) {
        if (ignore) return;
        const msg =
          err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data.";
        setAlert({ type: "error", message: msg });
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    initialLoad();

    return () => {
      ignore = true;
    };
  }, []);

  // Filtered admins calculation
  const filteredAdmins = useMemo(() => {
    return admins.filter((admin) => {
      // Search
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        admin.full_name?.toLowerCase().includes(q) ||
        admin.email.toLowerCase().includes(q) ||
        admin.phone?.includes(q) ||
        admin.city_name?.toLowerCase().includes(q);

      // City filter
      const matchCity =
        cityFilter === "all" || admin.city_id === cityFilter;

      // Status filter
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? admin.is_active : !admin.is_active);

      return matchSearch && matchCity && matchStatus;
    });
  }, [admins, searchQuery, cityFilter, statusFilter]);

  // Handle Create Admin Submit
  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setIsSubmittingCreate(true);

    try {
      const res = await fetch("/api/superadmin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat akun Administrator.");
      }

      setAlert({
        type: "success",
        message: `Akun Administrator ${createForm.full_name} berhasil dibuat.`,
      });

      setCreateForm({
        full_name: "",
        email: "",
        password: "",
        phone: "",
        city_id: "",
      });
      setIsCreateOpen(false);
      refreshAdmins();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat admin.";
      setCreateError(msg);
    } finally {
      setIsSubmittingCreate(false);
    }
  }

  // Handle Edit Admin Open
  function openEditModal(admin: UserListItem) {
    setEditUser(admin);
    setEditForm({
      full_name: admin.full_name || "",
      email: admin.email || "",
      phone: admin.phone || "",
      city_id: admin.city_id || "",
    });
    setEditError(null);
  }

  // Handle Edit Admin Submit
  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;

    setEditError(null);
    setIsSubmittingEdit(true);

    try {
      const res = await fetch(`/api/superadmin/users/${editUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui data Administrator.");
      }

      setAlert({
        type: "success",
        message: `Data Administrator ${editForm.full_name} berhasil diperbarui.`,
      });
      setEditUser(null);
      refreshAdmins();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui admin.";
      setEditError(msg);
    } finally {
      setIsSubmittingEdit(false);
    }
  }

  // Handle Toggle Status
  async function handleToggleStatus() {
    if (!toggleUser) return;

    setIsSubmittingToggle(true);
    const newStatus = !toggleUser.is_active;

    try {
      const res = await fetch(`/api/superadmin/users/${toggleUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: newStatus }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah status akun.");
      }

      setAlert({
        type: "success",
        message: `Akun Administrator ${
          toggleUser.full_name || toggleUser.email
        } berhasil ${newStatus ? "diaktifkan kembali" : "dinonaktifkan"}.`,
      });
      setToggleUser(null);
      refreshAdmins();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengubah status akun.";
      setAlert({ type: "error", message: msg });
    } finally {
      setIsSubmittingToggle(false);
    }
  }

  function formatDate(isoString: string) {
    if (!isoString) return "-";
    try {
      const d = new Date(isoString);
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(d);
    } catch {
      return isoString;
    }
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification (Floating Top-Right, Auto-dismiss 6 Detik) */}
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
              className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Header Halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
              Tingkat Nasional
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Manajemen Administrator
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Kelola akun pimpinan operasional Administrator di seluruh
            kota/kabupaten di Indonesia.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={refreshAdmins}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors shadow-2xs disabled:opacity-50"
            title="Muat ulang data"
          >
            <RotateCw
              className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>Segarkan</span>
          </button>

          <button
            onClick={() => {
              const firstActiveCity = cities.find((c) => c.is_active && !c.deleted_at);
              setCreateForm({
                full_name: "",
                email: "",
                password: "",
                phone: "",
                city_id: firstActiveCity?.id || "",
              });
              setCreateError(null);
              setIsCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm"
          >
            <UserPlus className="w-4 h-4 text-amber-400" />
            <span>Tambah Administrator</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Administrator */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Total Administrator
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{stats.total}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Akun admin kota terdaftar
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Admin Aktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {stats.active}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">Memiliki akses penuh</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Admin Nonaktif
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Power className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600">
            {stats.inactive}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">Akses dinonaktifkan</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Kota Terdaftar
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {cities.length}
          </p>
          <p className="text-[11px] text-gray-400 mt-0.5">Cakupan operasional</p>
        </div>
      </div>

      {/* Filter & Pencarian */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama, email, kota, atau nomor telepon..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filter Kota */}
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
          >
            <option value="all">Semua Kota ({cities.length})</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {/* Filter Status */}
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "active" | "inactive")
            }
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>
      </div>

      {/* Tabel Administrator */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center">
            <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-3" />
            <p className="text-sm text-gray-500 font-medium">
              Memuat data administrator...
            </p>
          </div>
        ) : filteredAdmins.length === 0 ? (
          <div className="p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-gray-800">
              Tidak ada Administrator ditemukan
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              Tidak ada data akun administrator yang cocok dengan kata kunci atau
              filter yang dipilih.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 sm:px-6">Nama &amp; Email</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Nomor Telepon</th>
                  <th className="py-3 px-4">Wilayah Operasional</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 hidden md:table-cell">Dibuat</th>
                  <th className="py-3 px-4 sm:px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAdmins.map((admin) => (
                  <tr
                    key={admin.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Nama & Email */}
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0">
                          {(admin.full_name || admin.email)
                            .substring(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 truncate">
                            {admin.full_name || "-"}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {admin.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Telepon */}
                    <td className="py-3.5 px-4 hidden sm:table-cell text-xs text-gray-600">
                      {admin.phone ? (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-gray-400" />
                          {admin.phone}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Belum diisi</span>
                      )}
                    </td>

                    {/* Wilayah / Kota */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        <Building2 className="w-3 h-3" />
                        {admin.city_name || "Kota Semarang"}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {admin.is_active ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          Nonaktif
                        </span>
                      )}
                    </td>

                    {/* Tanggal */}
                    <td className="py-3.5 px-4 hidden md:table-cell text-xs text-gray-500">
                      {formatDate(admin.created_at)}
                    </td>

                    {/* Aksi */}
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setDetailUser(admin)}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Lihat Detail Administrator"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => openEditModal(admin)}
                          className="p-1.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                          title="Edit Administrator"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setToggleUser(admin)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            admin.is_active
                              ? "text-gray-500 hover:text-rose-600 hover:bg-rose-50"
                              : "text-gray-500 hover:text-emerald-600 hover:bg-emerald-50"
                          }`}
                          title={
                            admin.is_active
                              ? "Nonaktifkan Administrator"
                              : "Aktifkan Administrator"
                          }
                        >
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah Administrator */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Tambah Administrator Kota</h3>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={createForm.full_name}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, full_name: e.target.value })
                  }
                  placeholder="cth. Ir. Budi Wicaksono"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Akun *
                </label>
                <input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                  placeholder="admin@bpbd.kotatujuan.go.id"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Password Awal *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={createForm.password}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, password: e.target.value })
                  }
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nomor Telepon *
                </label>
                <input
                  type="tel"
                  required
                  value={createForm.phone}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, phone: e.target.value })
                  }
                  placeholder="cth. 081234567890"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Wilayah Kota Penugasan *
                </label>
                <select
                  required
                  value={createForm.city_id}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, city_id: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                >
                  <option value="">Pilih Kota Aktif...</option>
                  {cities
                    .filter((c) => c.is_active && !c.deleted_at)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.province ? `(${c.province})` : ""}
                      </option>
                    ))}
                </select>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 space-y-1">
                <p className="font-semibold flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-amber-600" />
                  <span>Kewenangan Administrator</span>
                </p>
                <p className="text-amber-700">
                  Akun ini akan memiliki wewenang mengelola petugas (officer) dan
                  pengemudi (driver) hanya di dalam kota yang ditugaskan.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {isSubmittingCreate ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>
                    {isSubmittingCreate ? "Menyimpan..." : "Buat Akun"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Administrator */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Edit Administrator
                </h3>
              </div>
              <button
                onClick={() => setEditUser(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.full_name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, full_name: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Akun *
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nomor Telepon
                </label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm({ ...editForm, phone: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Wilayah Kota Penugasan
                </label>
                <select
                  value={editForm.city_id}
                  onChange={(e) =>
                    setEditForm({ ...editForm, city_id: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                >
                  {cities
                    .filter((c) => c.is_active && !c.deleted_at)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.province ? `(${c.province})` : ""}
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 transition-colors disabled:opacity-50"
                >
                  {isSubmittingEdit && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {isSubmittingEdit ? "Menyimpan..." : "Simpan Perubahan"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Administrator */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Detail Administrator
                </h3>
              </div>
              <button
                onClick={() => setDetailUser(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 font-bold text-sm flex items-center justify-center shrink-0">
                  {(detailUser.full_name || detailUser.email)
                    .substring(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <h4 className="font-bold text-gray-900 text-sm">
                    {detailUser.full_name || "-"}
                  </h4>
                  <p className="text-gray-500">{detailUser.email}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Role:</span>
                  <span className="font-semibold text-gray-900">
                    Administrator
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Wilayah:</span>
                  <span className="font-semibold text-blue-600">
                    {detailUser.city_name || "Kota Semarang"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Nomor Telepon:</span>
                  <span className="font-semibold text-gray-900">
                    {detailUser.phone || "-"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Status Akun:</span>
                  <span
                    className={`font-semibold ${
                      detailUser.is_active ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {detailUser.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-gray-500">Tanggal Terdaftar:</span>
                  <span className="font-semibold text-gray-900">
                    {formatDate(detailUser.created_at)}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => setDetailUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Toggle Status Akun */}
      {toggleUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 text-center space-y-3">
              <div
                className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center ${
                  toggleUser.is_active
                    ? "bg-rose-100 text-rose-600"
                    : "bg-emerald-100 text-emerald-600"
                }`}
              >
                <Power className="w-6 h-6" />
              </div>

              <h3 className="font-bold text-gray-900 text-base">
                {toggleUser.is_active
                  ? "Nonaktifkan Administrator?"
                  : "Aktifkan Administrator?"}
              </h3>

              <p className="text-xs text-gray-500 leading-relaxed">
                {toggleUser.is_active
                  ? `Akun ${toggleUser.full_name || toggleUser.email} tidak akan dapat login atau mengelola wilayah ${toggleUser.city_name} hingga diaktifkan kembali.`
                  : `Akun ${toggleUser.full_name || toggleUser.email} akan dapat kembali login dan menjalankan tugas Administrator di ${toggleUser.city_name}.`}
              </p>

              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setToggleUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleToggleStatus}
                  disabled={isSubmittingToggle}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                    toggleUser.is_active
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {isSubmittingToggle && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {isSubmittingToggle
                      ? "Memproses..."
                      : toggleUser.is_active
                      ? "Ya, Nonaktifkan"
                      : "Ya, Aktifkan"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
