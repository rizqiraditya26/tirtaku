"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ShieldCheck,
  LogOut,
  Loader2,
  Menu,
  X,
  Globe2,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/lib/auth/requireRole";

interface SuperadminDashboardShellProps {
  user: AuthenticatedUser;
  children: React.ReactNode;
}

export function SuperadminDashboardShell({
  user,
  children,
}: SuperadminDashboardShellProps) {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    try {
      // Hapus sesi di client-side terlebih dahulu
      const supabase = createClient();
      await supabase.auth.signOut();

      // Hapus cookie sesi di server — tunggu selesai sebelum navigasi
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
      label: "Dashboard Nasional",
      href: "/superadmin",
      icon: LayoutDashboard,
      active: pathname === "/superadmin",
      description: "Peta & metrik seluruh Indonesia",
    },
    {
      label: "Manajemen Admin",
      href: "/superadmin/users",
      icon: ShieldCheck,
      active: pathname.startsWith("/superadmin/users"),
      description: "Kelola Administrator Kota/Kabupaten",
    },
  ];

  const displayName =
    user.full_name || user.email.split("@")[0] || "Superadmin";
  const userInitials = displayName.substring(0, 2).toUpperCase();

  // Konten Sidebar Kiri (Navigasi Nasional)
  const sidebarNavContent = (
    <div className="flex flex-col h-full bg-slate-900 text-white border-r border-slate-800 shadow-xl">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-800 bg-slate-950/40">
        <Link
          href="/superadmin"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 group focus-visible:outline-none"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-900/80 border border-amber-500/30 flex items-center justify-center p-1 text-white shadow-lg shadow-amber-500/10 group-hover:scale-105 transition-transform shrink-0">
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
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-white text-lg leading-tight tracking-tight">
                TIRTAKu
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
                Pusat
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400 tracking-wider">
              Komando Nasional
            </span>
          </div>
        </Link>
      </div>

      {/* Navigasi Menu */}
      <div className="flex-1 px-3.5 py-5 overflow-y-auto space-y-6">
        <div>
          <div className="px-3 mb-2.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Globe2 className="w-3 h-3 text-amber-400" />
            <span>Pusat Kendali</span>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-all group ${
                    item.active
                      ? "bg-gradient-to-r from-amber-500/20 to-amber-500/5 text-amber-300 font-semibold border-l-4 border-amber-500 shadow-xs"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-colors ${
                      item.active
                        ? "text-amber-400"
                        : "text-slate-400 group-hover:text-slate-200"
                    }`}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="truncate">{item.label}</span>
                    <span className="text-[11px] text-slate-400 font-normal truncate">
                      {item.description}
                    </span>
                  </div>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Info Cakupan Nasional */}
        <div className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-300 space-y-1.5">
          <div className="flex items-center gap-1.5 text-amber-400 font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Hak Akses Nasional</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Sebagai Superadmin, Anda memiliki wewenang lintas wilayah di seluruh
            kota dan provinsi di Indonesia.
          </p>
        </div>
      </div>

      {/* Profil Mini & Identitas Superadmin */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-red-500 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
          {userInitials}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-white truncate">
            {displayName}
          </p>
          <p className="text-[11px] text-amber-400 font-medium truncate flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            Superadmin Nasional
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* 1. Sidebar Desktop (Selalu Tampil di Layar >= lg) */}
      <aside className="hidden lg:block w-72 shrink-0 h-screen sticky top-0 z-30">
        {sidebarNavContent}
      </aside>

      {/* 2. Drawer Mobile (Muncul Saat Tombol Menu Ditekan) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 bg-slate-900 shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            <div className="absolute top-4 right-4 z-20">
              <button
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarNavContent}
          </div>
        </div>
      )}

      {/* 3. Area Utama Konten */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            {/* Tombol Hamburger Mobile */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-none"
                aria-label="Buka navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumbs Ringkas */}
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className="hidden sm:inline">Pusat Komando</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
                <span className="text-slate-900 font-semibold">
                  {pathname === "/superadmin"
                    ? "Dashboard Nasional"
                    : "Manajemen Admin Nasional"}
                </span>
              </div>
            </div>

            {/* Bagian Kanan: Badge Nasional & Tombol Logout */}
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Badge Wilayah Nasional */}
              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                <Globe2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Cakupan: Nasional</span>
              </div>

              {/* Akun Superadmin Mini */}
              <div className="flex items-center gap-2 sm:gap-3 pl-2 sm:pl-3 border-l border-slate-200">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 to-red-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {userInitials}
                </div>
                <div className="hidden md:block text-left min-w-0 max-w-[160px]">
                  <p className="text-xs font-semibold text-slate-800 truncate">
                    {displayName}
                  </p>
                  <p className="text-[10px] text-amber-600 font-semibold truncate">
                    Superadmin
                  </p>
                </div>

                {/* Tombol Logout */}
                <button
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200/80 transition-colors shrink-0 disabled:opacity-50"
                  title="Keluar dari sesi Superadmin"
                >
                  {isLoggingOut ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LogOut className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {isLoggingOut ? "Keluar..." : "Keluar"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Isi Halaman Konten */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
