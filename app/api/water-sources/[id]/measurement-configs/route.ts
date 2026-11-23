import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  MeasurementParameter,
  MeasurementUnit,
} from "@/types/database";
import {
  PARAMETER_UNITS,
  PARAMETER_DIRECTIONS,
} from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/water-sources/[id]/measurement-configs
 * Mengambil daftar konfigurasi parameter pengukuran untuk satu sumber air.
 * - Superadmin: seluruh kota
 * - Admin & Officer: hanya sumber air di kotanya sendiri
 * - Driver: DITOLAK (403)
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

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Verifikasi keberadaan sumber air & batas wilayah kota
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, raw_water_source, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Ambil seluruh konfigurasi parameter untuk sumber air ini
  const { data: configs, error: configError } = await supabaseAdmin
    .from("water_source_measurement_configs")
    .select(`
      id,
      water_source_id,
      parameter,
      unit,
      threshold_direction,
      warning_threshold,
      critical_threshold,
      is_active,
      created_at,
      updated_at
    `)
    .eq("water_source_id", id)
    .order("created_at", { ascending: true });

  if (configError) {
    console.error("Gagal mengambil konfigurasi pengukuran:", configError);
    return NextResponse.json(
      { error: "Gagal memuat konfigurasi parameter pengukuran dari database." },
      { status: 500 }
    );
  }

  // 3. Cek apakah setiap konfigurasi sudah memiliki riwayat pembacaan
  const configList = await Promise.all(
    (configs || []).map(async (c) => {
      const { count } = await supabaseAdmin
        .from("water_source_readings")
        .select("id", { count: "exact", head: true })
        .eq("measurement_config_id", c.id);

      return {
        id: c.id,
        water_source_id: c.water_source_id,
        parameter: c.parameter as MeasurementParameter,
        unit: c.unit as MeasurementUnit,
        threshold_direction: c.threshold_direction,
        warning_threshold:
          c.warning_threshold !== null ? Number(c.warning_threshold) : null,
        critical_threshold:
          c.critical_threshold !== null ? Number(c.critical_threshold) : null,
        is_active: c.is_active,
        has_readings: (count || 0) > 0,
        created_at: c.created_at,
        updated_at: c.updated_at,
      };
    })
  );

  return NextResponse.json({
    waterSource: {
      id: waterSource.id,
      name: waterSource.name,
      raw_water_source: ((waterSource as Record<string, unknown>).raw_water_source || "air_permukaan") as string,
      type: ((waterSource as Record<string, unknown>).raw_water_source || "air_permukaan") as string,
      city_id: waterSource.city_id,
    },
    configs: configList,
  });
}

/**
 * POST /api/water-sources/[id]/measurement-configs
 * Menambahkan konfigurasi parameter pengukuran baru untuk satu sumber air:
 * - Wajib sesuai jenis sumber air (tandon->volume, sumur_bor->depth_to_water, dsb).
 * - Mencegah duplikasi konfigurasi (menghormati unique constraint).
 * - Validasi threshold berpasangan dan urutan arah threshold.
 */
