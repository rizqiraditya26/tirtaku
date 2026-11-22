-- TIRTAKu: penyempurnaan pengukuran manual sumber air
-- Versi: 20261122_02
-- Tujuan:
-- 1. Menyediakan ringkasan kondisi keseluruhan dari pembacaan terbaru tiap parameter aktif.
-- 2. Menentukan pembacaan volume terbaru secara deterministik saat measured_at sama.
-- 3. Mewajibkan alasan ketika status operasional diubah melalui aplikasi.
--
-- Jalankan SATU KALI di Supabase SQL Editor setelah migrasi
-- 20261122_water_source_manual_measurements_v3.sql berhasil.
-- Tidak membuat data pengukuran/configurasi contoh dan tidak mengubah data lama.

BEGIN;

-- ============================================================
-- 1. VIEW RINGKASAN KONDISI SUMBER AIR
-- ============================================================
-- Satu pembacaan terbaru dipilih untuk setiap konfigurasi/parameter.
-- Kondisi keseluruhan mengambil kondisi terburuk dari parameter yang
-- mempunyai pembacaan terbaru. Jika belum ada pembacaan yang dapat
-- dinilai, hasilnya belum_diketahui.
--
-- security_invoker=true memastikan hak akses dan RLS tabel dasar
-- tetap mengikuti pengguna yang membaca view.

CREATE OR REPLACE VIEW public.water_source_availability_summary
WITH (security_invoker = true)
AS
WITH latest_readings AS (
  SELECT DISTINCT ON (r.measurement_config_id)
    r.water_source_id,
    r.measurement_config_id,
    r.availability_condition,
    r.measured_value,
    r.measured_at,
    r.created_at
  FROM public.water_source_readings AS r
  ORDER BY
    r.measurement_config_id,
    r.measured_at DESC,
    r.created_at DESC,
    r.id DESC
),
source_conditions AS (
  SELECT
    ws.id AS water_source_id,
    ws.city_id,
    ws.name AS water_source_name,
    ws.type AS water_source_type,
    COUNT(mc.id) FILTER (WHERE mc.is_active) AS active_parameter_count,
    COUNT(lr.measurement_config_id) AS measured_parameter_count,
    MAX(lr.measured_at) AS latest_measured_at,
    CASE
      WHEN COUNT(lr.measurement_config_id) = 0
        THEN 'belum_diketahui'
      WHEN BOOL_OR(lr.availability_condition = 'kritis')
        THEN 'kritis'
      WHEN BOOL_OR(lr.availability_condition = 'waspada')
        THEN 'waspada'
      WHEN BOOL_AND(lr.availability_condition = 'normal')
        THEN 'normal'
      ELSE 'belum_diketahui'
    END AS overall_condition
  FROM public.water_sources AS ws
  LEFT JOIN public.water_source_measurement_configs AS mc
    ON mc.water_source_id = ws.id
   AND mc.is_active = true
  LEFT JOIN latest_readings AS lr
    ON lr.measurement_config_id = mc.id
  GROUP BY ws.id, ws.city_id, ws.name, ws.type
)
SELECT
  water_source_id,
  city_id,
  water_source_name,
  water_source_type,
  active_parameter_count,
  measured_parameter_count,
  latest_measured_at,
  overall_condition
FROM source_conditions;

GRANT SELECT ON public.water_source_availability_summary
TO authenticated, service_role;

COMMENT ON VIEW public.water_source_availability_summary IS
'Ringkasan kondisi ketersediaan berdasarkan pembacaan terbaru setiap parameter aktif. Bukan status operasional water_sources.status.';

-- ============================================================
-- 2. PERBAIKI PENENTUAN VOLUME TERKINI
-- ============================================================
-- measured_at menjadi urutan utama. Jika sama, created_at menjadi
-- penentu; id menjadi pemecah seri terakhir.
-- created_at dipatok dengan clock_timestamp() saat trigger berjalan agar
-- urutan tidak mengikuti waktu awal transaksi yang mungkin lebih lama.
-- melalui payload INSERT aplikasi.

CREATE OR REPLACE FUNCTION public.process_manual_water_source_reading()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_config RECORD;
  v_capacity NUMERIC;
