"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Droplets,
  LayoutDashboard,
  Users,
  Truck,
  Waves,
  AlertTriangle,
  Map,
  BarChart3,
  User,
  LogOut,
  Loader2,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  MapPin,
  Globe2,
  Building2,
  ClipboardList,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AuthenticatedUser } from "@/lib/auth/requireRole";
import { ROLE_LABELS } from "@/types/database";

interface AppShellProps {
  user: AuthenticatedUser;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
  category?: "summary" | "management" | "operational" | "account";
  badge?: string;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Klik di luar dropdown untuk menutup menu
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Tutup dropdown saat rute berubah tanpa cascading effect
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setUserMenuOpen(false);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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
      // Full navigation agar browser tidak memakai cache sesi lama
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/login";
    }
  }

  const role = user.role;
  const isSuperadmin = role === "superadmin";
  const isDriver = role === "driver";

  const displayName =
    user.full_name || user.email.split("@")[0] || ROLE_LABELS[role] || "Pengguna";
  const userInitials = (displayName.trim().substring(0, 2) || "US").toUpperCase();
  const cityName = user.city_name || (isSuperadmin ? "Nasional" : "Kota Operasional");

  // Navigasi role-aware sesuai design.md §3.3
  const getNavItems = (): { category: string; items: NavItem[] }[] => {
    if (isSuperadmin) {
      return [
        {
          category: "Ringkasan",
          items: [
            {
              label: "Dashboard Nasional",
              href: "/superadmin",
              icon: LayoutDashboard,
              description: "Peta & metrik seluruh Indonesia",
            },
          ],
        },
        {
          category: "Pengelolaan",
          items: [
            {
              label: "Daftar Kota",
              href: "/superadmin/cities",
              icon: Building2,
              description: "Kelola status kota operasional",
            },
            {
              label: "Manajemen Pengguna",
              href: "/superadmin/users",
              icon: Users,
              description: "Kelola akun pengguna operasional",
            },
          ],
        },
        {
          category: "Operasional Nasional",
          items: [
            {
              label: "Sumber Air",
              href: "/superadmin/water-sources",
              icon: Waves,
              description: "Cakupan sumber air nasional",
            },
            {
              label: "Laporan Kekeringan",
              href: "/superadmin/reports",
              icon: AlertTriangle,
              description: "Laporan masyarakat & WA",
            },
            {
              label: "Armada Tangki",
              href: "/superadmin/fleets",
              icon: Truck,
              description: "Status armada seluruh kota",
            },
            {
              label: "Distribusi Air",
              href: "/superadmin/distributions",
              icon: ClipboardList,
              description: "Pemantauan distribusi",
            },
            {
              label: "Peta Prediksi Kekeringan",
              href: "/superadmin/map",
              icon: Map,
              description: "Prediksi risiko 7, 14, 21 hari",
            },
            {
              label: "Analitik",
              href: "/superadmin/analytics",
              icon: BarChart3,
              description: "Statistik & ringkasan",
            },
          ],
        },
      ];
    }

    if (role === "admin") {
      return [
        {
          category: "Ringkasan",
          items: [
            {
              label: "Dashboard",
              href: "/admin",
              icon: LayoutDashboard,
              description: "Ringkasan operasional kota",
            },
          ],
        },
        {
          category: "Pengelolaan",
          items: [
            {
              label: "Manajemen Pengguna",
              href: "/admin/users",
              icon: Users,
              description: "Petugas & pengemudi armada",
            },
          ],
        },
        {
          category: "Operasional Kota",
          items: [
            {
              label: "Sumber Air",
              href: "/admin/water-sources",
              icon: Waves,
              description: "Sumber air wilayah kota",
            },
            {
              label: "Laporan Kekeringan",
              href: "/admin/reports",
              icon: AlertTriangle,
              description: "Laporan warga & WhatsApp",
            },
            {
              label: "Armada Tangki",
              href: "/admin/fleets",
              icon: Truck,
              description: "Armada truk tangki",
            },
            {
              label: "Distribusi Air",
              href: "/admin/distributions",
              icon: ClipboardList,
              description: "Jadwal & tugas distribusi",
            },
            {
              label: "Peta Prediksi Kekeringan",
              href: "/admin/map",
              icon: Map,
              description: "Prakiraan risiko 7, 14, 21 hari",
            },
            {
              label: "Analitik",
              href: "/admin/analytics",
              icon: BarChart3,
              description: "Ringkasan data kota",
            },
          ],
        },
      ];
    }

    if (role === "officer") {
      return [
        {
          category: "Ringkasan",
          items: [
            {
              label: "Dashboard",
              href: "/officer",
              icon: LayoutDashboard,
              description: "Ringkasan tugas petugas",
            },
          ],
        },
        {
          category: "Operasional",
          items: [
            {
              label: "Sumber Air",
              href: "/officer/water-sources",
              icon: Waves,
              description: "Pemeriksaan sumber air",
            },
            {
              label: "Laporan Kekeringan",
              href: "/officer/reports",
              icon: AlertTriangle,
              description: "Verifikasi laporan",
            },
            {
              label: "Armada Tangki",
              href: "/officer/fleets",
              icon: Truck,
              description: "Kesiapan armada",
            },
            {
              label: "Distribusi Air",
              href: "/officer/distributions",
              icon: ClipboardList,
              description: "Pengawasan distribusi",
            },
            {
              label: "Peta Prediksi Kekeringan",
              href: "/officer/map",
              icon: Map,
              description: "Prakiraan risiko 7, 14, 21 hari",
            },
            {
              label: "Analitik",
              href: "/officer/analytics",
              icon: BarChart3,
              description: "Statistik & data kota",
            },
          ],
        },
      ];
    }

    // Driver: Layout sederhana
    return [
      {
        category: "Tugas Pengemudi",
        items: [
          {
            label: "Tugas Saya",
            href: "/driver",
            icon: Truck,
            description: "Daftar distribusi ditugaskan",
          },
          {
            label: "Profil Saya",
            href: "/profile",
            icon: User,
            description: "Data pengemudi & password",
          },
        ],
      },
    ];
  };

  const navGroups = getNavItems();

  // Dynamic Breadcrumb Label
  const getBreadcrumbTitle = () => {
    if (pathname === "/profile") return "Profil Pengguna";
    if (pathname === "/superadmin") return "Dashboard Nasional";
    if (pathname === "/superadmin/users/new") return "Tambah Pengguna";
    if (pathname.includes("/superadmin/users/") && pathname.endsWith("/edit")) return "Edit Pengguna";
    if (pathname.startsWith("/superadmin/users")) return "Manajemen Pengguna";
    if (pathname === "/admin") return "Dashboard Kota";
    if (pathname === "/officer") return "Dashboard Petugas";
    if (pathname.includes("/map")) return "Peta Prediksi Risiko Kekeringan";
    if (pathname.includes("/analytics")) return "Analitik & Statistik";
    if (pathname === "/admin/users/new") return "Tambah Pengguna";
    if (pathname.includes("/admin/users/") && pathname.endsWith("/edit")) return "Edit Pengguna";
    if (pathname.includes("/reports/new")) return "Catat Laporan Baru";
    if (pathname.includes("/reports/") && pathname.endsWith("/edit")) return "Edit Laporan";
    if (pathname.includes("/reports/")) return "Detail Laporan Kekeringan";
    if (pathname.includes("/reports")) return "Laporan Kekeringan";
    if (pathname.includes("/water-sources/new")) return "Tambah Sumber Air";
    if (pathname.includes("/water-sources/") && pathname.endsWith("/edit")) return "Edit Sumber Air";
    if (pathname.includes("/water-sources/") && pathname.includes("/measurements/new")) return "Catat Pengukuran";
    if (pathname.includes("/water-sources/")) return "Detail Sumber Air";
    if (pathname.includes("/water-sources")) return "Sumber Air";
    if (pathname.includes("/distributions/new")) return "Jadwalkan Distribusi";
    if (pathname.includes("/distributions")) return "Distribusi Air";
    if (pathname.includes("/fleets")) return "Armada Tangki";
    if (pathname.startsWith("/driver")) return "Tugas Distribusi";
    return "TIRTAKu";
  };

  // =========================================================================
  // KHUSUS ROLE DRIVER: Mobile-First Layout Ringkas (design.md §3.2 & §5.10)
  // =========================================================================
  if (isDriver) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* Header Sederhana Driver */}
        <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md border-b border-slate-800">
          <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link href="/driver" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
                <Droplets className="w-5 h-5" strokeWidth={2.5} />
              </div>
              <div>
                <span className="font-extrabold text-base tracking-tight block leading-tight">
                  TIRTAKu
                </span>
                <span className="text-[10px] text-blue-400 font-semibold tracking-wider">
                  Driver BPBD
                </span>
              </div>
            </Link>

            {/* Profile Dropdown Driver */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-800 transition-colors text-white focus:outline-none"
                aria-expanded={userMenuOpen}
                aria-haspopup="true"
                title="Buka menu pengguna"
              >
                <div className="w-8 h-8 rounded-full bg-blue-600 font-bold text-xs flex items-center justify-center shrink-0 shadow-xs text-white">
                  {userInitials}
                </div>
                <div className="hidden sm:block text-left min-w-0 max-w-[120px]">
                  <p className="text-xs font-semibold text-slate-100 truncate">
                    {displayName}
                  </p>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                    userMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in-0 zoom-in-95 duration-100 text-slate-900">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {user.email}
                    </p>
                    <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      {ROLE_LABELS[role]}
                    </span>
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    <Link
                      href="/profile"
                      onClick={() => setUserMenuOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                        pathname === "/profile"
                          ? "bg-blue-50 text-blue-700 font-semibold"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <User className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>Profil Saya</span>
                    </Link>

                    <div className="border-t border-slate-100 my-1" />

                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        handleLogout();
                      }}
                      disabled={isLoggingOut}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors text-left disabled:opacity-50"
                    >
                      {isLoggingOut ? (
                        <Loader2 className="w-4 h-4 animate-spin text-rose-600 shrink-0" />
                      ) : (
                        <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Konten Utama Driver (pb-24 agar konten bawah tidak tertutup bottom bar) */}
        <main className="flex-1 max-w-2xl w-full mx-auto p-4 sm:p-6 pb-24">
          {children}
        </main>

        {/* Tab Navigasi Bawah Driver (Mobile-First Bottom Bar) */}
        <nav
          aria-label="Navigasi Bawah Driver"
          className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg"
        >
          <div className="max-w-2xl mx-auto px-4 h-16 grid grid-cols-2 gap-2">
            <Link
              href="/driver"
              className={`flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-all ${
                pathname === "/driver"
                  ? "text-blue-600 font-bold bg-blue-50/70"
                  : "text-slate-500 font-medium hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <Truck
                className={`w-5 h-5 transition-transform ${
                  pathname === "/driver" ? "scale-110 text-blue-600" : "text-slate-400"
                }`}
              />
              <span className="text-[11px] mt-1 tracking-tight">Tugas Distribusi</span>
            </Link>

            <Link
              href="/profile"
              className={`flex flex-col items-center justify-center py-1.5 px-3 rounded-xl transition-all ${
                pathname === "/profile"
                  ? "text-blue-600 font-bold bg-blue-50/70"
                  : "text-slate-500 font-medium hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <User
                className={`w-5 h-5 transition-transform ${
                  pathname === "/profile" ? "scale-110 text-blue-600" : "text-slate-400"
                }`}
              />
              <span className="text-[11px] mt-1 tracking-tight">Profil &amp; Akun</span>
            </Link>
          </div>
        </nav>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP & MOBILE SHELL (SUPERADMIN, ADMIN, OFFICER)
  // =========================================================================
  const sidebarNavContent = (
    <div className="flex flex-col h-full bg-slate-900 text-white border-r border-slate-800 shadow-xl select-none">
      {/* Brand Header */}
      <div className="p-5 border-b border-slate-800 bg-slate-950/50">
        <Link
          href={isSuperadmin ? "/superadmin" : role === "admin" ? "/admin" : "/officer"}
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 group focus-visible:outline-none"
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-105 shrink-0 ${
              isSuperadmin
                ? "bg-gradient-to-tr from-amber-500 to-red-600 shadow-amber-500/20"
                : "bg-gradient-to-tr from-blue-600 to-cyan-500 shadow-blue-500/20"
            }`}
          >
            <Droplets className="w-5 h-5" strokeWidth={2.5} />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-white text-lg leading-tight tracking-tight">
                TIRTAKu
              </span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                  isSuperadmin
                    ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                    : "bg-blue-500/20 text-blue-400 border-blue-500/30"
                }`}
              >
                {ROLE_LABELS[role]}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400 tracking-wider truncate">
              {cityName}
            </span>
          </div>
        </Link>
      </div>

      {/* Navigasi Berkelompok */}
      <div className="flex-1 px-3.5 py-5 overflow-y-auto space-y-5">
        {navGroups.map((group) => (
          <div key={group.category}>
            <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              {group.category}
            </div>
            <nav className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isRootDashboard =
                  item.href === "/superadmin" ||
                  item.href === "/admin" ||
                  item.href === "/officer" ||
                  item.href === "/driver";

                const active = isRootDashboard
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${
                      active
                        ? isSuperadmin
                          ? "bg-amber-500/20 text-amber-300 font-semibold border-l-4 border-amber-500 shadow-xs"
                          : "bg-blue-600 text-white font-semibold shadow-xs"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4.5 h-4.5 shrink-0 transition-colors ${
                          active
                            ? isSuperadmin
                              ? "text-amber-400"
                              : "text-white"
                            : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="truncate text-xs font-semibold">{item.label}</span>
                        {item.description && (
                          <span className="text-[10px] text-slate-400 font-normal truncate">
                            {item.description}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.badge ? (
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        {item.badge}
                      </span>
                    ) : (
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                          active
                            ? "text-white translate-x-0.5"
                            : "text-slate-600 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5"
                        }`}
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* Identitas Pengguna di Footer Sidebar (Informasi Akun) */}
      <div className="p-3.5 border-t border-slate-800 bg-slate-950/60">
        <div className="flex items-center gap-3 p-2 rounded-xl">
          <div
            className={`w-9 h-9 rounded-full font-bold text-xs flex items-center justify-center shrink-0 shadow-xs ${
              isSuperadmin
                ? "bg-gradient-to-tr from-amber-500 to-red-500 text-white"
                : "bg-blue-600 text-white"
            }`}
          >
            {userInitials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {displayName}
            </p>
            <p className="text-[10px] text-slate-400 truncate font-medium">
              {ROLE_LABELS[role]} • {cityName}
            </p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* 1. Sidebar Desktop (>= lg) */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 z-30">
        {sidebarNavContent}
      </aside>

      {/* 2. Drawer Mobile (< lg) */}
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
                aria-label="Tutup navigasi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {sidebarNavContent}
          </div>
        </div>
      )}

      {/* 3. Area Konten Utama */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            {/* Sisi Kiri: Tombol Hamburger & Breadcrumb */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors focus-visible:outline-none"
                aria-label="Buka navigasi menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {/* Breadcrumbs */}
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span className="hidden sm:inline">
                  {isSuperadmin ? "Pusat Komando" : "BPBD"}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
                <span className="text-slate-900 font-semibold">
                  {getBreadcrumbTitle()}
                </span>
              </div>
            </div>

            {/* Sisi Kanan: Wilayah Operasional & Menu Profil (dengan Dropdown Pilihan) */}
            <div className="flex items-center gap-3 sm:gap-4">
              {/* Badge Wilayah */}
              <div
                className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                  isSuperadmin
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
              >
                {isSuperadmin ? (
                  <Globe2 className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>{isSuperadmin ? "Cakupan: Nasional" : cityName}</span>
              </div>

              {/* User Profile Button with Dropdown (Pilihan: Profil Saya / Keluar) */}
              <div className="relative pl-2 sm:pl-3 border-l border-slate-200" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-100 group"
                  aria-expanded={userMenuOpen}
                  aria-haspopup="true"
                  title="Buka menu pengguna"
                >
                  <div
                    className={`w-8 h-8 rounded-full font-bold text-xs flex items-center justify-center shrink-0 shadow-xs ${
                      isSuperadmin
                        ? "bg-gradient-to-tr from-amber-500 to-red-600 text-white"
                        : "bg-blue-600 text-white"
                    }`}
                  >
                    {userInitials}
                  </div>
                  <div className="hidden md:block text-left min-w-0 max-w-[150px]">
                    <p className="text-xs font-semibold text-slate-800 truncate group-hover:text-blue-600 transition-colors">
                      {displayName}
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium truncate">
                      {ROLE_LABELS[role]}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-transform duration-150 ${
                      userMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {/* Dropdown Menu Pengguna */}
                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-2 z-50 animate-in fade-in-0 zoom-in-95 duration-100">
                    {/* Header Profil Dropdown */}
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {user.email}
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isSuperadmin
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          {ROLE_LABELS[role]}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate">
                          {cityName}
                        </span>
                      </div>
                    </div>

                    {/* Pilihan: Masuk ke Halaman Profile atau Keluar */}
                    <div className="p-1.5 space-y-0.5">
                      <Link
                        href="/profile"
                        onClick={() => setUserMenuOpen(false)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                          pathname === "/profile"
                            ? "bg-blue-50 text-blue-700 font-semibold"
                            : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        <User className="w-4 h-4 text-slate-500 shrink-0" />
                        <div className="flex-1">
                          <span>Profil Saya</span>
                          <p className="text-[10px] text-slate-400 font-normal">
                            Informasi akun &amp; kata sandi
                          </p>
                        </div>
                      </Link>

                      <div className="border-t border-slate-100 my-1" />

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          handleLogout();
                        }}
                        disabled={isLoggingOut}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors disabled:opacity-50 text-left"
                      >
                        {isLoggingOut ? (
                          <Loader2 className="w-4 h-4 animate-spin text-rose-600 shrink-0" />
                        ) : (
                          <LogOut className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <div className="flex-1">
                          <span>{isLoggingOut ? "Keluar dari akun..." : "Keluar"}</span>
                          <p className="text-[10px] text-rose-400 font-normal">
                            Akhiri sesi login di perangkat ini
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}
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