export async function POST(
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

  const { id } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Verifikasi keberadaan sumber air & batas wilayah kota
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, raw_water_source, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan dalam sistem." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const {
      parameter,
      unit,
      warning_threshold: rawWarning,
      critical_threshold: rawCritical,
      is_active = true,
    } = body;

    const allowedParams: MeasurementParameter[] = ["water_level"];

    // 2. Validasi Parameter terhadap Fasilitas Bak Reservoir
    if (!parameter || !allowedParams.includes(parameter as MeasurementParameter)) {
      return NextResponse.json(
        {
          error: `Fasilitas bak reservoir hanya mendukung parameter Ketinggian Muka Air (water_level). Parameter "${parameter}" tidak diizinkan.`,
        },
        { status: 400 }
      );
    }

    const param = parameter as MeasurementParameter;
    const allowedUnits = PARAMETER_UNITS[param] || [];

    // 3. Validasi Satuan terhadap Parameter
    if (!unit || !allowedUnits.includes(unit as MeasurementUnit)) {
      return NextResponse.json(
        {
          error: `Satuan "${unit}" tidak valid untuk parameter "${param}". Satuan yang diizinkan: ${allowedUnits.join(
            ", "
          )}.`,
        },
        { status: 400 }
      );
    }

    const direction = PARAMETER_DIRECTIONS[param];

    // 4. Validasi Ambang Batas (Warning & Critical Threshold)
    let warning_threshold: number | null = null;
    let critical_threshold: number | null = null;

    const hasWarning =
      rawWarning !== undefined && rawWarning !== null && rawWarning !== "";
    const hasCritical =
      rawCritical !== undefined && rawCritical !== null && rawCritical !== "";

    if (hasWarning !== hasCritical) {
      return NextResponse.json(
        {
          error:
            "Ambang batas waspada dan kritis harus sama-sama diisi atau sama-sama dikosongkan (keduanya NULL).",
        },
        { status: 400 }
      );
    }

    if (hasWarning && hasCritical) {
      const warnNum = Number(rawWarning);
      const critNum = Number(rawCritical);

      if (isNaN(warnNum) || warnNum < 0 || !isFinite(warnNum)) {
        return NextResponse.json(
          { error: "Ambang batas waspada harus berupa angka non-negatif yang valid." },
          { status: 400 }
        );
      }

      if (isNaN(critNum) || critNum < 0 || !isFinite(critNum)) {
        return NextResponse.json(
          { error: "Ambang batas kritis harus berupa angka non-negatif yang valid." },
          { status: 400 }
        );
      }

      if (direction === "lower_is_worse") {
        if (!(warnNum > critNum)) {
          return NextResponse.json(
            {
              error: `Untuk parameter dengan arah "Nilai lebih rendah lebih buruk" (${param}), ambang batas waspada (${warnNum}) harus lebih besar dari ambang batas kritis (${critNum}).`,
            },
            { status: 400 }
          );
        }
      } else if (direction === "higher_is_worse") {
        if (!(warnNum < critNum)) {
          return NextResponse.json(
            {
              error: `Untuk parameter dengan arah "Nilai lebih tinggi lebih buruk" (${param}), ambang batas waspada (${warnNum}) harus lebih kecil dari ambang batas kritis (${critNum}).`,
            },
            { status: 400 }
          );
        }
      }

      warning_threshold = warnNum;
      critical_threshold = critNum;
    }

    // 5. Cek apakah parameter ini sudah pernah dibuat sebelumnya
    const { data: existingConfig } = await supabaseAdmin
      .from("water_source_measurement_configs")
      .select("id, parameter, is_active")
      .eq("water_source_id", id)
      .eq("parameter", param)
      .maybeSingle();

    if (existingConfig) {
      return NextResponse.json(
        {
          error: `Parameter "${param}" sudah pernah dikonfigurasi untuk sumber air ini (Status: ${
            existingConfig.is_active ? "Aktif" : "Nonaktif"
          }). Silakan aktifkan kembali atau perbarui konfigurasi yang sudah ada.`,
        },
        { status: 409 }
      );
    }

    // 6. Simpan konfigurasi baru
    const { data: newConfig, error: insertError } = await supabaseAdmin
      .from("water_source_measurement_configs")
      .insert({
        water_source_id: id,
        parameter: param,
        unit,
        threshold_direction: direction,
        warning_threshold,
        critical_threshold,
        is_active: Boolean(is_active),
      })
      .select()
      .single();

    if (insertError) {
      console.error("Gagal menambahkan konfigurasi pengukuran:", insertError);
      return NextResponse.json(
        { error: insertError.message || "Gagal menyimpan konfigurasi parameter ke database." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Konfigurasi parameter "${param}" berhasil ditambahkan.`,
      config: newConfig,
    });
  } catch (err) {
    console.error("Error pada POST measurement-configs:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memproses data." },
      { status: 500 }
    );
  }
}
