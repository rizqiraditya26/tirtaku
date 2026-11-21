"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ShieldCheck,
  UserCheck,
  Truck,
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
  Users,
} from "lucide-react";
import type { UserListItem, City, UserRole } from "@/types/database";
import { ROLE_LABELS } from "@/types/database";

interface UsersStats {
  total: number;
  admin: number;
  officer: number;
  driver: number;
  active: number;
  inactive: number;
}

export function SuperadminUsersManagement() {
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [stats, setStats] = useState<UsersStats>({
    total: 0,
    admin: 0,
    officer: 0,
    driver: 0,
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

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<UserListItem | null>(null);
  const [editUser, setEditUser] = useState<UserListItem | null>(null);
  const [toggleUser, setToggleUser] = useState<UserListItem | null>(null);

  // Form states - Create User
  const [createForm, setCreateForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    city_id: "",
    role: "admin" as "admin" | "officer" | "driver",
  });
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Form states - Edit User
  const [editForm, setEditForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    city_id: "",
    role: "admin" as "admin" | "officer" | "driver",
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Toggle status loading
  const [isSubmittingToggle, setIsSubmittingToggle] = useState(false);

  const refreshUsers = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/superadmin/users", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data pengguna.");
      }

      setUsers(data.users || []);
      setCities(data.cities || []);
      setStats(
        data.stats || {
          total: 0,
          admin: 0,
          officer: 0,
          driver: 0,
          active: 0,
          inactive: 0,
        }
      );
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
          throw new Error(data.error || "Gagal memuat data pengguna.");
        }

        setUsers(data.users || []);
        setCities(data.cities || []);
        setStats(
          data.stats || {
            total: 0,
            admin: 0,
            officer: 0,
            driver: 0,
            active: 0,
            inactive: 0,
          }
        );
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

  // Filtered & sorted users calculation
  // Urutan default: Hierarki Role: Admin (1) -> Officer (2) -> Driver (3), sekunder created_at DESC
  const filteredUsers = useMemo(() => {
    const ROLE_PRIORITY: Record<string, number> = {
      admin: 1,
      officer: 2,
      driver: 3,
    };

    const list = users.filter((user) => {
      // Search
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        user.full_name?.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        user.phone?.includes(q) ||
        user.city_name?.toLowerCase().includes(q);

      // City filter
      const matchCity = cityFilter === "all" || user.city_id === cityFilter;

      // Role filter
      const matchRole = roleFilter === "all" || user.role === roleFilter;

      // Status filter
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? user.is_active : !user.is_active);

      return matchSearch && matchCity && matchRole && matchStatus;
    });

    return list.sort((a, b) => {
      const orderA = ROLE_PRIORITY[a.role] ?? 99;
      const orderB = ROLE_PRIORITY[b.role] ?? 99;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return (
        new Date(b.created_at || 0).getTime() -
        new Date(a.created_at || 0).getTime()
      );
    });
  }, [users, searchQuery, cityFilter, roleFilter, statusFilter]);

  // Handle Create User Submit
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
        throw new Error(data.error || "Gagal membuat akun pengguna.");
      }

      setAlert({
        type: "success",
        message: `Akun ${createForm.full_name} (${ROLE_LABELS[createForm.role]}) berhasil dibuat.`,
      });

      const firstActiveCity = cities.find((c) => c.is_active && !c.deleted_at);
      setCreateForm({
        full_name: "",
        email: "",
        password: "",
        phone: "",
        city_id: firstActiveCity?.id || "",
        role: "admin",
      });
      setIsCreateOpen(false);
      refreshUsers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal membuat pengguna.";
      setCreateError(msg);
    } finally {
      setIsSubmittingCreate(false);
    }
  }

  // Handle Edit User Open
  function openEditModal(user: UserListItem) {
    setEditUser(user);
    setEditForm({
      full_name: user.full_name || "",
      email: user.email || "",
      phone: user.phone || "",
      city_id: user.city_id || "",
      role: (user.role === "superadmin" ? "admin" : user.role) as "admin" | "officer" | "driver",
    });
    setEditError(null);
  }

  // Handle Edit User Submit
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
        throw new Error(data.error || "Gagal memperbarui data pengguna.");
      }

      setAlert({
        type: "success",
        message: `Data pengguna ${editForm.full_name} berhasil diperbarui.`,
      });
      setEditUser(null);
      refreshUsers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal memperbarui pengguna.";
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
        message: `Akun ${
          toggleUser.full_name || toggleUser.email
        } berhasil ${newStatus ? "diaktifkan kembali" : "dinonaktifkan"}.`,
      });
      setToggleUser(null);
      refreshUsers();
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

  // Helper render role badge
  function renderRoleBadge(role: UserRole) {
    switch (role) {
      case "admin":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <ShieldCheck className="w-3.5 h-3.5 text-purple-600" />
            Administrator
          </span>
        );
      case "officer":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
            Petugas (Officer)
          </span>
        );
      case "driver":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Truck className="w-3.5 h-3.5 text-amber-600" />
            Pengemudi (Driver)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200">
            {role}
          </span>
        );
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
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Kelola akun operasional Administrator, Petugas, dan Pengemudi di seluruh kota/kabupaten terdaftar.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={refreshUsers}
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
                role: "admin",
              });
              setCreateError(null);
              setIsCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-sm"
          >
            <UserPlus className="w-4 h-4 text-amber-400" />
            <span>Tambah Pengguna</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik Pengguna */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {/* Total Pengguna */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Total Akun
            </span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{stats.total}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Semua role operasional</p>
        </div>

        {/* Total Admin */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Admin
            </span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-700">{stats.admin}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Administrator kota</p>
        </div>

        {/* Total Officer */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Petugas
            </span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-700">{stats.officer}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Petugas lapangan</p>
        </div>

        {/* Total Driver */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Pengemudi
            </span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Truck className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{stats.driver}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Sopir tangki air</p>
        </div>

        {/* Akun Aktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Aktif
            </span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{stats.active}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Dapat login</p>
        </div>

        {/* Akun Nonaktif */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Nonaktif
            </span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Power className="w-3.5 h-3.5" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600">{stats.inactive}</p>
          <p className="text-[11px] text-gray-400 mt-0.5">Akses ditangguhkan</p>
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

          {/* Filter Role */}
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "all" | UserRole)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
          >
            <option value="all">Semua Role</option>
            <option value="admin">Administrator</option>
            <option value="officer">Petugas (Officer)</option>
            <option value="driver">Pengemudi (Driver)</option>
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

      {/* Tabel Pengguna */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center">
            <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-3" />
            <p className="text-sm text-gray-500 font-medium">
              Memuat data pengguna operasional...
            </p>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-gray-800">
              Tidak ada pengguna ditemukan
            </h3>
            <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
              Tidak ada data akun pengguna yang cocok dengan kriteria pencarian atau filter yang dipilih.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4 sm:px-6">Nama &amp; Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Wilayah Operasional</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Nomor Telepon</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 hidden md:table-cell">Dibuat</th>
                  <th className="py-3 px-4 sm:px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    {/* Nama & Email */}
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 ${
                            user.role === "admin"
                              ? "bg-purple-100 text-purple-800"
                              : user.role === "officer"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {(user.full_name || user.email)
                            .substring(0, 2)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-900 truncate">
                            {user.full_name || "-"}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td className="py-3.5 px-4">
                      {renderRoleBadge(user.role)}
                    </td>

                    {/* Wilayah / Kota */}
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200">
                        <Building2 className="w-3 h-3 text-slate-500" />
                        {user.city_name || "Nasional"}
                      </span>
                    </td>

                    {/* Telepon */}
                    <td className="py-3.5 px-4 hidden sm:table-cell text-xs text-gray-600">
                      {user.phone ? (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-gray-400" />
                          {user.phone}
                        </span>
                      ) : (
                        <span className="text-gray-400 italic">Belum diisi</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {user.is_active ? (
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
                      {formatDate(user.created_at)}
                    </td>

                    {/* Aksi */}
                    <td className="py-3.5 px-4 sm:px-6 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setDetailUser(user)}
                          className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Lihat Detail Pengguna"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => openEditModal(user)}
                          className="p-1.5 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                          title="Edit Pengguna"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setToggleUser(user)}
                          className={`p-1.5 rounded-lg transition-colors ${
                            user.is_active
                              ? "text-gray-500 hover:text-rose-600 hover:bg-rose-50"
                              : "text-gray-500 hover:text-emerald-600 hover:bg-emerald-50"
                          }`}
                          title={
                            user.is_active
                              ? "Nonaktifkan Akun"
                              : "Aktifkan Akun"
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

      {/* Modal Tambah Pengguna */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Tambah Pengguna Operasional</h3>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
              {createError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Role Selection */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Pilih Role Pengguna *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center cursor-pointer transition-all ${
                      createForm.role === "admin"
                        ? "border-purple-500 bg-purple-50/60 ring-1 ring-purple-500 text-purple-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="admin"
                      checked={createForm.role === "admin"}
                      onChange={() => setCreateForm({ ...createForm, role: "admin" })}
                      className="sr-only"
                    />
                    <ShieldCheck className="w-5 h-5 mb-1 text-purple-600" />
                    <span className="text-xs font-bold">Admin</span>
                    <span className="text-[10px] text-gray-500">Pimpinan Kota</span>
                  </label>

                  <label
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center cursor-pointer transition-all ${
                      createForm.role === "officer"
                        ? "border-blue-500 bg-blue-50/60 ring-1 ring-blue-500 text-blue-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="officer"
                      checked={createForm.role === "officer"}
                      onChange={() => setCreateForm({ ...createForm, role: "officer" })}
                      className="sr-only"
                    />
                    <UserCheck className="w-5 h-5 mb-1 text-blue-600" />
                    <span className="text-xs font-bold">Petugas</span>
                    <span className="text-[10px] text-gray-500">Operasional</span>
                  </label>

                  <label
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center cursor-pointer transition-all ${
                      createForm.role === "driver"
                        ? "border-amber-500 bg-amber-50/60 ring-1 ring-amber-500 text-amber-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="driver"
                      checked={createForm.role === "driver"}
                      onChange={() => setCreateForm({ ...createForm, role: "driver" })}
                      className="sr-only"
                    />
                    <Truck className="w-5 h-5 mb-1 text-amber-600" />
                    <span className="text-xs font-bold">Pengemudi</span>
                    <span className="text-[10px] text-gray-500">Sopir Tangki</span>
                  </label>
                </div>
              </div>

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
                  placeholder="pengguna@tirtaku.id"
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
                  <span>Kewenangan Role {ROLE_LABELS[createForm.role]}</span>
                </p>
                <p className="text-amber-700">
                  {createForm.role === "admin" &&
                    "Administrator dapat mengelola akun petugas & pengemudi, armada, serta operasional di kotanya."}
                  {createForm.role === "officer" &&
                    "Petugas dapat mencatat sumber air, laporan kekeringan, dan membuat penugasan distribusi."}
                  {createForm.role === "driver" &&
                    "Pengemudi bertugas mengantar air bersih dan memperbarui status distribusi yang ditugaskan."}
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

      {/* Modal Edit Pengguna */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-amber-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Edit Pengguna Operasional
                </h3>
              </div>
              <button
                onClick={() => setEditUser(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-5 space-y-4 max-h-[85vh] overflow-y-auto">
              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Role Selection */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Role Pengguna
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <label
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      editForm.role === "admin"
                        ? "border-purple-500 bg-purple-50/60 ring-1 ring-purple-500 text-purple-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit-role"
                      value="admin"
                      checked={editForm.role === "admin"}
                      onChange={() => setEditForm({ ...editForm, role: "admin" })}
                      className="sr-only"
                    />
                    <ShieldCheck className="w-4 h-4 mb-1 text-purple-600" />
                    <span className="text-xs font-bold">Admin</span>
                  </label>

                  <label
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      editForm.role === "officer"
                        ? "border-blue-500 bg-blue-50/60 ring-1 ring-blue-500 text-blue-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit-role"
                      value="officer"
                      checked={editForm.role === "officer"}
                      onChange={() => setEditForm({ ...editForm, role: "officer" })}
                      className="sr-only"
                    />
                    <UserCheck className="w-4 h-4 mb-1 text-blue-600" />
                    <span className="text-xs font-bold">Petugas</span>
                  </label>

                  <label
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                      editForm.role === "driver"
                        ? "border-amber-500 bg-amber-50/60 ring-1 ring-amber-500 text-amber-900"
                        : "border-slate-200 hover:bg-slate-50 text-gray-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit-role"
                      value="driver"
                      checked={editForm.role === "driver"}
                      onChange={() => setEditForm({ ...editForm, role: "driver" })}
                      className="sr-only"
                    />
                    <Truck className="w-4 h-4 mb-1 text-amber-600" />
                    <span className="text-xs font-bold">Pengemudi</span>
                  </label>
                </div>
              </div>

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

      {/* Modal Detail Pengguna */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-sm text-gray-900">
                  Detail Pengguna Operasional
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
                <div
                  className={`w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center shrink-0 ${
                    detailUser.role === "admin"
                      ? "bg-purple-100 text-purple-800"
                      : detailUser.role === "officer"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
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
                  <span className="text-gray-500">Role Sistem:</span>
                  <span>{renderRoleBadge(detailUser.role)}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Wilayah:</span>
                  <span className="font-semibold text-blue-600">
                    {detailUser.city_name || "Nasional"}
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
                    {detailUser.is_active ? "● Aktif" : "● Nonaktif"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">Tanggal Terdaftar:</span>
                  <span className="font-semibold text-gray-900">
                    {formatDate(detailUser.created_at)}
                  </span>
                </div>
                <div className="flex flex-col gap-1 py-1.5 border-b border-slate-100">
                  <span className="text-gray-500">User ID (Auth):</span>
                  <span className="font-mono text-[11px] text-gray-600 bg-slate-100 p-1.5 rounded select-all break-all">
                    {detailUser.id}
                  </span>
                </div>
                {detailUser.created_by && (
                  <div className="flex flex-col gap-1 py-1.5">
                    <span className="text-gray-500">Dibuat Oleh (Creator ID):</span>
                    <span className="font-mono text-[11px] text-gray-600 bg-slate-100 p-1.5 rounded select-all break-all">
                      {detailUser.created_by}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailUser;
                    setDetailUser(null);
                    openEditModal(target);
                  }}
                  className="text-xs font-semibold text-amber-600 hover:text-amber-800"
                >
                  Edit Akun Ini
                </button>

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
                {toggleUser.is_active ? "Nonaktifkan Akun?" : "Aktifkan Akun?"}
              </h3>

              <p className="text-xs text-gray-500 leading-relaxed">
                {toggleUser.is_active
                  ? `Akun ${toggleUser.full_name || toggleUser.email} (${ROLE_LABELS[toggleUser.role]}) tidak akan dapat login ke sistem hingga diaktifkan kembali.`
                  : `Akun ${toggleUser.full_name || toggleUser.email} (${ROLE_LABELS[toggleUser.role]}) akan dapat kembali login dan menjalankan tugas operasional.`}
              </p>

              {toggleUser.role === "driver" && toggleUser.is_active && (
                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 text-left">
                  <p className="font-semibold">Catatan Pengemudi:</p>
                  <p className="text-amber-700">
                    Penonaktifan akan ditolak oleh sistem jika pengemudi masih memiliki tugas distribusi aktif berstatus dijadwalkan atau proses.
                  </p>
                </div>
              )}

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
