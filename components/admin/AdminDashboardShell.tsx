"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  LogOut,
  Loader2,
  ShieldCheck,
  Menu,
  X,
  MapPin,
  ChevronRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/lib/auth/requireRole";

interface AdminDashboardShellProps {
  user: AuthenticatedUser;
  children: React.ReactNode;
}

export function AdminDashboardShell({
  user,
  children,
}: AdminDashboardShellProps) {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Gagal logout:", err);
    } finally {
      // Full navigation agar browser tidak memakai cache sesi lama.
      // router.replace saja tidak cukup karena Next.js App Router masih
      // membawa cookie lama di request pertama setelah replace.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
  }

  const navItems = [
    {
      label: "Dashboard",
      href: "/admin",
      icon: LayoutDashboard,
      active: pathname === "/admin",
      description: "Ringkasan & statistik sistem",
    },
    {
      label: "Manajemen Pengguna",
      href: "/admin/users",
      icon: Users,
      active: pathname.startsWith("/admin/users"),
      description: "Petugas & driver armada",
    },
  ];

  const displayName =
    user.full_name || user.email.split("@")[0] || "Administrator";
  const userInitials = displayName.substring(0, 2).toUpperCase();

  // Konten Sidebar Kiri (Hanya Menu Navigasi & Identitas Sistem)
  const sidebarNavContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/90 shadow-2xs">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-100">
        <Link
          href="/admin"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 group focus-visible:outline-none"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1 shadow-2xs group-hover:border-slate-300 transition-colors shrink-0">
            <Image
              src="/logo.png"
              alt="Logo TIRTAKu"
              width={40}
              height={40}
              priority
              className="w-full h-full object-contain"
            />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-bold text-gray-900 text-lg leading-tight tracking-tight">
              TIRTAKu
            </span>
            <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">
              BPBD Kota Semarang
            </span>
          </div>
        </Link>
      </div>

      {/* Navigasi Menu */}
      <div className="flex-1 px-3.5 py-5 overflow-y-auto space-y-6">
        <div>
          <div className="px-3 mb-2.5 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
            Menu Navigasi
          </div>
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all duration-150 group ${
                    item.active
                      ? "bg-blue-600 text-white shadow-xs font-semibold"
                      : "text-gray-600 hover:text-gray-900 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-5 h-5 shrink-0 transition-colors ${
                        item.active
                          ? "text-white"
                          : "text-gray-400 group-hover:text-blue-600"
                      }`}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="truncate">{item.label}</span>
                      <span
                        className={`text-[10px] font-normal truncate ${
                          item.active ? "text-blue-100" : "text-gray-400"
                        }`}
                      >
                        {item.description}
                      </span>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      item.active
                        ? "text-white translate-x-0.5"
                        : "text-gray-300 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5"
                    }`}
                  />
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Footer Info Wilayah di bagian bawah sidebar */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50">
        <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-xs text-gray-600 flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] text-gray-400 font-medium uppercase">
              Wilayah Operasional
            </span>
            <span className="font-semibold text-gray-800 truncate">
              Kota Semarang
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* 1. SIDEBAR KIRI (DESKTOP) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:z-30">
        {sidebarNavContent}
      </aside>

      {/* 2. DRAWER SIDEBAR (MOBILE) */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative flex flex-col w-72 max-w-[80vw] h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {sidebarNavContent}
          </div>
        </div>
      )}

      {/* 3. KONTEN UTAMA DENGAN HEADER ATAS (OFFSET OLEH SIDEBAR DI DESKTOP) */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen min-w-0">
        {/* HEADER ATAS (TETAP DI ATAS: PROFIL USER & TOMBOL LOGOUT) */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 shadow-2xs">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            {/* Sisi Kiri Header: Toggle Hamburger & Nama Wilayah */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2 text-gray-600 hover:text-gray-900 hover:bg-slate-100 rounded-lg transition-colors"
                aria-label="Buka navigasi sidebar"
              >
                {mobileOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>

              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-gray-800 hidden sm:inline">
                  Portal Administrator
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                  <MapPin className="w-3 h-3 text-blue-600" />
                  Kota Semarang
                </span>
              </div>
            </div>

            {/* Sisi Kanan Header: USER CARD & LOGOUT (TETAP DI ATAS) */}
            <div className="flex items-center gap-3">
              {/* User Profile Card */}
              <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="flex flex-col text-left">
                  <span className="text-xs font-semibold text-gray-900 leading-tight">
                    {displayName}
                  </span>
                  <div className="flex items-center gap-1 text-[10px] text-purple-700 font-medium">
                    <ShieldCheck className="w-3 h-3 text-purple-600 shrink-0" />
                    <span>Administrator</span>
                  </div>
                </div>
              </div>

              {/* Logout Button */}
              <button
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 bg-rose-50/80 hover:bg-rose-100 border border-rose-200/80 rounded-xl transition-all duration-150 disabled:opacity-50"
                title="Keluar dari Akun"
              >
                {isLoggingOut ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        {/* Halaman Konten */}
        <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
