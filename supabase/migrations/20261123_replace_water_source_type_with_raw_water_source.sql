-- =============================================================================
-- MIGRASI: STANDARISASI SUMBER AIR SEBAGAI BAK RESERVOIR & PENGGANTIAN TYPE
-- FILE: supabase/migrations/20261123_replace_water_source_type_with_raw_water_source.sql
-- TANGGAL: 23 November 2026
--
-- DESKRIPSI:
-- 1. Menyeragamkan seluruh fasilitas pengambilan air truk tangki bantuan menjadi
--    "Bak Penampungan / Reservoir Air Bersih" (stasiun pengisian / hidran PDAM).
-- 2. Menghapus kolom 'type' (tandon, sumur_bor, sungai, danau, waduk, mata_air).
-- 3. Menambahkan kolom 'raw_water_source' (asal air baku):
--    - 'air_permukaan' : Air Permukaan (Sungai Kaligarang/Klambu olahan IPA PDAM)
--    - 'mata_air'      : Mata Air Alami Pegunungan (Moedal, Ancar, Kalidoh, dll)
--    - 'sumur_bor'     : Air Tanah Dalam (Sumur Artetis PDAM)
--    - 'lainnya'       : Sumber Lainnya / Campuran
-- 4. Menyesuaikan view public.water_source_availability_summary agar memakai raw_water_source.
-- 5. Memperbarui fungsi validasi parameter pengukuran agar fokus pada parameter bak penampungan:
--    - 'water_level' (Tinggi Muka Air - TMA dalam cm atau m, ideal untuk sensor JSN-SR04T)
--    - 'volume'      (Volume Air dalam Liter)
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. HAPUS TRIGGER & FUNGSI LAMA YANG MENGIKAT KOLOM TYPE
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_protect_water_source_type_with_measurement_config ON public.water_sources;
DROP FUNCTION IF EXISTS public.protect_water_source_type_with_measurement_config();

-- -----------------------------------------------------------------------------
-- 2. TAMBAH KOLOM raw_water_source PADA public.water_sources
-- -----------------------------------------------------------------------------
ALTER TABLE public.water_sources
  ADD COLUMN IF NOT EXISTS raw_water_source TEXT;

-- -----------------------------------------------------------------------------
-- 3. MIGRASI DATA DARI KOLOM TYPE KE raw_water_source
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'water_sources' 
      AND column_name = 'type'
  ) THEN
    UPDATE public.water_sources
    SET raw_water_source = CASE
      WHEN type IN ('waduk', 'sungai', 'danau', 'tandon') THEN 'air_permukaan'
      WHEN type = 'mata_air' THEN 'mata_air'
      WHEN type = 'sumur_bor' THEN 'sumur_bor'
      ELSE 'air_permukaan'
    END
    WHERE raw_water_source IS NULL;
  ELSE
    UPDATE public.water_sources
    SET raw_water_source = 'air_permukaan'
    WHERE raw_water_source IS NULL;
  END IF;
END $$;

-- Tetapkan default, NOT NULL, dan CHECK constraint pada raw_water_source
ALTER TABLE public.water_sources
  ALTER COLUMN raw_water_source SET DEFAULT 'air_permukaan',
  ALTER COLUMN raw_water_source SET NOT NULL;

ALTER TABLE public.water_sources
  DROP CONSTRAINT IF EXISTS chk_water_sources_raw_water_source;

ALTER TABLE public.water_sources
  ADD CONSTRAINT chk_water_sources_raw_water_source
  CHECK (raw_water_source IN ('air_permukaan', 'mata_air', 'sumur_bor', 'lainnya'));

-- Indeks untuk performa filter asal air baku
CREATE INDEX IF NOT EXISTS idx_water_sources_raw_water_source
  ON public.water_sources(raw_water_source);

-- -----------------------------------------------------------------------------
-- 4. PERBARUI VIEW public.water_source_availability_summary
-- -----------------------------------------------------------------------------
DROP VIEW IF EXISTS public.water_source_availability_summary CASCADE;

