import { NextResponse } from "next/server";
import { verifySuperadminApi } from "@/lib/auth/verifySuperadminApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CityListItem } from "@/types/database";

/**
 * GET /api/superadmin/cities
 * Mengambil seluruh daftar kota operasional beserta rekapitulasi data operasional per wilayah.
 * Mendukung filter soft delete (Aktif, Nonaktif, Terhapus).
 * Hanya dapat diakses oleh Superadmin Nasional.
 */
export async function GET() {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  const supabaseAdmin = createAdminClient();

  // 1. Ambil data master kota dengan fallback toleran jika deleted_at belum dimigrasi di remote
  let rawCities: Array<{
    id: string;
    name: string;
    province: string | null;
    is_active: boolean;
    deleted_at?: string | null;
    latitude: number | null;
    longitude: number | null;
    created_at?: string;
    updated_at?: string;
  }> = [];

  const { data: queryData, error: citiesError } = await supabaseAdmin
    .from("cities")
    .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
    .order("is_active", { ascending: false })
    .order("name", { ascending: true });

  if (citiesError) {
    // Fallback jika kolom deleted_at belum dieksekusi di Supabase
    if (citiesError.message.includes("deleted_at")) {
      const { data: fallbackData, error: fallbackError } = await supabaseAdmin
        .from("cities")
        .select("id, name, province, is_active, latitude, longitude, created_at, updated_at")
        .order("is_active", { ascending: false })
        .order("name", { ascending: true });

      if (fallbackError) {
        return NextResponse.json(
          { error: `Gagal mengambil data kota: ${fallbackError.message}` },
          { status: 500 }
        );
      }
      rawCities = (fallbackData ?? []).map((c) => ({ ...c, deleted_at: null }));
    } else {
      return NextResponse.json(
        { error: `Gagal mengambil data kota: ${citiesError.message}` },
        { status: 500 }
      );
    }
  } else {
    rawCities = queryData ?? [];
  }

  // 2. Ambil agregasi data operasional per kota secara paralel
  // A. Pengguna (profiles)
  const { data: profilesData } = await supabaseAdmin
    .from("profiles")
    .select("role, is_active, city_id")
    .neq("role", "superadmin");

  // B. Sumber Air (water_sources)
  let waterSourcesData: Array<{ id: string; city_id: string; status: string }> = [];
  try {
    const { data } = await supabaseAdmin.from("water_sources").select("id, city_id, status");
    if (data) waterSourcesData = data;
  } catch {
    // Tabel belum siap
  }

  // C. Laporan Kekeringan (drought_reports)
  let droughtReportsData: Array<{ id: string; city_id: string; status: string }> = [];
  try {
    const { data } = await supabaseAdmin.from("drought_reports").select("id, city_id, status");
    if (data) droughtReportsData = data;
  } catch {
    // Tabel belum siap
  }

  // D. Armada (fleets)
  let fleetsData: Array<{ id: string; city_id: string; status: string }> = [];
  try {
    const { data } = await supabaseAdmin.from("fleets").select("id, city_id, status");
    if (data) fleetsData = data;
  } catch {
    // Tabel belum siap
  }

  // E. Distribusi Air (distributions)
  let distributionsData: Array<{ id: string; city_id: string; status: string }> = [];
  try {
    const { data } = await supabaseAdmin.from("distributions").select("id, city_id, status");
    if (data) distributionsData = data;
  } catch {
    // Tabel belum siap
  }

  // 3. Gabungkan data agregasi ke setiap kota
  const profiles = profilesData ?? [];
  const cities: CityListItem[] = rawCities.map((c) => {
    const cityProfiles = profiles.filter((p) => p.city_id === c.id);
    const adminCount = cityProfiles.filter((p) => p.role === "admin" && p.is_active).length;
    const officerCount = cityProfiles.filter((p) => p.role === "officer" && p.is_active).length;
    const driverCount = cityProfiles.filter((p) => p.role === "driver" && p.is_active).length;

    const cityWS = waterSourcesData.filter((ws) => ws.city_id === c.id);
    const cityDR = droughtReportsData.filter((dr) => dr.city_id === c.id);
    const cityFL = fleetsData.filter((fl) => fl.city_id === c.id);
    const cityDist = distributionsData.filter((d) => d.city_id === c.id);
    const activeDistributionsCount = cityDist.filter((d) =>
      d.status === "dijadwalkan" || d.status === "proses"
    ).length;

    return {
      id: c.id,
      name: c.name,
      province: c.province || null,
      is_active: c.is_active,
      deleted_at: c.deleted_at ?? null,
      latitude: c.latitude ? Number(c.latitude) : null,
      longitude: c.longitude ? Number(c.longitude) : null,
      created_at: c.created_at,
      updated_at: c.updated_at,
      adminCount,
      officerCount,
      driverCount,
      waterSourceCount: cityWS.length,
      droughtReportCount: cityDR.length,
      fleetCount: cityFL.length,
      activeDistributionsCount,
      totalDistributionsCount: cityDist.length,
    };
  });

  const activeCities = cities.filter((c) => c.is_active && !c.deleted_at).length;
  const inactiveCities = cities.filter((c) => !c.is_active && !c.deleted_at).length;
  const deletedCities = cities.filter((c) => Boolean(c.deleted_at)).length;
  const totalCities = activeCities + inactiveCities;
  const citiesWithActiveDistributions = cities.filter((c) => c.activeDistributionsCount > 0).length;

  return NextResponse.json({
    success: true,
    cities,
    stats: {
      totalCities,
      activeCities,
      inactiveCities,
      deletedCities,
      citiesWithActiveDistributions,
    },
  });
}

