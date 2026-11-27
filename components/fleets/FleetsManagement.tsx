"use client";

import { useEffect, useState, useTransition, useCallback } from "react";
import {
  Truck,
  Plus,
  Search,
  RefreshCw,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  X,
  Building2,
  RotateCcw,
  Fuel,
  Eye,
  Calendar,
  Gauge,
} from "lucide-react";
import type {
  FleetVehicle,
  FleetStatus,
  City,
} from "@/types/database";

interface FleetsManagementProps {
  role: "superadmin" | "admin" | "officer";
  currentCityName?: string;
}

interface SummaryData {
  total: number;
  tersedia: number;
  bertugas: number;
  pemeliharaan: number;
  deleted_count?: number;
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function FleetsManagement({
  role,
}: FleetsManagementProps) {
  const isSuperadmin = role === "superadmin";
  const canManage = isSuperadmin || role === "admin";
  const canEdit = isSuperadmin || role === "admin" || role === "officer";

  // Tab filter soft-delete (khusus Superadmin): "active" | "deleted"
  const [deletedTab, setDeletedTab] = useState<"active" | "deleted">("active");

  const [fleets, setFleets] = useState<FleetVehicle[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    total: 0,
    tersedia: 0,
    bertugas: 0,
    pemeliharaan: 0,
    deleted_count: 0,
  });
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");

  // Feedback Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal View Armada
  const [viewingFleet, setViewingFleet] = useState<FleetVehicle | null>(null);

