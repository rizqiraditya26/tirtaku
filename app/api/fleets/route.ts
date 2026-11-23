import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  FleetVehicle,
  FleetStatus,
  FleetDriverInfo,
  City,
} from "@/types/database";

const VALID_FLEET_STATUSES: FleetStatus[] = [
  "tersedia",
  "bertugas",
  "pemeliharaan",
];

/**
 * GET /api/fleets
 * Mengambil daftar armada dan daftar calon driver aktif sesuai hak akses peran.
 *
 * Otorisasi & Scope:
 * - Superadmin: cakupan nasional, dapat memfilter per kota aktif.
 * - Admin & Officer: cakupan kota penugasan sendiri.
 * - Driver: ditolak (403).
 */
export async function GET(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Driver tidak berwenang mengelola armada
  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi (Driver) tidak memiliki akses ke manajemen armada." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const statusFilter = searchParams.get("status");
  const cityFilter = searchParams.get("city_id");
  const isDeletedParam = searchParams.get("deleted");
  const showDeleted = auth.isSuperadmin && isDeletedParam === "true";

  const supabaseAdmin = createAdminClient();

  // Tentukan scope kota
  let targetCityId: string | null = null;
  if (!auth.isSuperadmin) {
    targetCityId = auth.cityId || null;
  } else if (cityFilter && cityFilter !== "all") {
    targetCityId = cityFilter;
  }

  // 1. Ambil daftar kota untuk mapping nama kota dan filter Superadmin
  const { data: citiesData } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at")
    .order("name", { ascending: true });

  const cityMap = new Map<string, string>();
  const activeCities: City[] = [];

  (citiesData || []).forEach((c) => {
    cityMap.set(c.id, c.name);
    if (c.is_active && c.deleted_at === null) {
      activeCities.push(c as City);
    }
  });

  // 2. Query Armada (Fleets)
  let fleetQuery = supabaseAdmin
    .from("fleets")
    .select("*")
    .order("created_at", { ascending: false });

  if (targetCityId) {
    fleetQuery = fleetQuery.eq("city_id", targetCityId);
  }

  // Filter soft-delete: Superadmin dapat melihat data terhapus bila requested
  if (showDeleted) {
    fleetQuery = fleetQuery.not("deleted_at", "is", null);
  } else {
    fleetQuery = fleetQuery.is("deleted_at", null);
  }

  if (statusFilter && statusFilter !== "all" && VALID_FLEET_STATUSES.includes(statusFilter as FleetStatus)) {
    fleetQuery = fleetQuery.eq("status", statusFilter);
  }

  const { data: rawFleets, error: fleetError } = await fleetQuery;

  if (fleetError) {
    console.error("Gagal mengambil data armada:", fleetError);
    return NextResponse.json(
      { error: "Gagal memuat daftar armada dari basis data." },
      { status: 500 }
    );
  }

  // 3. Ambil penugasan distribusi aktif untuk armada (status 'dijadwalkan' atau 'proses')
  let activeDistQuery = supabaseAdmin
    .from("distributions")
    .select("id, target_name, target_address, fleet_id, driver_id, status")
    .in("status", ["dijadwalkan", "proses"]);

  if (targetCityId) {
    activeDistQuery = activeDistQuery.eq("city_id", targetCityId);
  }

  const { data: activeDistributions } = await activeDistQuery;

  // 4. Query driver aktif dari profiles (role = 'driver' AND is_active = true)
  let driverQuery = supabaseAdmin
    .from("profiles")
    .select("id, city_id, full_name, phone_number, organization_unit, is_active")
    .eq("role", "driver")
    .eq("is_active", true)
    .order("full_name", { ascending: true });

  if (targetCityId) {
    driverQuery = driverQuery.eq("city_id", targetCityId);
  }

  const { data: rawDrivers } = await driverQuery;

  // Mapping profil driver untuk nama pada task armada
  const driverMap = new Map<string, string>();
  (rawDrivers || []).forEach((d) => {
    driverMap.set(d.id, d.full_name);
  });

  // Map active distribution per fleet_id
  const fleetActiveTaskMap = new Map<string, {
    distribution_id: string;
    target_name: string;
    target_address?: string | null;
    driver_name?: string | null;
    status: string;
  }>();

  // Map active distribution per driver_id
  const driverActiveTaskMap = new Map<string, {
    distribution_id: string;
    target_name: string;
    target_address?: string | null;
    fleet_plate_number?: string | null;
    status: string;
  }>();

  // Mapping plat nomor armada
  const fleetPlateMap = new Map<string, string>();
  (rawFleets || []).forEach((f) => {
    fleetPlateMap.set(f.id, f.plate_number);
  });

  (activeDistributions || []).forEach((dist) => {
    if (dist.fleet_id) {
      fleetActiveTaskMap.set(dist.fleet_id, {
        distribution_id: dist.id,
        target_name: dist.target_name,
        target_address: dist.target_address || null,
        driver_name: dist.driver_id ? driverMap.get(dist.driver_id) || "Driver" : null,
        status: dist.status,
      });
    }
    if (dist.driver_id) {
      driverActiveTaskMap.set(dist.driver_id, {
        distribution_id: dist.id,
        target_name: dist.target_name,
        target_address: dist.target_address || null,
        fleet_plate_number: dist.fleet_id ? fleetPlateMap.get(dist.fleet_id) || "Armada" : null,
        status: dist.status,
      });
    }
  });

  // 5. Mapping data Armada
  let fleets: FleetVehicle[] = (rawFleets || []).map((f) => ({
    id: f.id,
    city_id: f.city_id,
    city_name: cityMap.get(f.city_id) || "Kota Tidak Diketahui",
    plate_number: f.plate_number,
    vehicle_type: f.vehicle_type || "Truk Tangki",
    capacity_liter: Number(f.capacity_liter),
    owner_institution: f.owner_institution || null,
    base_location: f.base_location || null,
    fuel_capacity_liter: f.fuel_capacity_liter !== null ? Number(f.fuel_capacity_liter) : null,
    current_fuel_liter: f.current_fuel_liter !== null ? Number(f.current_fuel_liter) : null,
    fuel_consumption_per_km: f.fuel_consumption_per_km !== null ? Number(f.fuel_consumption_per_km) : null,
    deleted_at: f.deleted_at || null,
    status: f.status as FleetStatus,
    created_at: f.created_at,
    updated_at: f.updated_at,
    active_task: fleetActiveTaskMap.get(f.id) || null,
  }));

  // Filter teks pencarian jika ada
  if (search) {
    fleets = fleets.filter((f) => {
      const matchPlate = f.plate_number.toLowerCase().includes(search);
      const matchType = f.vehicle_type?.toLowerCase().includes(search) ?? false;
      const matchCity = f.city_name?.toLowerCase().includes(search) ?? false;
      const matchOwner = f.owner_institution?.toLowerCase().includes(search) ?? false;
      const matchBase = f.base_location?.toLowerCase().includes(search) ?? false;
      return matchPlate || matchType || matchCity || matchOwner || matchBase;
    });
  }

  // 6. Mapping daftar Driver aktif
  const drivers: FleetDriverInfo[] = (rawDrivers || []).map((d) => ({
    id: d.id,
    city_id: d.city_id,
    city_name: cityMap.get(d.city_id) || "Kota Tidak Diketahui",
    full_name: d.full_name,
    phone_number: d.phone_number || null,
    organization_unit: d.organization_unit || null,
    is_active: d.is_active,
    active_task: driverActiveTaskMap.get(d.id) || null,
  }));

  // 7. Hitung metrik ringkasan (KPI summary - hanya armada aktif non-terhapus)
  let statsQuery = supabaseAdmin
    .from("fleets")
    .select("status")
    .is("deleted_at", null);

  if (targetCityId) {
    statsQuery = statsQuery.eq("city_id", targetCityId);
  }
  const { data: statsData } = await statsQuery;

  // Hitung jumlah armada terhapus (untuk superadmin)
  let deletedCount = 0;
  if (auth.isSuperadmin) {
    let delQuery = supabaseAdmin
      .from("fleets")
      .select("id", { count: "exact", head: true })
      .not("deleted_at", "is", null);

    if (targetCityId) {
      delQuery = delQuery.eq("city_id", targetCityId);
    }
    const { count } = await delQuery;
    deletedCount = count || 0;
  }

  const summary = {
    total: statsData?.length || 0,
    tersedia: 0,
    bertugas: 0,
    pemeliharaan: 0,
    total_drivers: drivers.length,
    drivers_bertugas: drivers.filter((d) => d.active_task !== null).length,
    drivers_tersedia: drivers.filter((d) => d.active_task === null).length,
    deleted_count: deletedCount,
  };

  (statsData || []).forEach((item) => {
    if (item.status === "tersedia") summary.tersedia++;
    else if (item.status === "bertugas") summary.bertugas++;
    else if (item.status === "pemeliharaan") summary.pemeliharaan++;
  });

  return NextResponse.json({
    fleets,
    drivers,
    summary,
    cities: auth.isSuperadmin ? activeCities : [],
    isSuperadmin: auth.isSuperadmin,
    canCreate: auth.isSuperadmin || auth.isAdmin,
    canDelete: auth.isSuperadmin || auth.isAdmin,
    userCityId: auth.cityId,
  });
}

