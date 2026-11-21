"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Users,
  UserPlus,
  ShieldCheck,
  UserCheck,
  Truck,
  Activity,
  Search,
  RotateCw,
  Eye,
  EyeOff,
  Pencil,
  Power,
  AlertCircle,
  CheckCircle2,
  X,
  Phone,
  MapPin,
  Loader2,
  Info,
} from "lucide-react";
import type { UserListItem, UserRole } from "@/types/database";
import { ROLE_LABELS } from "@/types/database";

interface UsersStats {
  total: number;
  admin: number;
  officer: number;
  driver: number;
  active: number;
  inactive: number;
}

export function UsersManagement() {
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [stats, setStats] = useState<UsersStats>({
    total: 0,
    admin: 0,
    officer: 0,
    driver: 0,
    active: 0,
    inactive: 0,
  });
  const [cityName, setCityName] = useState("Kota Semarang");
  const [currentAdminId, setCurrentAdminId] = useState("");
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
    }, 5000);
    return () => clearTimeout(timer);
  }, [alert]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<UserListItem | null>(null);
  const [editUser, setEditUser] = useState<UserListItem | null>(null);
  const [toggleUser, setToggleUser] = useState<UserListItem | null>(null);

  // Form states - Create
  const [createForm, setCreateForm] = useState({
    full_name: "",
    email: "",
    password: "",
    phone: "",
    role: "officer" as "officer" | "driver",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Form states - Edit
  const [editForm, setEditForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    role: "officer" as "officer" | "driver",
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Toggle status loading
  const [isSubmittingToggle, setIsSubmittingToggle] = useState(false);

  const refreshUsers = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data pengguna.");
      }

      setUsers(data.users || []);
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
      if (data.city?.name) {
        setCityName(data.city.name);
      }
      if (data.currentAdminId) {
        setCurrentAdminId(data.currentAdminId);
      }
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
        const res = await fetch("/api/admin/users", { cache: "no-store" });
        const data = await res.json();

        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data pengguna.");
        }

        setUsers(data.users || []);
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
        if (data.city?.name) {
          setCityName(data.city.name);
        }
        if (data.currentAdminId) {
          setCurrentAdminId(data.currentAdminId);
        }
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

  // Filtered & sorted users calculation (Urutan default: Admin -> Officer -> Driver)
  const filteredUsers = useMemo(() => {
    const ROLE_PRIORITY: Record<string, number> = {
      admin: 1,
      officer: 2,
      driver: 3,
    };

    const list = users.filter((user) => {
      // Search filter
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        user.full_name?.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        user.phone?.includes(q);

      // Role filter
      const matchRole = roleFilter === "all" || user.role === roleFilter;

      // Status filter
      const matchStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? user.is_active : !user.is_active);

      return matchSearch && matchRole && matchStatus;
    });

    // Urutan default role: Admin -> Officer -> Driver, sekunder: created_at terbaru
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
  }, [users, searchQuery, roleFilter, statusFilter]);

  // Handle Create User Submit
  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setIsSubmittingCreate(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat pengguna baru.");
      }

      // Berhasil
      setAlert({
        type: "success",
        message: `Akun ${createForm.full_name} (${ROLE_LABELS[createForm.role]}) berhasil dibuat.`,
      });

      // Reset form & tutup modal
      setCreateForm({
        full_name: "",
        email: "",
        password: "",
        phone: "",
        role: "officer",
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
      role: (user.role === "admin" ? "officer" : user.role) as "officer" | "driver",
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
      const payload: Record<string, string> = {
        full_name: editForm.full_name,
        email: editForm.email,
        phone: editForm.phone,
      };

      // Hanya kirim role jika target bukan admin
      if (editUser.role !== "admin") {
        payload.role = editForm.role;
      }

      const res = await fetch(`/api/admin/users/${editUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui pengguna.");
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

  // Handle Toggle Status Submit
  async function handleToggleStatus() {
    if (!toggleUser) return;

    setIsSubmittingToggle(true);
    const newStatus = !toggleUser.is_active;

    try {
      const res = await fetch(`/api/admin/users/${toggleUser.id}`, {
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
        message: `Akun ${toggleUser.full_name || toggleUser.email} berhasil ${
          newStatus ? "diaktifkan kembali" : "dinonaktifkan"
        }.`,
      });
      setToggleUser(null);
      refreshUsers();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengubah status akun.";
      setAlert({ type: "error", message: msg });
    } finally {
      setIsSubmittingToggle(false);
    }
  }

  // Format tanggal Indonesia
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Manajemen Pengguna
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
              <MapPin className="w-3 h-3" />
              {cityName}
            </span>
          </div>
          <p className="text-sm text-gray-500">
            Kelola akun petugas operasional dan armada pengemudi distribusi air bersih BPBD.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => refreshUsers()}
            disabled={isRefreshing || isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors shadow-2xs disabled:opacity-50"
            title="Muat ulang data"
          >
            <RotateCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-blue-600" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            onClick={() => {
              setCreateError(null);
              setIsCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-all duration-150 shadow-xs hover:shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Pengguna (Stat Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* Total */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              Total Akun
            </span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Pengguna terdaftar</p>
        </div>

        {/* Admin */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              Admin
            </span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-700">{stats.admin}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Pengelola sistem</p>
        </div>

        {/* Officer */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              Officer
            </span>
            <UserCheck className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-blue-700">{stats.officer}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Petugas operasional</p>
        </div>

        {/* Driver */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              Driver
            </span>
            <Truck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700">{stats.driver}</div>
          <p className="text-[11px] text-gray-400 mt-0.5">Pengemudi armada</p>
        </div>

        {/* Status */}
        <div className="col-span-2 lg:col-span-1 bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center justify-between text-gray-500 mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">
              Status
            </span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-emerald-700">
              {stats.active}
            </span>
            <span className="text-xs text-gray-400">Aktif</span>
            <span className="text-gray-300">/</span>
            <span className="text-xl font-bold text-rose-700">
              {stats.inactive}
            </span>
            <span className="text-xs text-gray-400">Nonaktif</span>
          </div>
          <p className="text-[11px] text-gray-400 mt-0.5">Kondisi akun pengguna</p>
        </div>
      </div>

      {/* Pencarian & Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3 sm:space-y-0 sm:flex sm:items-center sm:gap-4 sm:justify-between">
        {/* Search input */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama, email, atau telepon..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-9.5 pr-8 text-sm bg-slate-50 border border-slate-200 rounded-lg outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all placeholder:text-gray-400"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Role & Status */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Role select */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-gray-500 font-medium">Role:</span>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "all" | UserRole)}
              className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="all">Semua Role</option>
              <option value="admin">Administrator</option>
              <option value="officer">Officer (Petugas)</option>
              <option value="driver">Driver (Pengemudi)</option>
            </select>
          </div>

          {/* Status select */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-gray-500 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "active" | "inactive")
              }
              className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-gray-700 outline-none focus:border-blue-500"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>

          {/* Reset filter button */}
          {(searchQuery || roleFilter !== "all" || statusFilter !== "all") && (
            <button
              onClick={() => {
                setSearchQuery("");
                setRoleFilter("all");
                setStatusFilter("all");
              }}
              className="h-9 px-2.5 text-xs font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
            >
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Tabel Pengguna */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-gray-600 uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-4 sm:px-6">Pengguna</th>
                <th className="py-3.5 px-4 hidden sm:table-cell">Kontak</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 hidden md:table-cell">Terdaftar</th>
                <th className="py-3.5 px-4 sm:px-6 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                      <span className="text-xs">Memuat data pengguna...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Users className="w-8 h-8 text-gray-300" />
                      <span className="font-medium text-gray-700">
                        Tidak ada pengguna ditemukan
                      </span>
                      <span className="text-xs text-gray-400">
                        {searchQuery || roleFilter !== "all" || statusFilter !== "all"
                          ? "Coba ubah kata kunci pencarian atau reset filter."
                          : "Belum ada akun petugas atau driver yang dibuat."}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isCurrentAdmin = user.id === currentAdminId;
                  const isUserAdmin = user.role === "admin";
                  const isOtherAdmin = isUserAdmin && !isCurrentAdmin;

                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      {/* Nama & Email */}
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                            {(user.full_name || user.email)
                              .substring(0, 2)
                              .toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900 truncate">
                                {user.full_name || "-"}
                              </span>
                              {isCurrentAdmin && (
                                <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.2 rounded font-medium border border-blue-200">
                                  Anda
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-gray-500 block truncate">
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Nomor Telepon */}
                      <td className="py-3.5 px-4 hidden sm:table-cell text-gray-600 text-xs">
                        {user.phone ? (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-gray-400" />
                            {user.phone}
                          </span>
                        ) : (
                          <span className="text-gray-400 italic">Belum diisi</span>
                        )}
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-4">
                        {user.role === "admin" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                            <ShieldCheck className="w-3 h-3" />
                            Admin
                          </span>
                        )}
                        {user.role === "officer" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <UserCheck className="w-3 h-3" />
                            Officer
                          </span>
                        )}
                        {user.role === "driver" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <Truck className="w-3 h-3" />
                            Driver
                          </span>
                        )}
                      </td>

                      {/* Status Akun */}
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

                      {/* Tanggal Dibuat */}
                      <td className="py-3.5 px-4 hidden md:table-cell text-xs text-gray-500">
                        {formatDate(user.created_at)}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 sm:px-6 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Detail Button */}
                          <button
                            onClick={() => setDetailUser(user)}
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Lihat Detail"
                            aria-label="Lihat Detail"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Edit Button */}
                          <button
                            onClick={() => !isOtherAdmin && openEditModal(user)}
                            disabled={isOtherAdmin}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isOtherAdmin
                                ? "text-gray-300 cursor-not-allowed"
                                : "text-gray-500 hover:text-amber-600 hover:bg-amber-50"
                            }`}
                            title={
                              isOtherAdmin
                                ? "Sesama Administrator tidak dapat saling mengedit (dikelola oleh Superadmin)"
                                : "Edit Pengguna"
                            }
                            aria-label="Edit Pengguna"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          {/* Toggle Active Button */}
                          <button
                            onClick={() => setToggleUser(user)}
                            disabled={isCurrentAdmin || isUserAdmin}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isCurrentAdmin || isUserAdmin
                                ? "text-gray-300 cursor-not-allowed"
                                : user.is_active
                                ? "text-gray-500 hover:text-rose-600 hover:bg-rose-50"
                                : "text-gray-500 hover:text-emerald-600 hover:bg-emerald-50"
                            }`}
                            title={
                              isCurrentAdmin
                                ? "Akun Anda sendiri tidak dapat dinonaktifkan"
                                : isUserAdmin
                                ? "Akun Admin tidak dapat dinonaktifkan"
                                : user.is_active
                                ? "Nonaktifkan Akun"
                                : "Aktifkan Akun"
                            }
                            aria-label={
                              user.is_active ? "Nonaktifkan Akun" : "Aktifkan Akun"
                            }
                          >
                            <Power className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="py-3 px-4 sm:px-6 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-xs text-gray-500">
          <span>
            Menampilkan{" "}
            <strong className="text-gray-700">{filteredUsers.length}</strong> dari{" "}
            <strong className="text-gray-700">{users.length}</strong> pengguna
          </span>
          <span className="hidden sm:inline">Wilayah: {cityName}</span>
        </div>
      </div>

      {/* ================= MODAL TAMBAH PENGGUNA ================= */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    Tambah Pengguna Baru
                  </h3>
                  <p className="text-xs text-gray-500">
                    Buat akun internal untuk tim lapangan TIRTAKu
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              {/* Single City Notice */}
              <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs text-blue-800 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Wilayah Operasional: </span>
                  Akun baru ini akan otomatis didaftarkan pada wilayah operasional{" "}
                  <strong>{cityName}</strong> sesuai dengan cakupan kewenangan Anda.
                </div>
              </div>

              {/* Error message */}
              {createError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              {/* Nama Lengkap */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Budi Santoso"
                  value={createForm.full_name}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, full_name: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Akun <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="nama@bpbd.semarangkota.go.id"
                  value={createForm.email}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, email: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Password Awal <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    placeholder="Minimal 6 karakter"
                    value={createForm.password}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, password: e.target.value })
                    }
                    className="w-full h-10 px-3 pr-10 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Nomor Telepon */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nomor Telepon / WhatsApp <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="081234567890"
                  value={createForm.phone}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, phone: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Pilihan Role (HANYA officer atau driver) */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Role Pengguna <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      createForm.role === "officer"
                        ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="officer"
                      checked={createForm.role === "officer"}
                      onChange={() =>
                        setCreateForm({ ...createForm, role: "officer" })
                      }
                      className="mt-0.5 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-gray-900 flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                        Officer
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Petugas operasional data &amp; laporan
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      createForm.role === "driver"
                        ? "border-amber-500 bg-amber-50/50 ring-1 ring-amber-500"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="driver"
                      checked={createForm.role === "driver"}
                      onChange={() =>
                        setCreateForm({ ...createForm, role: "driver" })
                      }
                      className="mt-0.5 text-amber-600 focus:ring-amber-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-gray-900 flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-amber-600" />
                        Driver
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Pengemudi armada distribusi tangki
                      </p>
                    </div>
                  </label>
                </div>
                <p className="text-[11px] text-gray-400 mt-1.5 italic">
                  * Admin tidak dapat membuat akun dengan role Administrator baru.
                </p>
              </div>

              {/* Form Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={isSubmittingCreate}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmittingCreate ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Pengguna</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL EDIT PENGGUNA ================= */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">
                    Edit Informasi Pengguna
                  </h3>
                  <p className="text-xs text-gray-500">
                    Perbarui profil dan role tim operasional
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditUser(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              {editError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Nama Lengkap */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nama Lengkap <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editForm.full_name}
                  onChange={(e) =>
                    setEditForm({ ...editForm, full_name: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Email Akun <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <p className="text-[11px] text-gray-400 mt-1">
                  Perubahan email akan disinkronkan langsung ke akun autentikasi Supabase.
                </p>
              </div>

              {/* Nomor Telepon */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Nomor Telepon / WhatsApp <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={editForm.phone}
                  onChange={(e) =>
                    setEditForm({ ...editForm, phone: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-white border border-gray-300 rounded-lg outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {/* Role */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Role Pengguna
                </label>
                {editUser.role === "admin" ? (
                  <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-800 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0" />
                    <span>
                      Akun ini memiliki role <strong>Administrator</strong>. Role
                      Admin tidak dapat diubah menjadi role lain.
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <label
                      className={`flex items-start gap-2 p-3 rounded-xl border cursor-pointer ${
                        editForm.role === "officer"
                          ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-role"
                        value="officer"
                        checked={editForm.role === "officer"}
                        onChange={() =>
                          setEditForm({ ...editForm, role: "officer" })
                        }
                        className="mt-0.5 text-blue-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-gray-900">
                          Officer
                        </div>
                        <p className="text-[11px] text-gray-500">
                          Petugas operasional
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2 p-3 rounded-xl border cursor-pointer ${
                        editForm.role === "driver"
                          ? "border-amber-500 bg-amber-50/50 ring-1 ring-amber-500"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit-role"
                        value="driver"
                        checked={editForm.role === "driver"}
                        onChange={() =>
                          setEditForm({ ...editForm, role: "driver" })
                        }
                        className="mt-0.5 text-amber-600"
                      />
                      <div>
                        <div className="text-xs font-bold text-gray-900">
                          Driver
                        </div>
                        <p className="text-[11px] text-gray-500">
                          Pengemudi armada
                        </p>
                      </div>
                    </label>
                  </div>
                )}
              </div>

              {/* Form Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  disabled={isSubmittingEdit}
                  className="px-4 py-2 text-xs font-semibold text-gray-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmittingEdit ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL DETAIL PENGGUNA ================= */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                <Eye className="w-4 h-4 text-blue-600" />
                Detail Informasi Pengguna
              </h3>
              <button
                onClick={() => setDetailUser(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100">
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-700 font-bold text-base flex items-center justify-center">
                  {(detailUser.full_name || detailUser.email)
                    .substring(0, 2)
                    .toUpperCase()}
                </div>
                <div>
                  <h4 className="font-bold text-gray-900 text-base">
                    {detailUser.full_name || "-"}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs text-gray-500">{detailUser.email}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">Role Sistem:</span>
                  <span className="font-bold text-gray-800">
                    {ROLE_LABELS[detailUser.role]}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">Status Akun:</span>
                  <span
                    className={`font-semibold ${
                      detailUser.is_active ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {detailUser.is_active ? "● Aktif" : "● Nonaktif"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">Nomor Telepon:</span>
                  <span className="font-medium text-gray-800">
                    {detailUser.phone || "-"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">Wilayah Operasional:</span>
                  <span className="font-medium text-gray-800">
                    {detailUser.city_name || cityName}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">Tanggal Didaftarkan:</span>
                  <span className="font-medium text-gray-800">
                    {formatDate(detailUser.created_at)}
                  </span>
                </div>

                <div className="flex flex-col gap-1 py-1.5 border-b border-slate-50">
                  <span className="text-gray-500">User ID (Auth):</span>
                  <span className="font-mono text-[11px] text-gray-600 bg-slate-100 p-1.5 rounded select-all break-all">
                    {detailUser.id}
                  </span>
                </div>

                {detailUser.created_by && (
                  <div className="flex flex-col gap-1 py-1.5">
                    <span className="text-gray-500">Dibuat Oleh (Admin ID):</span>
                    <span className="font-mono text-[11px] text-gray-600 bg-slate-100 p-1.5 rounded select-all break-all">
                      {detailUser.created_by}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const target = detailUser;
                  setDetailUser(null);
                  openEditModal(target);
                }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800"
              >
                Edit Akun Ini
              </button>

              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="px-4 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors shadow-2xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL KONFIRMASI STATUS ================= */}
      {toggleUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 text-center space-y-3">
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
                {toggleUser.is_active ? (
                  <>
                    Apakah Anda yakin ingin menonaktifkan akun{" "}
                    <strong className="text-gray-800">
                      {toggleUser.full_name || toggleUser.email}
                    </strong>
                    ? Pengguna tidak akan dapat masuk ke dashboard TIRTAKu selama
                    status nonaktif.
                  </>
                ) : (
                  <>
                    Aktifkan kembali akun{" "}
                    <strong className="text-gray-800">
                      {toggleUser.full_name || toggleUser.email}
                    </strong>
                    ? Pengguna akan dapat login dan mengakses sistem kembali.
                  </>
                )}
              </p>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setToggleUser(null)}
                disabled={isSubmittingToggle}
                className="px-3.5 py-2 text-xs font-semibold text-gray-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleToggleStatus}
                disabled={isSubmittingToggle}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-lg flex items-center gap-1.5 disabled:opacity-60 ${
                  toggleUser.is_active
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {isSubmittingToggle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : toggleUser.is_active ? (
                  <span>Nonaktifkan</span>
                ) : (
                  <span>Aktifkan</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