  // Modal Tambah Armada
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addPlateNumber, setAddPlateNumber] = useState("");
  const [addOwnerInstitution, setAddOwnerInstitution] = useState("");
  const [addCapacity, setAddCapacity] = useState("5000");
  const [addBaseLocation, setAddBaseLocation] = useState("");
  const [addFuelCapacity, setAddFuelCapacity] = useState("");
  const [addCurrentFuel, setAddCurrentFuel] = useState("");
  const [addFuelConsumption, setAddFuelConsumption] = useState("");
  const [addStatus, setAddStatus] = useState<FleetStatus>("tersedia");
  const [addCityId, setAddCityId] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [isAdding, startAddTransition] = useTransition();

  // Modal Edit Armada
  const [editingFleet, setEditingFleet] = useState<FleetVehicle | null>(null);
  const [editPlateNumber, setEditPlateNumber] = useState("");
  const [editOwnerInstitution, setEditOwnerInstitution] = useState("");
  const [editCapacity, setEditCapacity] = useState("");
  const [editBaseLocation, setEditBaseLocation] = useState("");
  const [editFuelCapacity, setEditFuelCapacity] = useState("");
  const [editCurrentFuel, setEditCurrentFuel] = useState("");
  const [editFuelConsumption, setEditFuelConsumption] = useState("");
  const [editStatus, setEditStatus] = useState<FleetStatus>("tersedia");
  const [editError, setEditError] = useState<string | null>(null);
  const [isEditing, startEditTransition] = useTransition();

  // Modal Hapus Armada (Soft Delete)
  const [fleetToDelete, setFleetToDelete] = useState<FleetVehicle | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();

  // Modal Pemulihan Armada (Restore - Khusus Superadmin)
  const [fleetToRestore, setFleetToRestore] = useState<FleetVehicle | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [isRestoring, startRestoreTransition] = useTransition();

  const fetchFleets = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);
      if (isSuperadmin && deletedTab === "deleted") params.set("deleted", "true");

      const res = await fetch(`/api/fleets?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data armada.");
      }

      setFleets(data.fleets || []);
      if (data.summary) setSummary(data.summary);
      if (data.cities) {
        setCities(data.cities);
        if (data.cities.length > 0 && !addCityId) {
          setAddCityId(data.cities[0].id);
        }
      }
    } catch (err: unknown) {
      console.error("Gagal mengambil data armada:", err);
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, cityFilter, isSuperadmin, addCityId, deletedTab]);

  useEffect(() => {
    let ignore = false;

    async function initialLoad() {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams();
        if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (isSuperadmin && cityFilter !== "all") params.set("city_id", cityFilter);
        if (isSuperadmin && deletedTab === "deleted") params.set("deleted", "true");

        const res = await fetch(`/api/fleets?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (ignore) return;

        if (!res.ok) {
          throw new Error(data.error || "Gagal memuat data armada.");
        }

        setFleets(data.fleets || []);
        if (data.summary) setSummary(data.summary);
        if (data.cities) {
          setCities(data.cities);
          if (data.cities.length > 0 && !addCityId) {
            setAddCityId(data.cities[0].id);
          }
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Gagal load armada:", err);
        setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initialLoad();
    return () => {
      ignore = true;
    };
  }, [debouncedSearch, statusFilter, cityFilter, isSuperadmin, addCityId, deletedTab]);

  // Handler Tambah Armada
  function handleOpenAddModal() {
    setAddPlateNumber("");
    setAddOwnerInstitution("");
    setAddCapacity("5000");
    setAddBaseLocation("");
    setAddFuelCapacity("");
    setAddCurrentFuel("");
    setAddFuelConsumption("");
    setAddStatus("tersedia");
    setAddError(null);
    setIsAddModalOpen(true);
  }

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);

    const cleanPlate = addPlateNumber.trim().toUpperCase();
    if (!cleanPlate || cleanPlate.length < 3) {
      setAddError("Nomor polisi wajib diisi minimal 3 karakter (contoh: B 1234 ABC).");
      return;
    }

    const capNum = Number(addCapacity);
    if (isNaN(capNum) || capNum <= 0) {
      setAddError("Kapasitas tangki air wajib angka positif lebih dari 0 liter.");
      return;
    }

    if (!addFuelCapacity.trim()) {
      setAddError("Kapasitas BBM wajib diisi.");
      return;
    }
    const fuelCapNum = Number(addFuelCapacity);
    if (isNaN(fuelCapNum) || fuelCapNum <= 0) {
      setAddError("Kapasitas BBM wajib berupa angka positif lebih dari 0 liter.");
      return;
    }

    if (!addCurrentFuel.trim()) {
      setAddError("BBM tersedia (sisa BBM) wajib diisi.");
      return;
    }
    const currentFuelNum = Number(addCurrentFuel);
    if (isNaN(currentFuelNum) || currentFuelNum < 0) {
      setAddError("BBM tersedia tidak boleh bernilai negatif.");
      return;
    }
    if (fuelCapNum <= currentFuelNum) {
      setAddError(`Kapasitas BBM (${fuelCapNum} L) harus lebih besar dari sisa BBM (${currentFuelNum} L).`);
      return;
    }

    if (!addFuelConsumption.trim()) {
      setAddError("Konsumsi BBM per km wajib diisi.");
      return;
    }
    const fuelConsumpNum = Number(addFuelConsumption);
    if (isNaN(fuelConsumpNum) || fuelConsumpNum <= 0) {
      setAddError("Konsumsi BBM per km wajib berupa angka positif lebih dari 0.");
      return;
    }

    if (isSuperadmin && !addCityId) {
      setAddError("Superadmin wajib memilih wilayah kota armada.");
      return;
    }

    startAddTransition(async () => {
      try {
        const res = await fetch("/api/fleets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plate_number: cleanPlate,
            capacity_liter: capNum,
            owner_institution: addOwnerInstitution.trim() || null,
            base_location: addBaseLocation.trim() || null,
            fuel_capacity_liter: fuelCapNum,
            current_fuel_liter: currentFuelNum,
            fuel_consumption_per_km: fuelConsumpNum,
            status: addStatus,
            city_id: isSuperadmin ? addCityId : undefined,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal menambahkan armada.");
        }

        setIsAddModalOpen(false);
        setToastMessage(`Armada "${cleanPlate}" berhasil ditambahkan.`);
        await fetchFleets();
      } catch (err: unknown) {
        setAddError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  // Handler Buka Edit Modal
  function handleOpenEditModal(fleet: FleetVehicle) {
    setEditingFleet(fleet);
    setEditPlateNumber(fleet.plate_number);
    setEditOwnerInstitution(fleet.owner_institution || "");
    setEditCapacity(fleet.capacity_liter.toString());
    setEditBaseLocation(fleet.base_location || "");
    setEditFuelCapacity(
      fleet.fuel_capacity_liter !== null && fleet.fuel_capacity_liter !== undefined
        ? fleet.fuel_capacity_liter.toString()
        : ""
    );
    setEditCurrentFuel(
      fleet.current_fuel_liter !== null && fleet.current_fuel_liter !== undefined
        ? fleet.current_fuel_liter.toString()
        : ""
    );
    setEditFuelConsumption(
      fleet.fuel_consumption_per_km !== null && fleet.fuel_consumption_per_km !== undefined
        ? fleet.fuel_consumption_per_km.toString()
        : ""
    );
    setEditStatus(fleet.status);
    setEditError(null);
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFleet) return;
    setEditError(null);

    const cleanPlate = editPlateNumber.trim().toUpperCase();
    if (!cleanPlate || cleanPlate.length < 3) {
      setEditError("Nomor polisi wajib diisi minimal 3 karakter.");
      return;
    }

    const capNum = Number(editCapacity);
    if (isNaN(capNum) || capNum <= 0) {
      setEditError("Kapasitas tangki air wajib angka positif lebih dari 0 liter.");
      return;
    }

    if (!editFuelCapacity.trim()) {
      setEditError("Kapasitas BBM wajib diisi.");
      return;
    }
    const fuelCapNum = Number(editFuelCapacity);
    if (isNaN(fuelCapNum) || fuelCapNum <= 0) {
      setEditError("Kapasitas BBM wajib berupa angka positif lebih dari 0 liter.");
      return;
    }

    if (!editCurrentFuel.trim()) {
      setEditError("BBM tersedia (sisa BBM) wajib diisi.");
      return;
    }
    const currentFuelNum = Number(editCurrentFuel);
    if (isNaN(currentFuelNum) || currentFuelNum < 0) {
      setEditError("BBM tersedia tidak boleh bernilai negatif.");
      return;
    }
    if (fuelCapNum <= currentFuelNum) {
      setEditError(`Kapasitas BBM (${fuelCapNum} L) harus lebih besar dari sisa BBM (${currentFuelNum} L).`);
      return;
    }

    if (!editFuelConsumption.trim()) {
      setEditError("Konsumsi BBM per km wajib diisi.");
      return;
    }
    const fuelConsumpNum = Number(editFuelConsumption);
    if (isNaN(fuelConsumpNum) || fuelConsumpNum <= 0) {
      setEditError("Konsumsi BBM per km wajib berupa angka positif lebih dari 0.");
      return;
    }

    startEditTransition(async () => {
      try {
        const res = await fetch(`/api/fleets/${editingFleet.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plate_number: cleanPlate,
            capacity_liter: capNum,
            owner_institution: editOwnerInstitution.trim() || null,
            base_location: editBaseLocation.trim() || null,
            fuel_capacity_liter: fuelCapNum,
            current_fuel_liter: currentFuelNum,
            fuel_consumption_per_km: fuelConsumpNum,
            status: editStatus,
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal memperbarui armada.");
        }

        setEditingFleet(null);
        setToastMessage(`Data armada "${cleanPlate}" berhasil diperbarui.`);
        await fetchFleets();
      } catch (err: unknown) {
        setEditError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
      }
    });
  }

  // Handler Hapus Armada (Soft Delete)
  function confirmDeleteFleet() {
    if (!fleetToDelete) return;
    setDeleteError(null);

    startDeleteTransition(async () => {
      try {
        const res = await fetch(`/api/fleets/${fleetToDelete.id}`, {
          method: "DELETE",
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal menghapus armada.");
        }

        setFleetToDelete(null);
        setToastMessage(`Armada "${fleetToDelete.plate_number}" berhasil dihapus (soft delete).`);
        await fetchFleets();
      } catch (err: unknown) {
        setDeleteError(err instanceof Error ? err.message : "Gagal menghapus armada.");
      }
    });
  }

  // Handler Pemulihan Armada (Restore - Khusus Superadmin)
  function confirmRestoreFleet() {
    if (!fleetToRestore) return;
    setRestoreError(null);

    startRestoreTransition(async () => {
      try {
        const res = await fetch(`/api/fleets/${fleetToRestore.id}/restore`, {
          method: "POST",
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Gagal memulihkan armada.");
        }

        setFleetToRestore(null);
        setToastMessage(`Armada "${fleetToRestore.plate_number}" berhasil dipulihkan.`);
        await fetchFleets();
      } catch (err: unknown) {
        setRestoreError(err instanceof Error ? err.message : "Gagal memulihkan armada.");
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between shadow-xs transition-all">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-emerald-600 hover:text-emerald-800 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Bagian Atas: Filter Status Pills & Tombol Tambah Armada */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Semua Armada */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setDeletedTab("active");
            }}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              statusFilter === "all" && deletedTab === "active"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200"
            }`}
          >
            Semua Armada ({summary.total})
          </button>

          {/* Siaga */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("tersedia");
              setDeletedTab("active");
            }}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              statusFilter === "tersedia" && deletedTab === "active"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200"
            }`}
          >
            Siaga ({summary.tersedia || 0})
          </button>

          {/* Dalam Rute */}
          <button
            type="button"
            onClick={() => {
              setStatusFilter("bertugas");
              setDeletedTab("active");
            }}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
              statusFilter === "bertugas" && deletedTab === "active"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200"
            }`}
          >
            Dalam Rute ({summary.bertugas || 0})
          </button>

          {/* Pemeliharaan (jika ada unit dalam pemeliharaan atau sedang dipilih) */}
          {(summary.pemeliharaan > 0 || statusFilter === "pemeliharaan") && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("pemeliharaan");
                setDeletedTab("active");
              }}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                statusFilter === "pemeliharaan" && deletedTab === "active"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-700 hover:text-slate-900 border border-slate-200"
              }`}
            >
              Pemeliharaan ({summary.pemeliharaan || 0})
            </button>
          )}

          {/* Terhapus (Khusus Superadmin) */}
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setDeletedTab("deleted");
              }}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition cursor-pointer ${
                deletedTab === "deleted"
                  ? "bg-rose-700 text-white shadow-xs"
                  : "bg-white text-rose-700 hover:text-rose-900 border border-rose-200"
              }`}
            >
              Terhapus ({summary.deleted_count || 0})
            </button>
          )}

          {/* Filter Kota (Khusus Superadmin) */}
          {isSuperadmin && (
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="px-3 py-1.5 rounded-full border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-slate-700"
            >
              <option value="all">Seluruh Kota Nasional</option>
              {cities.filter((c) => !c.deleted_at).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.province})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Tombol Tambah Armada Tangki */}
        {canManage && (
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-700 transition shadow-xs self-start sm:self-auto shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Armada Tangki</span>
          </button>
        )}
      </div>

      {/* Inputan Pencarian Full Satu Halaman (w-full) */}
      <div className="relative w-full">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Cari plat nomor, lembaga pemilik, lokasi pangkalan..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-2xs"
        />
      </div>

      {/* Grid Kartu Armada */}
      {loading ? (
        <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-blue-600" />
          <p className="text-xs sm:text-sm font-medium">Memuat data armada tangki...</p>
        </div>
      ) : error ? (
        <div className="p-8 text-center text-rose-600 space-y-3 bg-white rounded-2xl border border-slate-200">
          <AlertTriangle className="w-8 h-8 mx-auto" />
          <p className="text-sm font-medium">{error}</p>
          <button
            onClick={() => fetchFleets()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : fleets.length === 0 ? (
        <div className="p-16 text-center text-slate-400 space-y-3 bg-white rounded-2xl border border-slate-200">
          <Truck className="w-12 h-12 mx-auto text-slate-300" />
          <h3 className="text-base font-semibold text-slate-700">
            Tidak ada armada yang ditemukan
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {search || statusFilter !== "all" || cityFilter !== "all" || deletedTab === "deleted"
              ? "Tidak ada unit armada yang sesuai dengan kriteria filter yang dipilih."
              : "Belum ada armada yang terdaftar. Klik tombol Tambah Armada Tangki untuk mendaftarkan unit kendaraan baru."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {fleets.map((fleet) => {
            const isDeleted = fleet.deleted_at !== null && fleet.deleted_at !== undefined;
            const institutionName = fleet.owner_institution || "BPBD";

            // Penugasan Saat Ini
            let currentTaskText = "";
            if (isDeleted) {
              currentTaskText = "Armada Dinonaktifkan (Soft Delete)";
            } else if (fleet.active_task?.target_name) {
              currentTaskText = fleet.active_task.target_name;
            } else if (fleet.status === "pemeliharaan") {
              currentTaskText = "Dalam Pemeliharaan / Perawatan";
            } else {
              currentTaskText = fleet.base_location ? `Standby ${fleet.base_location}` : "Standby Posko Induk";
            }

            // Kalkulasi Persentase BBM
            let fuelPct = 80;
            if (
              fleet.fuel_capacity_liter &&
              fleet.current_fuel_liter !== null &&
              fleet.current_fuel_liter !== undefined
            ) {
              fuelPct = Math.round(
                (Number(fleet.current_fuel_liter) / Number(fleet.fuel_capacity_liter)) * 100
              );
              fuelPct = Math.min(100, Math.max(0, fuelPct));
            } else if (fleet.current_fuel_liter !== null && fleet.current_fuel_liter !== undefined) {
              fuelPct = Math.min(100, Math.max(0, Number(fleet.current_fuel_liter)));
            }

            const fuelColorClass = fuelPct > 50 ? "bg-emerald-500" : fuelPct > 20 ? "bg-amber-500" : "bg-rose-500";

            return (
              <div
                key={fleet.id}
                className={`bg-white rounded-2xl border ${
                  isDeleted ? "border-rose-200 bg-rose-50/20" : "border-slate-200/90"
                } shadow-2xs p-5 sm:p-6 space-y-4 hover:shadow-xs transition flex flex-col justify-between`}
              >
                <div className="space-y-4">
                  {/* Baris 1: Lembaga Pemilik & Status Operasional */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold bg-sky-50 text-sky-600 border border-sky-100">
                      {institutionName}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isDeleted ? (
                        <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200">
                          Terhapus
                        </span>
                      ) : fleet.status === "bertugas" ? (
                        <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-600 border border-sky-100">
                          Dalam Rute
                        </span>
                      ) : fleet.status === "pemeliharaan" ? (
                        <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-600 border border-amber-200">
                          Pemeliharaan
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600 border border-emerald-100">
                          Siaga
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Baris 2: Judul Kendaraan & Subtitle (Kapasitas, tanpa sopir) */}
                  <div>
                    <h3 className="text-base font-bold text-slate-900 tracking-tight">
                      {fleet.plate_number}
                    </h3>
                    <p className="text-xs text-slate-500 font-normal mt-0.5">
                      Kapasitas: {fleet.capacity_liter.toLocaleString("id-ID")} L
                    </p>
                  </div>

                  {/* Baris 3: Penugasan Saat Ini */}
                  <div className="bg-[#f8fafc] rounded-xl p-3.5 border border-slate-100 space-y-1">
                    <span className="text-xs text-slate-400 font-medium block">
                      Penugasan Saat Ini:
                    </span>
                    <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {currentTaskText}
                    </p>
                  </div>

                  {/* Baris 4: Sisa BBM dengan keterangan Maksimal BBM dan Sisa BBM */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-500">Sisa BBM</span>
                      <span className="font-bold text-slate-800 font-mono">
                        {fleet.current_fuel_liter !== null && fleet.current_fuel_liter !== undefined
                          ? `${fleet.current_fuel_liter} L`
                          : "-"}
                        {" / "}
                        {fleet.fuel_capacity_liter
                          ? `${fleet.fuel_capacity_liter} L`
                          : "-"}
                        {` (${fuelPct}%)`}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full ${fuelColorClass} rounded-full transition-all duration-300`}
                        style={{ width: `${fuelPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Baris 5: Aksi Pengelolaan (Lihat Detail, Ubah, Hapus / Pulihkan) */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 mt-2">
                  <span className="text-[11px] font-medium truncate max-w-[150px]">
                    {isSuperadmin && fleet.city_name && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded mr-1.5">
                        <Building2 className="w-3 h-3" />
                        {fleet.city_name}
                      </span>
                    )}
                    {fleet.base_location ? fleet.base_location : ""}
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* Tombol Lihat Detail (Modal View) */}
                    <button
                      type="button"
                      onClick={() => setViewingFleet(fleet)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="Lihat Detail Armada"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>

                    {canEdit && !isDeleted && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(fleet)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"
                        title="Edit Data Armada"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {canManage && !isDeleted && (
                      <button
                        type="button"
                        onClick={() => setFleetToDelete(fleet)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="Hapus Armada"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isSuperadmin && isDeleted && (
                      <button
                        type="button"
                        onClick={() => {
                          setFleetToRestore(fleet);
                          setRestoreError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition shadow-2xs"
                        title="Pulihkan Armada"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Pulihkan</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Dialog: View Detail Kendaraan */}
      {viewingFleet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            {/* Header Modal */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Detail Armada Tangki
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    {viewingFleet.plate_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingFleet(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Badges Status & Lembaga */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                Lembaga: {viewingFleet.owner_institution || "BPBD"}
              </span>

              {viewingFleet.deleted_at ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                  Status: Terhapus (Soft Delete)
                </span>
              ) : viewingFleet.status === "bertugas" ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  Status: Dalam Rute
                </span>
              ) : viewingFleet.status === "pemeliharaan" ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Status: Pemeliharaan
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Status: Siaga Operasional
                </span>
              )}

              {viewingFleet.city_name && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>{viewingFleet.city_name}</span>
                </span>
              )}
            </div>

            {/* Konten Detail */}
            <div className="space-y-4 text-xs">
              {/* Bagian Informasi Utama */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="text-slate-400 block font-medium">Nomor Polisi:</span>
                    <span className="font-bold text-slate-900 font-mono text-sm">
                      {viewingFleet.plate_number}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Kapasitas Air:</span>
                    <span className="font-bold text-blue-600 text-sm">
                      {viewingFleet.capacity_liter.toLocaleString("id-ID")} Liter
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/60">
                  <div>
                    <span className="text-slate-400 block font-medium">Lokasi Pangkalan:</span>
                    <span className="font-semibold text-slate-700">
                      {viewingFleet.base_location || "Posko Induk"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block font-medium">Lembaga Pemilik:</span>
                    <span className="font-semibold text-slate-700">
                      {viewingFleet.owner_institution || "BPBD"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Informasi Bahan Bakar (BBM) */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-3">
                <div className="flex items-center justify-between font-bold text-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Fuel className="w-4 h-4 text-amber-500" />
                    <span>Informasi Bahan Bakar (BBM)</span>
                  </div>
                  {viewingFleet.fuel_capacity_liter && (
                    <span className="font-mono text-slate-700">
                      {viewingFleet.current_fuel_liter !== null
                        ? `${Math.round(
                            (Number(viewingFleet.current_fuel_liter) /
                              Number(viewingFleet.fuel_capacity_liter)) *
                              100
                          )}%`
                        : "-"}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Kapasitas BBM</span>
                    <span className="font-bold font-mono text-slate-800 text-xs">
                      {viewingFleet.fuel_capacity_liter
                        ? `${viewingFleet.fuel_capacity_liter} L`
                        : "-"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">BBM Tersedia</span>
                    <span className="font-bold font-mono text-slate-800 text-xs">
                      {viewingFleet.current_fuel_liter !== null && viewingFleet.current_fuel_liter !== undefined
                        ? `${viewingFleet.current_fuel_liter} L`
                        : "-"}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200/70">
                    <span className="text-[10px] text-slate-400 block font-medium">Konsumsi</span>
                    <span className="font-bold font-mono text-slate-800 text-xs">
                      {viewingFleet.fuel_consumption_per_km
                        ? `${viewingFleet.fuel_consumption_per_km} L/km`
                        : "-"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status Penugasan Terakhir */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <span className="text-slate-400 block font-medium">Penugasan Saat Ini:</span>
                <p className="font-semibold text-slate-800 text-sm">
                  {viewingFleet.deleted_at
                    ? "Armada Dinonaktifkan (Soft Delete)"
                    : viewingFleet.active_task?.target_name
                    ? viewingFleet.active_task.target_name
                    : viewingFleet.status === "pemeliharaan"
                    ? "Dalam Pemeliharaan / Perawatan"
                    : viewingFleet.base_location
                    ? `Standby ${viewingFleet.base_location}`
                    : "Standby Posko Induk"}
                </p>
              </div>

              {/* Timestamp Informasi */}
              <div className="grid grid-cols-2 gap-3 text-[11px] text-slate-500 pt-1">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Dibuat: {formatDateTime(viewingFleet.created_at)}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Diperbarui: {formatDateTime(viewingFleet.updated_at)}</span>
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setViewingFleet(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Tutup
              </button>
              {canEdit && !viewingFleet.deleted_at && (
                <button
                  type="button"
                  onClick={() => {
                    const f = viewingFleet;
                    setViewingFleet(null);
                    handleOpenEditModal(f);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition shadow-xs"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Ubah Data Armada</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Tambah Armada */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Tambah Armada Tangki Baru
                  </h3>
                  <p className="text-xs text-slate-500">
                    Daftarkan kendaraan operasional distribusi air
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-4">
              {/* Pilihan Kota (Superadmin) */}
              {isSuperadmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Wilayah Kota <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={addCityId}
                    onChange={(e) => setAddCityId(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    <option value="" disabled>-- Pilih Kota --</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.province})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Grid: Kode / Nomor Polisi & Lembaga Pemilik */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Kode / Nomor Polisi Truk <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: B 1234 ABC"
                    value={addPlateNumber}
                    onChange={(e) => setAddPlateNumber(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Lembaga Pemilik
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: BPBD, PDAM, PMI"
                    value={addOwnerInstitution}
                    onChange={(e) => setAddOwnerInstitution(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Kapasitas Tangki Air */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Kapasitas Tangki Air <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    placeholder="Contoh: 5000"
                    value={addCapacity}
                    onChange={(e) => setAddCapacity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 pr-12"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                    Liter
                  </span>
                </div>
              </div>

              {/* Lokasi Pangkalan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Lokasi Pangkalan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Posko BPBD Ungaran, Pangkalan PDAM Barat"
                  value={addBaseLocation}
                  onChange={(e) => setAddBaseLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Bagian Informasi BBM (Kapasitas BBM, BBM Tersedia, Konsumsi BBM) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <Fuel className="w-4 h-4 text-amber-500" />
                    <span>Informasi Bahan Bakar Minyak (BBM)</span>
                  </div>
                  <span className="text-[10px] text-amber-700 font-medium">Wajib diisi • Kapasitas &gt; Sisa</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kapasitas BBM <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        required
                        placeholder="Contoh: 100"
                        value={addFuelCapacity}
                        onChange={(e) => setAddFuelCapacity(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-8 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      BBM Tersedia <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        required
                        placeholder="Contoh: 75"
                        value={addCurrentFuel}
                        onChange={(e) => setAddCurrentFuel(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-8 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Konsumsi BBM <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        placeholder="Contoh: 0.25"
                        value={addFuelConsumption}
                        onChange={(e) => setAddFuelConsumption(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-11 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L/km
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  * Seluruh parameter BBM wajib diisi. Pastikan kapasitas BBM lebih besar dari sisa BBM (BBM tersedia).
                </p>
              </div>

              {/* Status Awal */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Status Awal Armada <span className="text-rose-500">*</span>
                </label>
                <select
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value as FleetStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="tersedia">Tersedia (Ready Operasional)</option>
                  <option value="pemeliharaan">Pemeliharaan (Sedang Diservis)</option>
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  * Status &ldquo;Bertugas&rdquo; hanya akan aktif otomatis saat armada ditugaskan pada jadwal distribusi.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isAdding}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50"
                >
                  {isAdding ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Armada</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Dialog: Edit Armada */}
      {editingFleet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Ubah Data Armada
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">
                    {editingFleet.plate_number}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingFleet(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="space-y-4">
              {/* Grid: Kode / Nomor Polisi & Lembaga Pemilik */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Kode / Nomor Polisi Truk <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={editPlateNumber}
                    onChange={(e) => setEditPlateNumber(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Lembaga Pemilik
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: BPBD, PDAM, PMI"
                    value={editOwnerInstitution}
                    onChange={(e) => setEditOwnerInstitution(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Kapasitas Tangki Air */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Kapasitas Tangki Air <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 pr-12"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                    Liter
                  </span>
                </div>
              </div>

              {/* Lokasi Pangkalan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Lokasi Pangkalan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Posko BPBD Ungaran, Pangkalan PDAM Barat"
                  value={editBaseLocation}
                  onChange={(e) => setEditBaseLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Bagian Informasi BBM (Kapasitas BBM, BBM Tersedia, Konsumsi BBM) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <Fuel className="w-4 h-4 text-amber-500" />
                    <span>Informasi Bahan Bakar Minyak (BBM)</span>
                  </div>
                  <span className="text-[10px] text-amber-700 font-medium">Wajib diisi • Kapasitas &gt; Sisa</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Kapasitas BBM <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0.1"
                        step="0.1"
                        required
                        placeholder="Contoh: 100"
                        value={editFuelCapacity}
                        onChange={(e) => setEditFuelCapacity(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-8 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      BBM Tersedia <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        required
                        placeholder="Contoh: 75"
                        value={editCurrentFuel}
                        onChange={(e) => setEditCurrentFuel(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-8 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Konsumsi BBM <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        placeholder="Contoh: 0.25"
                        value={editFuelConsumption}
                        onChange={(e) => setEditFuelConsumption(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white pr-11 font-semibold text-slate-800"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                        L/km
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  * Seluruh parameter BBM wajib diisi. Pastikan kapasitas BBM lebih besar dari sisa BBM (BBM tersedia).
                </p>
              </div>

              {/* Status Operasional */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Status Operasional <span className="text-rose-500">*</span>
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as FleetStatus)}
                  disabled={editingFleet.status === "bertugas"}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-100 disabled:text-slate-500"
                >
                  <option value="tersedia">Tersedia (Ready Operasional)</option>
                  <option value="pemeliharaan">Pemeliharaan (Sedang Diservis)</option>
                  {editingFleet.status === "bertugas" && (
                    <option value="bertugas">Sedang Bertugas (Distribusi Aktif)</option>
                  )}
                </select>
                {editingFleet.status === "bertugas" ? (
                  <p className="text-[11px] text-amber-600 mt-1">
                    * Armada sedang bertugas dalam penugasan distribusi aktif. Status akan kembali &ldquo;Tersedia&rdquo; setelah distribusi diselesaikan oleh pengemudi.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-1">
                    * Status bertugas hanya dapat dipicu melalui penugasan jadwal distribusi air.
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingFleet(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50"
                >
                  {isEditing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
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

      {/* Modal Dialog: Konfirmasi Hapus Armada (Soft Delete) */}
      {fleetToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Hapus Armada (Soft Delete)?
                </h3>
                <p className="text-xs text-slate-500">
                  Data dapat dipulihkan kembali sewaktu-waktu oleh Superadmin.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
              <p>
                <span className="font-semibold text-slate-600">Kode / No. Polisi:</span>{" "}
                <span className="font-mono font-bold text-slate-900">
                  {fleetToDelete.plate_number}
                </span>
              </p>
              {fleetToDelete.owner_institution && (
                <p>
                  <span className="font-semibold text-slate-600">Lembaga Pemilik:</span>{" "}
                  <span className="font-medium text-slate-800">
                    {fleetToDelete.owner_institution}
                  </span>
                </p>
              )}
              <p>
                <span className="font-semibold text-slate-600">Kapasitas Air:</span>{" "}
                <span className="font-medium text-slate-800">
                  {fleetToDelete.capacity_liter.toLocaleString("id-ID")} Liter
                </span>
              </p>
              <p>
                <span className="font-semibold text-slate-600">Status Saat Ini:</span>{" "}
                <span className="font-medium text-slate-800 capitalize">
                  {fleetToDelete.status}
                </span>
              </p>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed bg-amber-50 p-2.5 rounded-lg border border-amber-200/70 text-amber-800">
              * Armada yang dihapus akan dinonaktifkan dari daftar operasional aktif dan tidak dapat ditugaskan pada distribusi baru. Riwayat tugas distribusi lama tetap utuh.
            </p>

            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFleetToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteFleet}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shadow-xs disabled:opacity-50"
              >
                {isDeleting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Ya, Hapus Armada</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Dialog: Konfirmasi Pemulihan Armada (Restore - Khusus Superadmin) */}
      {fleetToRestore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pulihkan Armada Terhapus?
                </h3>
                <p className="text-xs text-slate-500">
                  Armada akan kembali aktif dan siap digunakan untuk distribusi.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
              <p>
                <span className="font-semibold text-slate-600">Kode / No. Polisi:</span>{" "}
                <span className="font-mono font-bold text-slate-900">
                  {fleetToRestore.plate_number}
                </span>
              </p>
              {fleetToRestore.owner_institution && (
                <p>
                  <span className="font-semibold text-slate-600">Lembaga Pemilik:</span>{" "}
                  <span className="font-medium text-slate-800">
                    {fleetToRestore.owner_institution}
                  </span>
                </p>
              )}
              <p>
                <span className="font-semibold text-slate-600">Kapasitas Tangki:</span>{" "}
                <span className="font-medium text-slate-800">
                  {fleetToRestore.capacity_liter.toLocaleString("id-ID")} Liter
                </span>
              </p>
            </div>

            {restoreError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{restoreError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setFleetToRestore(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={confirmRestoreFleet}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition shadow-xs disabled:opacity-50"
              >
                {isRestoring ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="w-3.5 h-3.5" />
                )}
                <span>Ya, Pulihkan Armada</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
