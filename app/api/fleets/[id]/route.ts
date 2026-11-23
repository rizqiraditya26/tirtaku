import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FleetVehicle, FleetStatus } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const VALID_FLEET_STATUSES: FleetStatus[] = [
  "tersedia",
  "bertugas",
  "pemeliharaan",
];

/**
 * GET /api/fleets/[id]
 * Mengambil detail armada tunggal.
 */
export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: rawFleet, error: fetchError } = await supabaseAdmin
    .from("fleets")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !rawFleet) {
    return NextResponse.json(
      { error: "Armada tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  // Verifikasi cakupan kota
  if (!auth.isSuperadmin && rawFleet.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Armada berada di luar wilayah penugasan kota Anda." },
      { status: 403 }
    );
  }

  // Ambil nama kota
  let cityName = "Kota Tidak Diketahui";
  const { data: cityData } = await supabaseAdmin
    .from("cities")
    .select("name")
    .eq("id", rawFleet.city_id)
    .maybeSingle();

  if (cityData?.name) {
    cityName = cityData.name;
  }

  // Cek apakah ada penugasan distribusi aktif untuk armada ini
  const { data: activeDistribution } = await supabaseAdmin
    .from("distributions")
    .select("id, target_name, target_address, driver_id, status")
    .eq("fleet_id", id)
    .in("status", ["dijadwalkan", "proses"])
    .maybeSingle();

  let driverName: string | null = null;
  if (activeDistribution?.driver_id) {
    const { data: driverData } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", activeDistribution.driver_id)
      .maybeSingle();
    driverName = driverData?.full_name || null;
  }

  // Hitung riwayat distribusi
  const { count: historyCount } = await supabaseAdmin
    .from("distributions")
    .select("id", { count: "exact", head: true })
    .eq("fleet_id", id);

  const fleet: FleetVehicle = {
    id: rawFleet.id,
    city_id: rawFleet.city_id,
    city_name: cityName,
    plate_number: rawFleet.plate_number,
    vehicle_type: rawFleet.vehicle_type || "Truk Tangki",
    capacity_liter: Number(rawFleet.capacity_liter),
    owner_institution: rawFleet.owner_institution || null,
    base_location: rawFleet.base_location || null,
    fuel_capacity_liter: rawFleet.fuel_capacity_liter !== null ? Number(rawFleet.fuel_capacity_liter) : null,
    current_fuel_liter: rawFleet.current_fuel_liter !== null ? Number(rawFleet.current_fuel_liter) : null,
    fuel_consumption_per_km: rawFleet.fuel_consumption_per_km !== null ? Number(rawFleet.fuel_consumption_per_km) : null,
    deleted_at: rawFleet.deleted_at || null,
    status: rawFleet.status as FleetStatus,
    created_at: rawFleet.created_at,
    updated_at: rawFleet.updated_at,
    active_task: activeDistribution
      ? {
          distribution_id: activeDistribution.id,
          target_name: activeDistribution.target_name,
          target_address: activeDistribution.target_address,
          driver_name: driverName,
          status: activeDistribution.status,
        }
      : null,
  };

  return NextResponse.json({
    fleet,
    hasActiveDistribution: !!activeDistribution,
    distributionsCount: historyCount || 0,
    canEdit: auth.isSuperadmin || auth.isAdmin || auth.isOfficer,
    canDelete: auth.isSuperadmin || auth.isAdmin,
  });
}

/**
 * PATCH /api/fleets/[id]
 * Memperbarui data armada (nomor polisi, jenis kendaraan, kapasitas, status).
 *
 * Otorisasi:
 * - Superadmin, Admin, Officer.
 * - Driver: DITOLAK (driver hanya dapat mengubah armada melalui task distribusi).
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  if (auth.user.role === "driver") {
    return NextResponse.json(
      { error: "Akses ditolak: Pengemudi tidak memiliki akses mengubah armada langsung." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("fleets")
    .select("id, city_id, status, deleted_at, fuel_capacity_liter, current_fuel_liter")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Armada tidak ditemukan." },
      { status: 404 }
    );
  }

  // Larang mengedit armada yang terhapus (harus dipulihkan terlebih dahulu)
  if (existing.deleted_at !== null) {
    return NextResponse.json(
      { error: "Armada yang telah dihapus tidak dapat diubah. Pulihkan armada terlebih dahulu sebelum melakukan pengeditan." },
      { status: 400 }
    );
  }

  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk armada di luar kota Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const updatePayload: Record<string, unknown> = {};

    // Larang pengubahan city_id
    if (body.city_id !== undefined && body.city_id !== existing.city_id) {
      return NextResponse.json(
        { error: "Wilayah kota armada permanen dan tidak dapat dipindahkan setelah dibuat." },
        { status: 400 }
      );
    }

    // Nomor Polisi
    if (body.plate_number !== undefined) {
      const cleanPlate = typeof body.plate_number === "string" ? body.plate_number.trim().toUpperCase() : "";
      if (!cleanPlate || cleanPlate.length < 3) {
        return NextResponse.json(
          { error: "Nomor polisi armada wajib diisi minimal 3 karakter." },
          { status: 400 }
        );
      }
      updatePayload.plate_number = cleanPlate;
    }

    // Lembaga Pemilik
    if (body.owner_institution !== undefined) {
      updatePayload.owner_institution =
        typeof body.owner_institution === "string" && body.owner_institution.trim().length > 0
          ? body.owner_institution.trim()
          : null;
    }

    // Lokasi Pangkalan
    if (body.base_location !== undefined) {
      updatePayload.base_location =
        typeof body.base_location === "string" && body.base_location.trim().length > 0
          ? body.base_location.trim()
          : null;
    }

    // Kapasitas BBM (Liter) - Wajib Diisi & > 0
    let updatedFuelCap: number | null | undefined = undefined;
    if (body.fuel_capacity_liter !== undefined) {
      if (body.fuel_capacity_liter === null || body.fuel_capacity_liter === "") {
        return NextResponse.json(
          { error: "Kapasitas BBM wajib diisi." },
          { status: 400 }
        );
      }
      const num = Number(body.fuel_capacity_liter);
      if (isNaN(num) || num <= 0) {
        return NextResponse.json(
          { error: "Kapasitas BBM wajib berupa angka lebih dari 0 liter." },
          { status: 400 }
        );
      }
      updatePayload.fuel_capacity_liter = num;
      updatedFuelCap = num;
    }

    // BBM Tersedia (Liter) - Wajib Diisi & Kapasitas BBM > Sisa BBM
    if (body.current_fuel_liter !== undefined) {
      if (body.current_fuel_liter === null || body.current_fuel_liter === "") {
        return NextResponse.json(
          { error: "BBM tersedia (sisa BBM) wajib diisi." },
          { status: 400 }
        );
      }
      const num = Number(body.current_fuel_liter);
      if (isNaN(num) || num < 0) {
        return NextResponse.json(
          { error: "BBM tersedia tidak boleh bernilai negatif." },
          { status: 400 }
        );
      }
      const effectiveCap = updatedFuelCap !== undefined
        ? updatedFuelCap
        : (existing.fuel_capacity_liter ? Number(existing.fuel_capacity_liter) : null);
      if (effectiveCap !== null && effectiveCap <= num) {
        return NextResponse.json(
          { error: `Kapasitas BBM (${effectiveCap} L) harus lebih besar dari sisa BBM (${num} L).` },
          { status: 400 }
        );
      }
      updatePayload.current_fuel_liter = num;
    } else if (updatedFuelCap !== undefined && updatedFuelCap !== null) {
      // Jika hanya kapasitas BBM yang diubah, pastikan kapasitas baru > sisa BBM lama
      const currentFuel = existing.current_fuel_liter !== null ? Number(existing.current_fuel_liter) : null;
      if (currentFuel !== null && updatedFuelCap <= currentFuel) {
        return NextResponse.json(
          { error: `Kapasitas BBM baru (${updatedFuelCap} L) harus lebih besar dari sisa BBM saat ini (${currentFuel} L).` },
          { status: 400 }
        );
      }
    }

    // Konsumsi BBM per km - Wajib Diisi & > 0
    if (body.fuel_consumption_per_km !== undefined) {
      if (body.fuel_consumption_per_km === null || body.fuel_consumption_per_km === "") {
        return NextResponse.json(
          { error: "Konsumsi BBM per km wajib diisi." },
          { status: 400 }
        );
      }
      const num = Number(body.fuel_consumption_per_km);
      if (isNaN(num) || num <= 0) {
        return NextResponse.json(
          { error: "Konsumsi BBM per km wajib berupa angka positif lebih dari 0." },
          { status: 400 }
        );
      }
      updatePayload.fuel_consumption_per_km = num;
    }

    // Jenis Kendaraan
    if (body.vehicle_type !== undefined) {
      updatePayload.vehicle_type =
        typeof body.vehicle_type === "string" && body.vehicle_type.trim().length > 0
          ? body.vehicle_type.trim()
          : "Truk Tangki";
    }

    // Kapasitas Tangki Air Liter (Wajib > 0)
    if (body.capacity_liter !== undefined) {
      const capNum = Number(body.capacity_liter);
      if (isNaN(capNum) || capNum <= 0) {
        return NextResponse.json(
          { error: "Kapasitas armada wajib berupa angka positif lebih dari 0 liter." },
          { status: 400 }
        );
      }
      updatePayload.capacity_liter = capNum;
    }

    // Status Operasional
    if (body.status !== undefined) {
      const newStatus = (body.status || "").toLowerCase() as FleetStatus;
      if (!VALID_FLEET_STATUSES.includes(newStatus)) {
        return NextResponse.json(
          { error: "Status armada tidak valid. Pilihan: tersedia, bertugas, pemeliharaan." },
          { status: 400 }
        );
      }

      // Cek distribusi aktif untuk validasi bisnis sebelum memicu error trigger
      const { data: activeDist } = await supabaseAdmin
        .from("distributions")
        .select("id")
        .eq("fleet_id", id)
        .in("status", ["dijadwalkan", "proses"])
        .maybeSingle();

      if (newStatus === "bertugas" && !activeDist) {
        return NextResponse.json(
          { error: "Status armada tidak dapat diubah menjadi 'bertugas' secara manual tanpa adanya jadwal penugasan distribusi aktif." },
          { status: 400 }
        );
      }

      if (["tersedia", "pemeliharaan"].includes(newStatus) && activeDist) {
        return NextResponse.json(
          { error: "Armada yang sedang memiliki jadwal distribusi aktif tidak dapat diubah menjadi tersedia atau pemeliharaan." },
          { status: 400 }
        );
      }

      updatePayload.status = newStatus;
    }

    updatePayload.updated_at = new Date().toISOString();

    const { data: updatedFleet, error: updateError } = await supabaseAdmin
      .from("fleets")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (updateError || !updatedFleet) {
      console.error("Gagal memperbarui armada:", updateError);
      return NextResponse.json(
        { error: updateError?.message || "Gagal memperbarui data armada." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Data armada berhasil diperbarui.",
      fleet: updatedFleet,
    });
  } catch (err) {
    console.error("Error pada PATCH /api/fleets/[id]:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memperbarui armada." },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/fleets/[id]
 * Menghapus data armada (Operasi Soft Delete).
 *
 * Otorisasi:
 * - HANYA Superadmin dan Admin yang diizinkan menghapus.
 * - Officer & Driver DITOLAK (403).
 *
 * Integritas & Validasi Bisnis:
 * - Ditolak jika armada masih memiliki penugasan distribusi aktif (dijadwalkan/proses).
 * - Mencegah hard delete fisik (dilindungi trg_prevent_fleet_physical_delete).
 */
export async function DELETE(
  _request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi();
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  // Hanya Superadmin dan Admin
  if (!auth.isSuperadmin && !auth.isAdmin) {
    return NextResponse.json(
      { error: "Akses ditolak: Petugas (Officer) tidak berwenang menghapus armada. Hanya Admin dan Superadmin yang dapat menghapus." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("fleets")
    .select("id, city_id, plate_number, deleted_at")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Armada tidak ditemukan." },
      { status: 404 }
    );
  }

  if (existing.deleted_at !== null) {
    return NextResponse.json(
      { error: "Armada sudah berada dalam status terhapus (soft delete)." },
      { status: 400 }
    );
  }

  if (!auth.isSuperadmin && existing.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk armada di luar kota Anda." },
      { status: 403 }
    );
  }

  // Cek apakah armada masih memiliki penugasan distribusi aktif (dijadwalkan atau proses)
  const { data: activeDist } = await supabaseAdmin
    .from("distributions")
    .select("id")
    .eq("fleet_id", id)
    .in("status", ["dijadwalkan", "proses"])
    .maybeSingle();

  if (activeDist) {
    return NextResponse.json(
      { error: `Armada "${existing.plate_number}" tidak dapat dihapus selama masih memiliki penugasan distribusi aktif.` },
      { status: 400 }
    );
  }

  // Terapkan Soft Delete (update deleted_at)
  const { error: deleteError } = await supabaseAdmin
    .from("fleets")
    .update({
      deleted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (deleteError) {
    console.error("Gagal melakukan soft delete armada:", deleteError);
    return NextResponse.json(
      { error: deleteError.message || "Gagal menghapus armada dari basis data." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: `Armada "${existing.plate_number}" berhasil dihapus (soft delete).`,
  });
}