/**
 * POST /api/fleets
 * Menambahkan armada tangki air baru.
 *
 * Otorisasi & Scope:
 * - Superadmin: dapat memilih kota aktif tujuan.
 * - Admin: kota otomatis dari profil penugasan.
 * - Officer & Driver: DITOLAK (403).
 *
 * Aturan Bisnis & Trigger Database:
 * - Kapasitas wajib angka positif > 0.
 * - Status armada baru HANYA boleh 'tersedia' atau 'pemeliharaan'. Status 'bertugas' ditolak oleh trigger trg_protect_fleet_updates.
 */
export async function POST(request: NextRequest) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Hanya Superadmin dan Admin yang boleh menambah armada
  if (!auth.isSuperadmin && !auth.isAdmin) {
    return NextResponse.json(
      { error: "Akses ditolak: Hanya Admin dan Superadmin yang berwenang menambah armada baru." },
      { status: 403 }
    );
  }

  const supabaseAdmin = createAdminClient();

  try {
    const body = await request.json();
    const {
      plate_number,
      vehicle_type,
      capacity_liter,
      owner_institution,
      base_location,
      fuel_capacity_liter,
      current_fuel_liter,
      fuel_consumption_per_km,
      status,
      city_id,
    } = body;

    // 1. Tentukan & verifikasi city_id
    let targetCityId: string;
    if (auth.isSuperadmin) {
      if (!city_id || typeof city_id !== "string") {
        return NextResponse.json(
          { error: "Wilayah kota wajib dipilih untuk penambahan armada." },
          { status: 400 }
        );
      }
      targetCityId = city_id;
    } else {
      if (!auth.cityId) {
        return NextResponse.json(
          { error: "Profil Anda tidak memiliki penugasan wilayah kota yang sah." },
          { status: 403 }
        );
      }
      targetCityId = auth.cityId;
    }

    // Verifikasi kota aktif dan belum terhapus
    const { data: cityData } = await supabaseAdmin
      .from("cities")
      .select("id, is_active, deleted_at")
      .eq("id", targetCityId)
      .maybeSingle();

    if (!cityData || !cityData.is_active || cityData.deleted_at !== null) {
      return NextResponse.json(
        { error: "Kota yang dipilih tidak aktif atau telah dihapus." },
        { status: 400 }
      );
    }

    // 2. Validasi Nomor Polisi (Wajib, format bersih)
    const cleanPlate = typeof plate_number === "string" ? plate_number.trim().toUpperCase() : "";
    if (!cleanPlate || cleanPlate.length < 3) {
      return NextResponse.json(
        { error: "Nomor polisi armada wajib diisi minimal 3 karakter (contoh: B 1234 ABC)." },
        { status: 400 }
      );
    }

    // 3. Validasi Kapasitas (Wajib > 0)
    const capNum = Number(capacity_liter);
    if (isNaN(capNum) || capNum <= 0) {
      return NextResponse.json(
        { error: "Kapasitas tangki armada wajib berupa angka positif lebih dari 0 liter." },
        { status: 400 }
      );
    }

    // 4. Validasi Status Awal (HANYA 'tersedia' atau 'pemeliharaan')
    const initialStatus = (status || "tersedia").toLowerCase();
    if (initialStatus === "bertugas") {
      return NextResponse.json(
        { error: "Armada baru tidak dapat langsung berstatus 'bertugas'. Status bertugas hanya diberikan saat ada penugasan distribusi aktif." },
        { status: 400 }
      );
    }

    if (!["tersedia", "pemeliharaan"].includes(initialStatus)) {
      return NextResponse.json(
        { error: "Status awal armada hanya boleh 'tersedia' atau 'pemeliharaan'." },
        { status: 400 }
      );
    }

    // 5. Validasi Informasi Bahan Bakar (BBM) - Wajib Diisi & Kapasitas BBM > Sisa BBM
    if (fuel_capacity_liter === undefined || fuel_capacity_liter === null || fuel_capacity_liter === "") {
      return NextResponse.json(
        { error: "Kapasitas BBM wajib diisi." },
        { status: 400 }
      );
    }
    const fuelCapNum = Number(fuel_capacity_liter);
    if (isNaN(fuelCapNum) || fuelCapNum <= 0) {
      return NextResponse.json(
        { error: "Kapasitas BBM wajib berupa angka lebih dari 0 liter." },
        { status: 400 }
      );
    }

    if (current_fuel_liter === undefined || current_fuel_liter === null || current_fuel_liter === "") {
      return NextResponse.json(
        { error: "BBM tersedia (sisa BBM) wajib diisi." },
        { status: 400 }
      );
    }
    const currentFuelNum = Number(current_fuel_liter);
    if (isNaN(currentFuelNum) || currentFuelNum < 0) {
      return NextResponse.json(
        { error: "BBM tersedia tidak boleh bernilai negatif." },
        { status: 400 }
      );
    }
    if (fuelCapNum <= currentFuelNum) {
      return NextResponse.json(
        { error: `Kapasitas BBM (${fuelCapNum} L) harus lebih besar dari sisa BBM (${currentFuelNum} L).` },
        { status: 400 }
      );
    }

    if (fuel_consumption_per_km === undefined || fuel_consumption_per_km === null || fuel_consumption_per_km === "") {
      return NextResponse.json(
        { error: "Konsumsi BBM per km wajib diisi." },
        { status: 400 }
      );
    }
    const fuelConsumpNum = Number(fuel_consumption_per_km);
    if (isNaN(fuelConsumpNum) || fuelConsumpNum <= 0) {
      return NextResponse.json(
        { error: "Konsumsi BBM per km wajib berupa angka positif lebih dari 0." },
        { status: 400 }
      );
    }

    const cleanOwner = typeof owner_institution === "string" && owner_institution.trim().length > 0
      ? owner_institution.trim()
      : null;

    const cleanBase = typeof base_location === "string" && base_location.trim().length > 0
      ? base_location.trim()
      : null;

    // 6. Jenis Kendaraan
    const cleanType = typeof vehicle_type === "string" && vehicle_type.trim().length > 0
      ? vehicle_type.trim()
      : "Truk Tangki";

    // 7. Simpan Armada
    const { data: newFleet, error: insertError } = await supabaseAdmin
      .from("fleets")
      .insert({
        city_id: targetCityId,
        plate_number: cleanPlate,
        vehicle_type: cleanType,
        capacity_liter: capNum,
        owner_institution: cleanOwner,
        base_location: cleanBase,
        fuel_capacity_liter: fuelCapNum,
        current_fuel_liter: currentFuelNum,
        fuel_consumption_per_km: fuelConsumpNum,
        status: initialStatus,
      })
      .select()
      .single();

    if (insertError || !newFleet) {
      console.error("Gagal menambahkan armada:", insertError);
      return NextResponse.json(
        { error: insertError?.message || "Gagal menyimpan armada ke basis data." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `Armada dengan nomor polisi "${cleanPlate}" berhasil ditambahkan.`,
        fleet: newFleet,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Error pada POST /api/fleets:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memproses data armada." },
      { status: 500 }
    );
  }
}