CREATE OR REPLACE VIEW public.water_source_availability_summary
WITH (security_invoker = true)
AS
WITH latest_readings AS (
  SELECT DISTINCT ON (r.measurement_config_id)
    r.measurement_config_id,
    r.availability_condition,
    r.measured_at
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
    ws.raw_water_source,
    ws.verification_status,
    ws.deleted_at,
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
  GROUP BY ws.id, ws.city_id, ws.name, ws.raw_water_source, ws.verification_status, ws.deleted_at
)
SELECT
  water_source_id,
  city_id,
  water_source_name,
  raw_water_source,
  verification_status,
  deleted_at,
  active_parameter_count,
  measured_parameter_count,
  latest_measured_at,
  overall_condition
FROM source_conditions;

GRANT SELECT ON public.water_source_availability_summary TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. HAPUS KOLOM TYPE DARI public.water_sources
-- -----------------------------------------------------------------------------
ALTER TABLE public.water_sources
  DROP CONSTRAINT IF EXISTS water_sources_type_check;

ALTER TABLE public.water_sources
  DROP COLUMN IF EXISTS type CASCADE;

-- -----------------------------------------------------------------------------
-- 6. PERBARUI FUNGSI VALIDASI KONFIGURASI PENGUKURAN
-- -----------------------------------------------------------------------------
-- Seluruh sumber air sekarang adalah bak penampungan / reservoir.
-- Parameter yang sah adalah 'water_level' (TMA) dan 'volume' (Volume Air).
CREATE OR REPLACE FUNCTION public.validate_water_source_measurement_config()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- A. Validasi nilai threshold berpasangan dan non-negatif
  IF (NEW.warning_threshold IS NULL AND NEW.critical_threshold IS NOT NULL)
     OR (NEW.warning_threshold IS NOT NULL AND NEW.critical_threshold IS NULL) THEN
    RAISE EXCEPTION 'warning_threshold dan critical_threshold harus sama-sama NULL atau sama-sama terisi.';
  END IF;

  IF NEW.warning_threshold IS NOT NULL THEN
    IF NEW.warning_threshold < 0 OR NEW.critical_threshold < 0 THEN
      RAISE EXCEPTION 'Nilai threshold tidak boleh negatif.';
    END IF;

    -- Arah threshold untuk bak reservoir selalu lower_is_worse
    -- Nilai semakin kecil = semakin buruk (waspada > kritis)
    IF NEW.warning_threshold <= NEW.critical_threshold THEN
      RAISE EXCEPTION
        'Untuk bak reservoir (arah lower_is_worse), warning_threshold (%) harus lebih besar dari critical_threshold (%).',
        NEW.warning_threshold,
        NEW.critical_threshold;
    END IF;
  END IF;

  -- B. Parameter, satuan, dan arah tidak boleh diubah jika sudah ada pembacaan historis
  IF TG_OP = 'UPDATE'
      AND (
        NEW.parameter <> OLD.parameter
        OR NEW.unit <> OLD.unit
        OR NEW.threshold_direction <> OLD.threshold_direction
      )
      AND EXISTS (
        SELECT 1
        FROM public.water_source_readings AS r
        WHERE r.measurement_config_id = OLD.id
      ) THEN
    RAISE EXCEPTION
      'Parameter, satuan, dan arah ambang tidak dapat diubah setelah ada riwayat pembacaan. Buat konfigurasi baru untuk metode pengukuran berbeda.';
  END IF;

  -- C. Verifikasi keberadaan sumber air
  IF NOT EXISTS (
    SELECT 1 FROM public.water_sources AS ws WHERE ws.id = NEW.water_source_id
  ) THEN
    RAISE EXCEPTION 'Sumber air untuk konfigurasi pengukuran tidak ditemukan.';
  END IF;

  -- D. Validasi kesesuaian parameter & satuan untuk Bak Penampungan / Reservoir
  IF NEW.parameter NOT IN ('water_level', 'volume') THEN
    RAISE EXCEPTION 'Fasilitas bak reservoir hanya mendukung parameter water_level (TMA) atau volume.';
  END IF;

  IF NEW.parameter = 'water_level' AND NEW.unit NOT IN ('cm', 'm') THEN
    RAISE EXCEPTION 'Satuan untuk parameter water_level harus cm atau m.';
  ELSIF NEW.parameter = 'volume' AND NEW.unit <> 'liter' THEN
    RAISE EXCEPTION 'Satuan untuk parameter volume harus liter.';
  END IF;

  IF NEW.threshold_direction <> 'lower_is_worse' THEN
    RAISE EXCEPTION 'Arah ambang batas untuk bak penampungan harus lower_is_worse.';
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;
