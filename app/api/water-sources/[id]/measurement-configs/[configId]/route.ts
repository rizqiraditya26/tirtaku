import { NextRequest, NextResponse } from "next/server";
import { verifyOperationalApi } from "@/lib/auth/verifyOperationalApi";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  MeasurementParameter,
  MeasurementUnit,
  ThresholdDirection,
  WaterSourceType,
} from "@/types/database";
import {
  SOURCE_TYPE_PARAMETERS,
  PARAMETER_UNITS,
  PARAMETER_DIRECTIONS,
} from "@/types/database";

interface RouteContext {
  params: Promise<{ id: string; configId: string }>;
}

/**
 * GET /api/water-sources/[id]/measurement-configs/[configId]
 * Mengambil satu konfigurasi parameter spesifik beserta status keterkaitan pembacaan.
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

  const { id, configId } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil sumber air & cek batas wilayah kota
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, type, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Ambil konfigurasi
  const { data: config, error: configError } = await supabaseAdmin
    .from("water_source_measurement_configs")
    .select("*")
    .eq("id", configId)
    .eq("water_source_id", id)
    .maybeSingle();

  if (configError || !config) {
    return NextResponse.json(
      { error: "Konfigurasi parameter pengukuran tidak ditemukan." },
      { status: 404 }
    );
  }

  // 3. Cek apakah sudah memiliki pembacaan
  const { count } = await supabaseAdmin
    .from("water_source_readings")
    .select("id", { count: "exact", head: true })
    .eq("measurement_config_id", configId);

  return NextResponse.json({
    config: {
      ...config,
      warning_threshold:
        config.warning_threshold !== null ? Number(config.warning_threshold) : null,
      critical_threshold:
        config.critical_threshold !== null ? Number(config.critical_threshold) : null,
      has_readings: (count || 0) > 0,
    },
  });
}

/**
 * PATCH /api/water-sources/[id]/measurement-configs/[configId]
 * Memperbarui konfigurasi parameter pengukuran:
 * - Mengubah ambang batas (warning/critical) dengan validasi pasangan nilai akhir.
 * - Mengaktifkan atau menonaktifkan konfigurasi (is_active).
 * - Mencegah pengubahan parameter, satuan, atau arah jika sudah memiliki pembacaan.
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

  const { id, configId } = await context.params;
  const supabaseAdmin = createAdminClient();

  // 1. Ambil data sumber air & verifikasi hak akses kota
  const { data: waterSource, error: wsError } = await supabaseAdmin
    .from("water_sources")
    .select("id, name, type, city_id")
    .eq("id", id)
    .maybeSingle();

  if (wsError || !waterSource) {
    return NextResponse.json(
      { error: "Sumber air tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!auth.isSuperadmin && waterSource.city_id !== auth.cityId) {
    return NextResponse.json(
      { error: "Akses ditolak: Anda tidak memiliki wewenang untuk sumber air di luar kota Anda." },
      { status: 403 }
    );
  }

  // 2. Ambil data konfigurasi eksisting
  const { data: existingConfig, error: fetchError } = await supabaseAdmin
    .from("water_source_measurement_configs")
    .select("*")
    .eq("id", configId)
    .eq("water_source_id", id)
    .maybeSingle();

  if (fetchError || !existingConfig) {
    return NextResponse.json(
      { error: "Konfigurasi parameter tidak ditemukan." },
      { status: 404 }
    );
  }

  // 3. Cek apakah sudah ada baris di water_source_readings
  const { count: readingsCount } = await supabaseAdmin
    .from("water_source_readings")
    .select("id", { count: "exact", head: true })
    .eq("measurement_config_id", configId);

  const hasReadings = (readingsCount || 0) > 0;

  try {
    const body = await request.json();
    const updatePayload: Record<string, unknown> = {};

    // A. Perubahan Identitas Parameter / Satuan
    if (
      body.parameter !== undefined ||
      body.unit !== undefined ||
      body.threshold_direction !== undefined
    ) {
      const isParamChanged =
        body.parameter !== undefined && body.parameter !== existingConfig.parameter;
      const isUnitChanged =
        body.unit !== undefined && body.unit !== existingConfig.unit;
      const isDirectionChanged =
        body.threshold_direction !== undefined &&
        body.threshold_direction !== existingConfig.threshold_direction;

      if (isParamChanged || isUnitChanged || isDirectionChanged) {
        if (hasReadings) {
          return NextResponse.json(
            {
              error:
                "Parameter, satuan, dan arah ambang tidak dapat diubah setelah ada riwayat pembacaan. Buat konfigurasi baru untuk metode pengukuran berbeda.",
            },
            { status: 400 }
          );
        }

        // Jika belum ada readings, validasi terhadap tipe sumber air
        const targetParam: MeasurementParameter =
          (body.parameter as MeasurementParameter) || existingConfig.parameter;
        const wsType = waterSource.type as WaterSourceType;
        const allowedParams = SOURCE_TYPE_PARAMETERS[wsType] || [];

        if (!allowedParams.includes(targetParam)) {
          return NextResponse.json(
            {
              error: `Sumber air jenis "${wsType}" tidak mendukung parameter "${targetParam}".`,
            },
            { status: 400 }
          );
        }

        const targetUnit: MeasurementUnit =
          (body.unit as MeasurementUnit) || existingConfig.unit;
        const allowedUnits = PARAMETER_UNITS[targetParam] || [];

        if (!allowedUnits.includes(targetUnit)) {
          return NextResponse.json(
            {
              error: `Satuan "${targetUnit}" tidak valid untuk parameter "${targetParam}".`,
            },
            { status: 400 }
          );
        }

        updatePayload.parameter = targetParam;
        updatePayload.unit = targetUnit;
        updatePayload.threshold_direction = PARAMETER_DIRECTIONS[targetParam];
      }
    }

    const effectiveDirection: ThresholdDirection =
      (updatePayload.threshold_direction as ThresholdDirection) ||
      existingConfig.threshold_direction;

    // B. Perubahan Ambang Batas (Warning & Critical Threshold)
    // Sesuai Aturan 2: Periksa pasangan nilai akhir (effective paired values),
    // bahkan ketika hanya salah satu yang dikirim dalam request body.
    if (
      body.warning_threshold !== undefined ||
      body.critical_threshold !== undefined
    ) {
      const targetWarning =
        body.warning_threshold !== undefined
          ? body.warning_threshold === null || body.warning_threshold === ""
            ? null
            : Number(body.warning_threshold)
          : existingConfig.warning_threshold !== null
          ? Number(existingConfig.warning_threshold)
          : null;

      const targetCritical =
        body.critical_threshold !== undefined
          ? body.critical_threshold === null || body.critical_threshold === ""
            ? null
            : Number(body.critical_threshold)
          : existingConfig.critical_threshold !== null
          ? Number(existingConfig.critical_threshold)
          : null;

      const isWarningNull = targetWarning === null;
      const isCriticalNull = targetCritical === null;

      if (isWarningNull !== isCriticalNull) {
        return NextResponse.json(
          {
            error:
              "Ambang batas waspada dan kritis harus sama-sama diisi atau sama-sama dikosongkan (keduanya NULL).",
          },
          { status: 400 }
        );
      }

      if (!isWarningNull && !isCriticalNull) {
        if (
          isNaN(targetWarning!) ||
          targetWarning! < 0 ||
          !isFinite(targetWarning!)
        ) {
          return NextResponse.json(
            { error: "Ambang batas waspada harus berupa angka non-negatif yang valid." },
            { status: 400 }
          );
        }

        if (
          isNaN(targetCritical!) ||
          targetCritical! < 0 ||
          !isFinite(targetCritical!)
        ) {
          return NextResponse.json(
            { error: "Ambang batas kritis harus berupa angka non-negatif yang valid." },
            { status: 400 }
          );
        }

        if (effectiveDirection === "lower_is_worse") {
          if (!(targetWarning! > targetCritical!)) {
            return NextResponse.json(
              {
                error: `Untuk parameter dengan arah "Nilai lebih rendah lebih buruk", ambang batas waspada (${targetWarning}) harus lebih besar dari ambang batas kritis (${targetCritical}).`,
              },
              { status: 400 }
            );
          }
        } else if (effectiveDirection === "higher_is_worse") {
          if (!(targetWarning! < targetCritical!)) {
            return NextResponse.json(
              {
                error: `Untuk parameter dengan arah "Nilai lebih tinggi lebih buruk", ambang batas waspada (${targetWarning}) harus lebih kecil dari ambang batas kritis (${targetCritical}).`,
              },
              { status: 400 }
            );
          }
        }

        updatePayload.warning_threshold = targetWarning;
        updatePayload.critical_threshold = targetCritical;
      } else {
        updatePayload.warning_threshold = null;
        updatePayload.critical_threshold = null;
      }
    }

    // C. Pengubahan Status Aktif (Reaktivasi / Nonaktifkan)
    if (body.is_active !== undefined) {
      updatePayload.is_active = Boolean(body.is_active);
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { message: "Tidak ada data konfigurasi yang diubah.", config: existingConfig },
        { status: 200 }
      );
    }

    updatePayload.updated_at = new Date().toISOString();

    const { data: updated, error: updateError } = await supabaseAdmin
      .from("water_source_measurement_configs")
      .update(updatePayload)
      .eq("id", configId)
      .select()
      .single();

    if (updateError) {
      console.error("Gagal mengupdate konfigurasi pengukuran:", updateError);
      return NextResponse.json(
        { error: updateError.message || "Gagal memperbarui konfigurasi parameter." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Konfigurasi parameter "${updated.parameter}" berhasil diperbarui.`,
      config: {
        ...updated,
        warning_threshold:
          updated.warning_threshold !== null ? Number(updated.warning_threshold) : null,
        critical_threshold:
          updated.critical_threshold !== null ? Number(updated.critical_threshold) : null,
        has_readings: hasReadings,
      },
    });
  } catch (err) {
    console.error("Error pada PATCH measurement-configs:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal server saat memproses data." },
      { status: 500 }
    );
  }
}