BEGIN
  NEW.created_at := clock_timestamp();

  SELECT
    mc.water_source_id,
    mc.parameter,
    mc.unit,
    mc.threshold_direction,
    mc.warning_threshold,
    mc.critical_threshold,
    mc.is_active
  INTO v_config
  FROM public.water_source_measurement_configs AS mc
  WHERE mc.id = NEW.measurement_config_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Konfigurasi pengukuran tidak ditemukan.';
  END IF;

  IF v_config.water_source_id IS DISTINCT FROM NEW.water_source_id THEN
    RAISE EXCEPTION 'Konfigurasi pengukuran bukan milik sumber air yang dipilih.';
  END IF;

  IF v_config.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Konfigurasi pengukuran tidak aktif.';
  END IF;

  IF v_config.warning_threshold IS NULL
     OR v_config.critical_threshold IS NULL THEN
    NEW.availability_condition := 'belum_diketahui';
  ELSIF v_config.threshold_direction = 'lower_is_worse' THEN
    IF NEW.measured_value <= v_config.critical_threshold THEN
      NEW.availability_condition := 'kritis';
    ELSIF NEW.measured_value <= v_config.warning_threshold THEN
      NEW.availability_condition := 'waspada';
    ELSE
      NEW.availability_condition := 'normal';
    END IF;
  ELSE
    IF NEW.measured_value >= v_config.critical_threshold THEN
      NEW.availability_condition := 'kritis';
    ELSIF NEW.measured_value >= v_config.warning_threshold THEN
      NEW.availability_condition := 'waspada';
    ELSE
      NEW.availability_condition := 'normal';
    END IF;
  END IF;

  IF v_config.parameter = 'volume' THEN
    SELECT ws.capacity_liter
      INTO v_capacity
    FROM public.water_sources AS ws
    WHERE ws.id = NEW.water_source_id
    FOR UPDATE;

    IF v_capacity IS NOT NULL AND NEW.measured_value > v_capacity THEN
      RAISE EXCEPTION
        'Volume hasil pengukuran (%) liter melebihi kapasitas sumber air (%) liter.',
        NEW.measured_value, v_capacity;
    END IF;

    -- Pembacaan dengan measured_at lebih baru menang.
    -- Jika measured_at sama, created_at lebih baru menang.
    -- Jika keduanya sama, UUID menjadi pemecah seri deterministik.
    IF NOT EXISTS (
      SELECT 1
      FROM public.water_source_readings AS r
      JOIN public.water_source_measurement_configs AS mc
        ON mc.id = r.measurement_config_id
      WHERE r.water_source_id = NEW.water_source_id
        AND mc.parameter = 'volume'
        AND (
          r.measured_at > NEW.measured_at
          OR (
            r.measured_at = NEW.measured_at
            AND (
              r.created_at > NEW.created_at
              OR (
                r.created_at = NEW.created_at
                AND r.id > NEW.id
              )
            )
          )
        )
    ) THEN
      UPDATE public.water_sources
      SET current_volume_liter = NEW.measured_value
      WHERE id = NEW.water_source_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.process_manual_water_source_reading()
FROM PUBLIC, anon, authenticated, service_role;

-- ============================================================
-- 3. WAJIBKAN ALASAN PERUBAHAN STATUS OPERASIONAL
-- ============================================================
-- Perubahan status dari aplikasi harus melalui RPC
-- change_water_source_operational_status(...).
-- Perubahan melalui SQL administratif atau service_role
-- (auth.uid() IS NULL) tetap dapat dilakukan dan akan tercatat
-- dengan change_note NULL.

CREATE OR REPLACE FUNCTION public.record_water_source_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_change_note TEXT;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_change_note := NULLIF(
      BTRIM(current_setting('app.water_source_status_change_note', true)),
      ''
    );

    IF auth.uid() IS NOT NULL AND v_change_note IS NULL THEN
      RAISE EXCEPTION
        'Alasan perubahan status wajib diisi. Gunakan fungsi change_water_source_operational_status.';
    END IF;

    INSERT INTO public.water_source_status_history (
      water_source_id,
      old_status,
      new_status,
      changed_by,
      change_note,
      changed_at
    )
    VALUES (
      OLD.id,
      OLD.status,
      NEW.status,
      auth.uid(),
      v_change_note,
      now()
    );
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.record_water_source_status_change()
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.change_water_source_operational_status(
  p_water_source_id UUID,
  p_new_status TEXT,
  p_change_note TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_city_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  IF p_new_status IS NULL
     OR p_new_status NOT IN (
       'menunggu_verifikasi',
       'aman',
       'waspada',
       'kritis'
     ) THEN
    RAISE EXCEPTION 'Status operasional tidak valid.';
  END IF;

  IF p_change_note IS NULL
     OR BTRIM(p_change_note) = ''
     OR LENGTH(BTRIM(p_change_note)) > 1000 THEN
    RAISE EXCEPTION
      'Alasan perubahan status wajib diisi dan maksimal 1000 karakter.';
  END IF;

  SELECT ws.city_id
    INTO v_city_id
  FROM public.water_sources AS ws
  WHERE ws.id = p_water_source_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sumber air tidak ditemukan.';
  END IF;

  IF NOT public.is_active_superadmin()
     AND NOT (
       public.is_active_user()
       AND public.get_auth_user_role() IN ('admin', 'officer')
       AND public.get_auth_user_city_id() = v_city_id
     ) THEN
    RAISE EXCEPTION
      'Kamu tidak memiliki izin untuk mengubah status sumber air ini.';
  END IF;

  PERFORM set_config(
    'app.water_source_status_change_note',
    BTRIM(p_change_note),
    true
  );

  UPDATE public.water_sources
  SET status = p_new_status
  WHERE id = p_water_source_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.change_water_source_operational_status(UUID, TEXT, TEXT)
FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.change_water_source_operational_status(UUID, TEXT, TEXT)
TO authenticated;

COMMENT ON FUNCTION public.change_water_source_operational_status(UUID, TEXT, TEXT) IS
'RPC perubahan status operasional sumber air. Memerlukan alasan dan mencatatnya ke water_source_status_history.';

COMMIT;

-- ============================================================
-- CATATAN PENGEMBANGAN APLIKASI
-- ============================================================
-- 1. Halaman ringkasan membaca public.water_source_availability_summary.
-- 2. Perubahan status operasional dari aplikasi wajib memanggil RPC
--    change_water_source_operational_status dengan tiga argumen.
-- 3. Jangan lagi melakukan UPDATE status secara langsung dari aplikasi.
-- 4. Kondisi keseluruhan bukan pengganti water_sources.status.
-- 5. Jika ambang batas konfigurasi berubah, riwayat pembacaan lama
--    tidak dihitung ulang; kondisi memakai hasil saat pembacaan dibuat.