/**
 * POST /api/superadmin/cities
 * Menambah wilayah kota operasional baru.
 * Hanya Superadmin Nasional yang berhak menambahkan kota.
 */
export async function POST(request: Request) {
  const auth = await verifySuperadminApi();
  if (!auth.authorized || !auth.superadminUser) {
    return NextResponse.json(
      { error: auth.errorResponse?.message || "Unauthorized" },
      { status: auth.errorResponse?.status || 401 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload request tidak valid (bukan JSON)." },
      { status: 400 }
    );
  }

  const { name, province, latitude, longitude, is_active } = body;

  // 1. Validasi Nama Kota
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length < 3) {
    return NextResponse.json(
      { error: "Nama wilayah kota/kabupaten wajib diisi minimal 3 karakter." },
      { status: 400 }
    );
  }

  // 2. Validasi Provinsi (kolom 'province' NOT NULL pada skema database)
  const cleanProvince = typeof province === "string" ? province.trim() : "";
  if (!cleanProvince || cleanProvince.length < 2) {
    return NextResponse.json(
      { error: "Nama provinsi wajib diisi minimal 2 karakter." },
      { status: 400 }
    );
  }

  // 3. Validasi Koordinat Berpasangan (design.md §4.4 & task.md §Tahap 3)
  const hasLat = latitude !== undefined && latitude !== null && latitude !== "";
  const hasLng = longitude !== undefined && longitude !== null && longitude !== "";

  if ((hasLat && !hasLng) || (!hasLat && hasLng)) {
    return NextResponse.json(
      {
        error: "Koordinat latitude dan longitude wajib diisi berpasangan atau keduanya dikosongkan.",
      },
      { status: 400 }
    );
  }

  let finalLat: number | null = null;
  let finalLng: number | null = null;

  if (hasLat && hasLng) {
    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);

    if (isNaN(parsedLat) || isNaN(parsedLng)) {
      return NextResponse.json(
        { error: "Nilai koordinat latitude dan longitude harus berupa angka desimal yang valid." },
        { status: 400 }
      );
    }

    if (parsedLat < -11.5 || parsedLat > 6.5) {
      return NextResponse.json(
        { error: "Latitude berada di luar batas wilayah Indonesia (rentang valid: -11.5 s/d 6.5)." },
        { status: 400 }
      );
    }

    if (parsedLng < 94.5 || parsedLng > 141.5) {
      return NextResponse.json(
        { error: "Longitude berada di luar batas wilayah Indonesia (rentang valid: 94.5 s/d 141.5)." },
        { status: 400 }
      );
    }

    finalLat = parsedLat;
    finalLng = parsedLng;
  }

  const supabaseAdmin = createAdminClient();

  // 4. Periksa duplikasi nama kota
  const { data: existingCity } = await supabaseAdmin
    .from("cities")
    .select("id, name, deleted_at")
    .ilike("name", cleanName)
    .maybeSingle();

  if (existingCity) {
    if (existingCity.deleted_at) {
      return NextResponse.json(
        {
          error: `Kota "${existingCity.name}" sebelumnya pernah didaftarkan dan saat ini berada di arsip Terhapus. Anda dapat memulihkannya melalui tab Terhapus.`,
        },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: `Kota "${existingCity.name}" sudah terdaftar dalam sistem.` },
      { status: 400 }
    );
  }

  // 5. Masukkan data kota baru (selalu dibuat dengan deleted_at = null)
  const newCityPayload: Record<string, unknown> = {
    name: cleanName,
    province: cleanProvince,
    latitude: finalLat,
    longitude: finalLng,
    is_active: is_active === false ? false : true,
    deleted_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  let { data: createdCity, error: insertError } = await supabaseAdmin
    .from("cities")
    .insert(newCityPayload)
    .select("id, name, province, is_active, deleted_at, latitude, longitude, created_at, updated_at")
    .single();

  if (insertError && insertError.message.includes("deleted_at")) {
    // Fallback jika kolom deleted_at belum ada di DB
    delete newCityPayload.deleted_at;
    const fallback = await supabaseAdmin
      .from("cities")
      .insert(newCityPayload)
      .select("id, name, province, is_active, latitude, longitude, created_at, updated_at")
      .single();
    createdCity = fallback.data ? { ...fallback.data, deleted_at: null } : null;
    insertError = fallback.error;
  }

  if (insertError || !createdCity) {
    return NextResponse.json(
      { error: `Gagal mendaftarkan kota: ${insertError?.message || "Unknown error"}` },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      city: createdCity,
      message: `Wilayah ${createdCity.name} berhasil ditambahkan.`,
    },
    { status: 201 }
  );
}
