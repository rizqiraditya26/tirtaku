import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { WaterDistribution } from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/distributions/[id]
 * Mengambil detail lengkap satu penugasan distribusi air.
 */
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi({ allowDriver: true });
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  const { data: d, error: fetchError } = await supabaseAdmin
    .from("distributions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !d) {
    return NextResponse.json(
      { error: "Data distribusi tidak ditemukan." },
      { status: 404 }
    );
  }

  // Scoping check
  if (auth.isDriver && d.driver_id !== auth.user.id) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda hanya dapat mengakses tugas distribusi milik Anda sendiri." },
      { status: 403 }
    );
  }

  if (!auth.isSuperadmin && !auth.isDriver && auth.cityId !== d.city_id) {
    return NextResponse.json(
      { error: "Akses ditolak: Distribusi ini berada di luar wilayah operasional Anda." },
      { status: 403 }
    );
  }

  // Ambil data relasi
  const [
    cityRes,
    driverRes,
    fleetRes,
    sourceRes,
    reportRes,
    creatorRes,
  ] = await Promise.all([
    supabaseAdmin.from("cities").select("name").eq("id", d.city_id).maybeSingle(),
    d.driver_id
      ? supabaseAdmin.from("profiles").select("full_name, phone").eq("id", d.driver_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.fleet_id
      ? supabaseAdmin.from("fleets").select("plate_number, capacity_liter").eq("id", d.fleet_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.water_source_id
      ? supabaseAdmin.from("water_sources").select("name, status").eq("id", d.water_source_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.report_id
      ? supabaseAdmin.from("drought_reports").select("reporter_name, address").eq("id", d.report_id).maybeSingle()
      : Promise.resolve({ data: null }),
    d.created_by
      ? supabaseAdmin.from("profiles").select("full_name").eq("id", d.created_by).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const distribution: WaterDistribution = {
    id: d.id,
    city_id: d.city_id,
    city_name: cityRes.data?.name || "Kota",
    driver_id: d.driver_id,
    driver_name: driverRes.data?.full_name || null,
    driver_phone: driverRes.data?.phone || null,
    fleet_id: d.fleet_id,
    fleet_plate_number: fleetRes.data?.plate_number || null,
    fleet_capacity_liter: fleetRes.data?.capacity_liter ? Number(fleetRes.data.capacity_liter) : null,
    water_source_id: d.water_source_id,
    water_source_name: sourceRes.data?.name || null,
    report_id: d.report_id,
    report_reporter_name: reportRes.data?.reporter_name || null,
    report_address: reportRes.data?.address || null,
    target_name: d.target_name,
    target_address: d.target_address || null,
    volume_liter: Number(d.volume_liter),
    actual_volume_liter: d.actual_volume_liter !== null ? Number(d.actual_volume_liter) : null,
    status: d.status,
    latitude: d.latitude !== null ? Number(d.latitude) : null,
    longitude: d.longitude !== null ? Number(d.longitude) : null,
    scheduled_date: d.scheduled_date || undefined,
    notes: d.notes || null,
    distributed_at: d.distributed_at || null,
    created_by: d.created_by,
    created_by_name: creatorRes.data?.full_name || null,
    created_at: d.created_at,
    updated_at: d.updated_at,
  };

  return NextResponse.json({
    distribution,
    canEdit: auth.isSuperadmin || auth.isAdmin || auth.isOfficer,
    canCancel: auth.isSuperadmin || auth.isAdmin || auth.isOfficer,
  });
}

/**
 * PATCH /api/distributions/[id]
 * Memperbarui status distribusi (progres driver) atau administrasi / pembatalan oleh admin.
 *
 * Aturan Bisnis & Trigger Database:
 * 1. Pengemudi (Driver):
 *    - Hanya dapat memperbarui tugas yang ditugaskan kepada dirinya (`driver_id = auth.uid`).
 *    - Transisi status: `dijadwalkan → proses` dan `proses → selesai`.
 *    - Saat menyelesaikan distribusi (`proses → selesai`), wajib mencatat `actual_volume_liter > 0`.
 *    - Setelah berstatus 'selesai', status armada di tabel `fleets` otomatis dikembalikan ke 'tersedia'.
 *    - Dilarang membatalkan (`dibatalkan`) atau mengubah field administratif.
 * 2. Petugas / Administrator / Superadmin:
 *    - Berwenang membatalkan distribusi aktif (`dijadwalkan` atau `proses` → `dibatalkan`).
 *    - Saat dibatalkan, status armada di tabel `fleets` otomatis dikembalikan ke 'tersedia'.
 *    - Dapat mengedit field administratif (tujuan, alamat, volume, tanggal, catatan) hanya jika status masih `dijadwalkan`.
 * 3. Status terminal (`selesai` dan `dibatalkan`) tidak dapat dibuka kembali ke status sebelumnya.
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  const auth = await verifyOperationalApi({ allowDriver: true });
  if (!auth.authorized || !auth.user) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil data distribusi saat ini
  const { data: existing, error: fetchError } = await supabaseAdmin
    .from("distributions")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Data distribusi tidak ditemukan." },
      { status: 404 }
    );
  }

  // Scoping check
  if (auth.isDriver && existing.driver_id !== auth.user.id) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda hanya dapat memperbarui tugas distribusi milik Anda sendiri." },
      { status: 403 }
    );
  }

  if (!auth.isSuperadmin && !auth.isDriver && auth.cityId !== existing.city_id) {
    return NextResponse.json(
      { error: "Akses ditolak: Distribusi ini berada di luar wilayah operasional Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    // -------------------------------------------------------------------------
    // KASUS A: PENGEMUDI (DRIVER)
    // -------------------------------------------------------------------------
    if (auth.isDriver) {
      const { status: targetStatus, actual_volume_liter, notes } = body;

      if (!targetStatus) {
        return NextResponse.json(
          { error: "Target status distribusi wajib disertakan." },
          { status: 400 }
        );
      }

      if (targetStatus === "dibatalkan") {
        return NextResponse.json(
          { error: "Akses ditolak: Pembatalan distribusi hanya dapat dilakukan oleh Petugas atau Administrator." },
          { status: 403 }
        );
      }

      // Validasi urutan transisi status pengemudi
      if (existing.status === "selesai" || existing.status === "dibatalkan") {
        return NextResponse.json(
          { error: `Distribusi sudah berstatus '${existing.status}' dan tidak dapat diubah kembali.` },
          { status: 400 }
        );
      }

      if (existing.status === "dijadwalkan") {
        if (targetStatus !== "proses") {
          return NextResponse.json(
            { error: "Transisi status pengemudi harus berurutan: dijadwalkan → proses." },
            { status: 400 }
          );
        }

        // Jalankan transisi ke proses
        const { data: updatedDist, error: updateError } = await supabaseAdmin
          .from("distributions")
          .update({
            status: "proses",
            notes: notes !== undefined ? notes : existing.notes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .select()
          .single();

        if (updateError) {
          console.error("Gagal update status proses:", updateError);
          return NextResponse.json(
            { error: updateError.message || "Gagal memulai tugas distribusi." },
            { status: 400 }
          );
        }

        return NextResponse.json({
          message: "Tugas distribusi berhasil dimulai (sedang dalam proses).",
          distribution: updatedDist,
        });
      }

      if (existing.status === "proses") {
        if (targetStatus !== "selesai") {
          return NextResponse.json(
            { error: "Transisi status pengemudi harus berurutan: proses → selesai." },
            { status: 400 }
          );
        }

        // Validasi volume aktual wajib > 0
        const actualVolNum = Number(actual_volume_liter);
        if (isNaN(actualVolNum) || actualVolNum <= 0) {
          return NextResponse.json(
            { error: "Volume aktual yang didistribusikan (actual_volume_liter) wajib diisi dengan angka positif lebih dari 0 liter." },
            { status: 400 }
          );
        }

        // Update distribusi ke selesai (distributed_at otomatis diatur database)
        const { data: updatedDist, error: updateError } = await supabaseAdmin
          .from("distributions")
          .update({
            status: "selesai",
            actual_volume_liter: actualVolNum,
            notes: notes !== undefined ? notes : existing.notes,
            updated_at: new Date().toISOString(),
          })
          .eq("id", id)
          .select()
          .single();

        if (updateError) {
          console.error("Gagal update status selesai:", updateError);
          return NextResponse.json(
            { error: updateError.message || "Gagal menyelesaikan tugas distribusi." },
            { status: 400 }
          );
        }

        // Sinkronkan status armada kembali ke 'tersedia'
        if (existing.fleet_id) {
          const { error: fleetError } = await supabaseAdmin
            .from("fleets")
            .update({ status: "tersedia" })
            .eq("id", existing.fleet_id);

          if (fleetError) {
            console.error("Gagal mengembalikan status armada ke tersedia:", fleetError);
          }
        }

        return NextResponse.json({
          message: "Distribusi air bersih berhasil diselesaikan.",
          distribution: updatedDist,
        });
      }
    }

    // -------------------------------------------------------------------------
    // KASUS B: ADMIN, OFFICER, SUPERADMIN
    // -------------------------------------------------------------------------
    const { status: newStatus, notes, target_name, target_address, volume_liter, scheduled_date, driver_id, fleet_id, latitude, longitude } = body;

    // 1. Verifikasi & Penjadwalan (menunggu_verifikasi -> dijadwalkan)
    if (newStatus === "dijadwalkan") {
      if (existing.status !== "menunggu_verifikasi" && existing.status !== "dijadwalkan") {
        return NextResponse.json(
          { error: `Distribusi berstatus '${existing.status}' tidak dapat dijadwalkan ulang.` },
          { status: 400 }
        );
      }

      // Validasi tanggal jadwal wajib ditentukan
      if (!scheduled_date || typeof scheduled_date !== "string") {
        return NextResponse.json(
          { error: "Tanggal jadwal pengiriman air wajib ditentukan saat menjadwalkan." },
          { status: 400 }
        );
      }
      const parsedDate = new Date(scheduled_date);
      if (isNaN(parsedDate.getTime())) {
        return NextResponse.json(
          { error: "Format tanggal jadwal pengiriman tidak valid." },
          { status: 400 }
        );
      }
      const cleanScheduledDate = scheduled_date;

      // Driver & Fleet (Bisa memilih ulang jika yang lama sedang bertugas)
      const targetDriverId = driver_id || existing.driver_id;
      const targetFleetId = fleet_id || existing.fleet_id;

      if (!targetDriverId) {
        return NextResponse.json(
          { error: "Pengemudi (Driver) wajib dipilih untuk penugasan distribusi." },
          { status: 400 }
        );
      }
      if (!targetFleetId) {
        return NextResponse.json(
          { error: "Armada tangki air wajib dipilih untuk penugasan distribusi." },
          { status: 400 }
        );
      }

      // Validasi Driver: pastikan aktif dan belum memiliki tugas aktif
      const { data: driverProfile } = await supabaseAdmin
        .from("profiles")
        .select("id, role, city_id, is_active, full_name")
        .eq("id", targetDriverId)
        .maybeSingle();

      if (!driverProfile || driverProfile.role !== "driver" || !driverProfile.is_active) {
        return NextResponse.json(
          { error: `Pengemudi ${driverProfile?.full_name || ""} tidak aktif atau tidak valid.` },
          { status: 400 }
        );
      }

      const { data: busyDriverDist } = await supabaseAdmin
        .from("distributions")
        .select("id, target_name")
        .eq("driver_id", targetDriverId)
        .neq("id", id)
        .in("status", ["dijadwalkan", "proses"])
        .maybeSingle();

      if (busyDriverDist) {
        return NextResponse.json(
          {
            error: `Pengemudi ${driverProfile.full_name} sedang memiliki tugas aktif (${busyDriverDist.target_name}). Silakan pilih pengemudi lain yang sedang bebas tugas.`,
          },
          { status: 400 }
        );
      }

      // Validasi Armada: pastikan belum bertugas di jadwal aktif lain
      const { data: fleetData } = await supabaseAdmin
        .from("fleets")
        .select("id, plate_number, city_id, status, capacity_liter, deleted_at")
        .eq("id", targetFleetId)
        .maybeSingle();

      if (!fleetData || fleetData.deleted_at !== null) {
        return NextResponse.json(
          { error: "Armada yang dipilih tidak ditemukan atau telah dinonaktifkan." },
          { status: 400 }
        );
      }

      const { data: busyFleetDist } = await supabaseAdmin
        .from("distributions")
        .select("id, target_name")
        .eq("fleet_id", targetFleetId)
        .neq("id", id)
        .in("status", ["dijadwalkan", "proses"])
        .maybeSingle();

      if (busyFleetDist) {
        return NextResponse.json(
          {
            error: `Armada ${fleetData.plate_number} sedang dalam tugas aktif (${busyFleetDist.target_name}). Silakan pilih armada lain yang tersedia.`,
          },
          { status: 400 }
        );
      }

      // Update distribusi ke 'dijadwalkan'
      const updateData: Record<string, unknown> = {
        status: "dijadwalkan",
        scheduled_date: cleanScheduledDate,
        driver_id: targetDriverId,
        fleet_id: targetFleetId,
        updated_at: new Date().toISOString(),
      };
      if (notes !== undefined) {
        updateData.notes = typeof notes === "string" && notes.trim() ? notes.trim() : existing.notes;
      }

      const { data: updatedDist, error: scheduleError } = await supabaseAdmin
        .from("distributions")
        .update(updateData)
        .eq("id", id)
        .select()
        .single();

      if (scheduleError || !updatedDist) {
        console.error("Gagal menjadwalkan distribusi:", scheduleError);
        return NextResponse.json(
          { error: scheduleError?.message || "Gagal menjadwalkan distribusi air." },
          { status: 400 }
        );
      }

      // Sinkronkan status armada menjadi 'bertugas'
      await supabaseAdmin
        .from("fleets")
        .update({ status: "bertugas" })
        .eq("id", targetFleetId);

      return NextResponse.json({
        message: "Distribusi air bersih berhasil diverifikasi dan dijadwalkan.",
        distribution: updatedDist,
      });
    }

    // 2. Pembatalan Distribusi (status -> 'dibatalkan')
    if (newStatus === "dibatalkan") {
      if (existing.status === "selesai") {
        return NextResponse.json(
          { error: "Distribusi yang sudah selesai tidak dapat dibatalkan." },
          { status: 400 }
        );
      }
      if (existing.status === "dibatalkan") {
        return NextResponse.json(
          { error: "Distribusi sudah berstatus dibatalkan." },
          { status: 400 }
        );
      }

      // Update status distribusi ke dibatalkan
      const cancelNotes = notes
        ? `${existing.notes ? existing.notes + " • " : ""}Dibatalkan: ${notes}`
        : existing.notes;

      const { data: updatedDist, error: cancelError } = await supabaseAdmin
        .from("distributions")
        .update({
          status: "dibatalkan",
          notes: cancelNotes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (cancelError) {
        console.error("Gagal membatalkan distribusi:", cancelError);
        return NextResponse.json(
          { error: cancelError.message || "Gagal membatalkan jadwal distribusi." },
          { status: 400 }
        );
      }

      // Kembalikan armada ke 'tersedia' jika sebelumnya berstatus 'bertugas'
      if (existing.fleet_id && existing.status !== "menunggu_verifikasi") {
        const { error: fleetError } = await supabaseAdmin
          .from("fleets")
          .update({ status: "tersedia" })
          .eq("id", existing.fleet_id);

        if (fleetError) {
          console.error("Gagal mengembalikan status armada setelah pembatalan:", fleetError);
        }
      }

      return NextResponse.json({
        message: "Penugasan distribusi berhasil dibatalkan.",
        distribution: updatedDist,
      });
    }

    // 3. Pembaruan Field Administratif (hanya boleh saat masih 'menunggu_verifikasi' atau 'dijadwalkan')
    if (existing.status !== "menunggu_verifikasi" && existing.status !== "dijadwalkan") {
      return NextResponse.json(
        {
          error: `Rincian administratif distribusi tidak dapat diubah karena tugas sudah berstatus '${existing.status}'.`,
        },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (target_name !== undefined) {
      const cleanName = typeof target_name === "string" ? target_name.trim() : "";
      if (cleanName.length < 3) {
        return NextResponse.json(
          { error: "Nama target tujuan distribusi minimal 3 karakter." },
          { status: 400 }
        );
      }
      updatePayload.target_name = cleanName;
    }

    if (target_address !== undefined) {
      updatePayload.target_address =
        typeof target_address === "string" && target_address.trim().length > 0
          ? target_address.trim()
          : null;
    }

    if (volume_liter !== undefined) {
      const volNum = Number(volume_liter);
      if (isNaN(volNum) || volNum <= 0) {
        return NextResponse.json(
          { error: "Volume rencana distribusi air wajib angka positif lebih dari 0 liter." },
          { status: 400 }
        );
      }
      updatePayload.volume_liter = volNum;
    }

    if (scheduled_date !== undefined) {
      if (typeof scheduled_date === "string") {
        const parsed = new Date(scheduled_date);
        if (!isNaN(parsed.getTime())) {
          updatePayload.scheduled_date = scheduled_date;
        }
      }
    }

    if (notes !== undefined) {
      updatePayload.notes =
        typeof notes === "string" && notes.trim().length > 0 ? notes.trim() : null;
    }

    if (latitude !== undefined || longitude !== undefined) {
      const latVal = latitude !== undefined ? latitude : existing.latitude;
      const lngVal = longitude !== undefined ? longitude : existing.longitude;

      if (latVal !== null && lngVal !== null && latVal !== "" && lngVal !== "") {
        const latNum = Number(latVal);
        const lngNum = Number(lngVal);
        if (isNaN(latNum) || latNum < -90 || latNum > 90) {
          return NextResponse.json(
            { error: "Latitude harus berupa angka antara -90 dan 90." },
            { status: 400 }
          );
        }
        if (isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
          return NextResponse.json(
            { error: "Longitude harus berupa angka antara -180 dan 180." },
            { status: 400 }
          );
        }
        updatePayload.latitude = latNum;
        updatePayload.longitude = lngNum;
      } else {
        updatePayload.latitude = null;
        updatePayload.longitude = null;
      }
    }

    const { data: updatedDist, error: updateError } = await supabaseAdmin
      .from("distributions")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (updateError) {
      console.error("Gagal update administrasi distribusi:", updateError);
      return NextResponse.json(
        { error: updateError.message || "Gagal memperbarui rincian distribusi." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      message: "Data distribusi berhasil diperbarui.",
      distribution: updatedDist,
    });
  } catch (err: unknown) {
    console.error("Gagal proses API distributions PATCH:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Terjadi kesalahan sistem." },
      { status: 500 }
    );
  }
}
