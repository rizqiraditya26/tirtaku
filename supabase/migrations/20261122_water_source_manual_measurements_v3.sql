-- =============================================================================
-- MIGRASI TIRTAKu: PENGUKURAN MANUAL & RIWAYAT STATUS SUMBER AIR
-- File: 20261122_water_source_manual_measurements_v3.sql
--
-- Tujuan:
-- 1. Memperluas jenis sumber air: tandon dan danau.
-- 2. Menambahkan konfigurasi parameter pengukuran per sumber air.
-- 3. Menyimpan pembacaan yang seluruhnya dimasukkan secara manual.
-- 4. Menghitung kondisi tiap pembacaan dari ambang batas yang dikonfigurasi.
-- 5. Mencatat riwayat perubahan status operasional sumber air.
--
-- Batasan yang disengaja:
-- - Tidak membuat tabel sensors.
-- - Tidak membuat data sensor atau data simulasi.
-- - Tidak mengubah status operasional secara otomatis dari hasil pengukuran.
-- - Tidak mengisi ambang batas secara asumsi.
-- - Tidak mengubah atau menghapus data sumber air yang sudah ada.
--
-- Prasyarat: migrasi inti TIRTAKu dan migrasi soft delete kota telah diterapkan.
-- Jalankan manual melalui Supabase SQL Editor setelah meninjau seluruh isi.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. PERLUAS JENIS SUMBER AIR
-- -----------------------------------------------------------------------------
-- Nilai lama dipertahankan. Penambahan nilai baru tidak mengubah data lama.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.water_sources
    WHERE type IS NULL
       OR type NOT IN ('waduk', 'mata_air', 'sumur_bor', 'sungai')
  ) THEN
    RAISE EXCEPTION
      'Migrasi dihentikan: ditemukan jenis sumber air yang tidak termasuk daftar tipe lama yang diharapkan. Audit data terlebih dahulu.';
  END IF;
END
$$;

ALTER TABLE public.water_sources
  DROP CONSTRAINT IF EXISTS water_sources_type_check;

ALTER TABLE public.water_sources
  ADD CONSTRAINT water_sources_type_check
  CHECK (
    type IS NOT NULL
    AND type IN ('tandon', 'sumur_bor', 'sungai', 'danau', 'waduk', 'mata_air')
  );

-- -----------------------------------------------------------------------------
-- 2. TABEL KONFIGURASI METODE PENGUKURAN
-- -----------------------------------------------------------------------------
-- Satu sumber air dapat memiliki lebih dari satu parameter.
-- Contoh sungai: water_level dan discharge.
-- Ambang batas tidak diberi default. Kondisi baru dapat dihitung setelah
-- petugas/admin menetapkan warning_threshold dan critical_threshold.
CREATE TABLE public.water_source_measurement_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  water_source_id UUID NOT NULL
    REFERENCES public.water_sources(id) ON DELETE RESTRICT,

  parameter TEXT NOT NULL,
  unit TEXT NOT NULL,
  threshold_direction TEXT NOT NULL,

  warning_threshold NUMERIC,
  critical_threshold NUMERIC,

  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT water_source_measurement_configs_parameter_check
    CHECK (parameter IN ('volume', 'depth_to_water', 'water_level', 'discharge')),

  CONSTRAINT water_source_measurement_configs_unit_check
    CHECK (
      (parameter = 'volume' AND unit = 'liter')
      OR
      (parameter = 'depth_to_water' AND unit IN ('cm', 'm'))
      OR
      (parameter = 'water_level' AND unit IN ('cm', 'm'))
      OR
      (parameter = 'discharge' AND unit IN ('liter_per_second', 'm3_per_second'))
    ),

  CONSTRAINT water_source_measurement_configs_direction_check
    CHECK (
      (parameter IN ('volume', 'water_level', 'discharge')
        AND threshold_direction = 'lower_is_worse')
      OR
      (parameter = 'depth_to_water'
        AND threshold_direction = 'higher_is_worse')
    ),

  CONSTRAINT water_source_measurement_configs_threshold_pair_check
    CHECK (
      (warning_threshold IS NULL AND critical_threshold IS NULL)
      OR
      (
        warning_threshold IS NOT NULL
        AND critical_threshold IS NOT NULL
        AND warning_threshold >= 0
        AND critical_threshold >= 0
        AND warning_threshold < 'Infinity'::numeric
        AND critical_threshold < 'Infinity'::numeric
        AND (
          (threshold_direction = 'lower_is_worse'
            AND warning_threshold > critical_threshold)
          OR
          (threshold_direction = 'higher_is_worse'
            AND warning_threshold < critical_threshold)
        )
      )
    ),

  CONSTRAINT water_source_measurement_configs_source_parameter_uniq
    UNIQUE (water_source_id, parameter)
);

CREATE INDEX water_source_measurement_configs_source_idx
  ON public.water_source_measurement_configs(water_source_id);

-- Validasi kesesuaian parameter dengan jenis sumber air.
CREATE OR REPLACE FUNCTION public.validate_water_source_measurement_config()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_type TEXT;
BEGIN
  -- Identitas parameter dan satuan tidak boleh berubah setelah dipakai
  -- oleh riwayat pembacaan. Ambang batas masih boleh disesuaikan.
  IF TG_OP = 'UPDATE'
     AND (
       NEW.parameter IS DISTINCT FROM OLD.parameter
       OR NEW.unit IS DISTINCT FROM OLD.unit
       OR NEW.threshold_direction IS DISTINCT FROM OLD.threshold_direction
     )
     AND EXISTS (
       SELECT 1
       FROM public.water_source_readings AS r
       WHERE r.measurement_config_id = OLD.id
     ) THEN
    RAISE EXCEPTION
      'Parameter, satuan, dan arah ambang tidak dapat diubah setelah ada riwayat pembacaan. Buat konfigurasi baru untuk metode pengukuran berbeda.';
  END IF;

  SELECT ws.type
    INTO v_type
  FROM public.water_sources AS ws
  WHERE ws.id = NEW.water_source_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sumber air untuk konfigurasi pengukuran tidak ditemukan.';
  END IF;

  IF v_type = 'tandon' AND NEW.parameter <> 'volume' THEN
    RAISE EXCEPTION 'Tandon menggunakan parameter pengukuran volume.';
  ELSIF v_type = 'sumur_bor' AND NEW.parameter <> 'depth_to_water' THEN
    RAISE EXCEPTION 'Sumur bor menggunakan parameter kedalaman muka air (depth_to_water).';
  ELSIF v_type IN ('danau', 'waduk') AND NEW.parameter <> 'water_level' THEN
    RAISE EXCEPTION 'Danau dan waduk menggunakan parameter ketinggian muka air (water_level).';
  ELSIF v_type = 'mata_air' AND NEW.parameter <> 'discharge' THEN
    RAISE EXCEPTION 'Mata air menggunakan parameter debit (discharge).';
  ELSIF v_type = 'sungai' AND NEW.parameter NOT IN ('water_level', 'discharge') THEN
    RAISE EXCEPTION 'Sungai menggunakan parameter ketinggian muka air dan/atau debit.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_water_source_measurement_config
  BEFORE INSERT OR UPDATE OF water_source_id, parameter, unit, threshold_direction, is_active
  ON public.water_source_measurement_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_water_source_measurement_config();

-- Mencegah perubahan jenis sumber air yang membuat konfigurasi pengukuran aktif
-- menjadi tidak sesuai. Konfigurasi nonaktif dapat dipertahankan, tetapi validasi
-- tetap dijalankan saat konfigurasi diaktifkan kembali.
CREATE OR REPLACE FUNCTION public.protect_water_source_type_with_measurement_config()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.type IS DISTINCT FROM OLD.type
     AND EXISTS (
       SELECT 1
       FROM public.water_source_measurement_configs AS mc
       WHERE mc.water_source_id = OLD.id
         AND mc.is_active = true
     ) THEN
    RAISE EXCEPTION
      'Jenis sumber air tidak dapat diubah setelah konfigurasi pengukuran dibuat. Tinjau konfigurasi pengukuran terlebih dahulu.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_water_source_type_with_measurement_config
  BEFORE UPDATE OF type ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_water_source_type_with_measurement_config();

-- -----------------------------------------------------------------------------
-- 3. TABEL RIWAYAT PENGUKURAN MANUAL
-- -----------------------------------------------------------------------------
-- Tidak ada kolom sensor/device dan tidak ada sumber data sensor.
-- Semua baris dibuat melalui input manual oleh pengguna yang berwenang.
CREATE TABLE public.water_source_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  water_source_id UUID NOT NULL
    REFERENCES public.water_sources(id) ON DELETE RESTRICT,

  measurement_config_id UUID NOT NULL
    REFERENCES public.water_source_measurement_configs(id) ON DELETE RESTRICT,

  measured_value NUMERIC NOT NULL,
  availability_condition TEXT NOT NULL DEFAULT 'belum_diketahui',

  measured_at TIMESTAMPTZ NOT NULL,
  recorded_by UUID NOT NULL
    REFERENCES public.profiles(id) ON DELETE RESTRICT,

  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT water_source_readings_value_check
    CHECK (
      measured_value >= 0
      AND measured_value < 'Infinity'::numeric
    ),

  CONSTRAINT water_source_readings_condition_check
    CHECK (
      availability_condition IN (
        'belum_diketahui',
        'normal',
        'waspada',
        'kritis'
      )
    )
);

CREATE INDEX water_source_readings_source_measured_idx
  ON public.water_source_readings(water_source_id, measured_at DESC);

CREATE INDEX water_source_readings_config_measured_idx
  ON public.water_source_readings(measurement_config_id, measured_at DESC);

CREATE INDEX water_source_readings_recorded_by_idx
  ON public.water_source_readings(recorded_by);

-- Validasi hubungan sumber-konfigurasi, hitung kondisi dari ambang konfigurasi,
-- dan sinkronkan current_volume_liter untuk parameter volume.
CREATE OR REPLACE FUNCTION public.process_manual_water_source_reading()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_config RECORD;
  v_capacity NUMERIC;
BEGIN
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
    WHERE ws.id = NEW.water_source_id;

    IF v_capacity IS NOT NULL AND NEW.measured_value > v_capacity THEN
      RAISE EXCEPTION
        'Volume hasil pengukuran (%) liter melebihi kapasitas sumber air (%) liter.',
        NEW.measured_value, v_capacity;
    END IF;

    -- Entri manual yang lebih lama tidak boleh menimpa volume terkini.
    -- Pembacaan dengan waktu sama boleh menjadi nilai terakhir yang dicatat.
    IF NOT EXISTS (
      SELECT 1
      FROM public.water_source_readings AS r
      JOIN public.water_source_measurement_configs AS mc
        ON mc.id = r.measurement_config_id
      WHERE r.water_source_id = NEW.water_source_id
        AND mc.parameter = 'volume'
        AND r.measured_at > NEW.measured_at
    ) THEN
      UPDATE public.water_sources
      SET current_volume_liter = NEW.measured_value
      WHERE id = NEW.water_source_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_process_manual_water_source_reading
  BEFORE INSERT ON public.water_source_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.process_manual_water_source_reading();

-- Riwayat pengukuran bersifat append-only: tidak dapat diedit atau dihapus.
CREATE OR REPLACE FUNCTION public.prevent_water_source_reading_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION
    'Riwayat pengukuran tidak dapat diubah atau dihapus. Buat catatan pengukuran baru untuk koreksi.';
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_water_source_readings_prevent_update
  BEFORE UPDATE ON public.water_source_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_water_source_reading_mutation();

CREATE TRIGGER trg_water_source_readings_prevent_delete
  BEFORE DELETE ON public.water_source_readings
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_water_source_reading_mutation();

-- -----------------------------------------------------------------------------
-- 4. TABEL RIWAYAT PERUBAHAN STATUS OPERASIONAL
-- -----------------------------------------------------------------------------
CREATE TABLE public.water_source_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  water_source_id UUID NOT NULL
    REFERENCES public.water_sources(id) ON DELETE RESTRICT,

  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,

  changed_by UUID
    REFERENCES public.profiles(id) ON DELETE RESTRICT,

  -- Disediakan untuk integrasi alur perubahan status berbasis RPC pada tahap UI.
  -- Pada migrasi ini trigger mencatat identitas dan waktu perubahan; note belum
  -- diisi otomatis oleh UPDATE langsung.
  change_note TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT water_source_status_history_status_check
    CHECK (
      old_status IN ('menunggu_verifikasi', 'aman', 'waspada', 'kritis')
      AND new_status IN ('menunggu_verifikasi', 'aman', 'waspada', 'kritis')
      AND old_status <> new_status
    )
);

CREATE INDEX water_source_status_history_source_changed_idx
  ON public.water_source_status_history(water_source_id, changed_at DESC);

CREATE OR REPLACE FUNCTION public.record_water_source_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.water_source_status_history (
      water_source_id,
      old_status,
      new_status,
      changed_by,
      changed_at
    )
    VALUES (
      OLD.id,
      OLD.status,
      NEW.status,
      auth.uid(),
      now()
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_record_water_source_status_change
  AFTER UPDATE OF status ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.record_water_source_status_change();

-- Riwayat status juga append-only.
CREATE TRIGGER trg_water_source_status_history_prevent_update
  BEFORE UPDATE ON public.water_source_status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_water_source_reading_mutation();

CREATE TRIGGER trg_water_source_status_history_prevent_delete
  BEFORE DELETE ON public.water_source_status_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_water_source_reading_mutation();

-- -----------------------------------------------------------------------------
-- 5. UPDATED_AT UNTUK KONFIGURASI PENGUKURAN
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_water_source_measurement_config_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_water_source_measurement_configs_touch_updated_at
  BEFORE UPDATE ON public.water_source_measurement_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_water_source_measurement_config_updated_at();

-- -----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- -----------------------------------------------------------------------------
ALTER TABLE public.water_source_measurement_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.water_source_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.water_source_status_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.water_source_measurement_configs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.water_source_readings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.water_source_status_history FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.water_source_measurement_configs TO authenticated;
GRANT SELECT, INSERT ON TABLE public.water_source_readings TO authenticated;
GRANT SELECT ON TABLE public.water_source_status_history TO authenticated;

GRANT ALL ON TABLE public.water_source_measurement_configs TO service_role;
GRANT ALL ON TABLE public.water_source_readings TO service_role;
GRANT ALL ON TABLE public.water_source_status_history TO service_role;

-- Konfigurasi: superadmin nasional atau admin/officer aktif di kota sumber air.
CREATE POLICY water_source_measurement_configs_select
  ON public.water_source_measurement_configs
  FOR SELECT TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  );

CREATE POLICY water_source_measurement_configs_insert
  ON public.water_source_measurement_configs
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND public.get_auth_user_role() IN ('admin', 'officer')
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  );

CREATE POLICY water_source_measurement_configs_update
  ON public.water_source_measurement_configs
  FOR UPDATE TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND public.get_auth_user_role() IN ('admin', 'officer')
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND public.get_auth_user_role() IN ('admin', 'officer')
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  );

-- Pembacaan: superadmin atau admin/officer aktif di kota sumber air.
-- recorded_by wajib sama dengan pengguna yang sedang login.
CREATE POLICY water_source_readings_select
  ON public.water_source_readings
  FOR SELECT TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  );

CREATE POLICY water_source_readings_insert
  ON public.water_source_readings
  FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = auth.uid()
    AND (
      public.is_active_superadmin()
      OR (
        public.is_active_user()
        AND public.get_auth_user_role() IN ('admin', 'officer')
        AND EXISTS (
          SELECT 1
          FROM public.water_sources AS ws
          WHERE ws.id = water_source_id
            AND ws.city_id = public.get_auth_user_city_id()
        )
      )
    )
  );

-- Riwayat status hanya dapat dibaca sesuai cakupan kota.
-- INSERT dilakukan secara internal oleh trigger saat status berubah.
CREATE POLICY water_source_status_history_select
  ON public.water_source_status_history
  FOR SELECT TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND EXISTS (
        SELECT 1
        FROM public.water_sources AS ws
        WHERE ws.id = water_source_id
          AND ws.city_id = public.get_auth_user_city_id()
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 7. CABUT EXECUTE FUNGSI TRIGGER DARI CLIENT
-- -----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.validate_water_source_measurement_config()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.protect_water_source_type_with_measurement_config()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.process_manual_water_source_reading()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.prevent_water_source_reading_mutation()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.record_water_source_status_change()
  FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.touch_water_source_measurement_config_updated_at()
  FROM PUBLIC, anon, authenticated, service_role;

COMMIT;

-- =============================================================================
-- SELESAI
--
-- Catatan setelah migrasi:
-- 1. Tidak ada data sensor maupun data pengukuran contoh yang dibuat.
-- 2. Konfigurasi pengukuran dan ambang batas diisi melalui aplikasi secara manual.
-- 3. Jika ambang batas belum diisi, availability_condition = 'belum_diketahui'.
-- 4. Kondisi hasil pengukuran tidak mengubah water_sources.status.
-- 5. Status operasional tetap mengikuti proses verifikasi petugas.
-- 6. Data lama capacity_liter/current_volume_liter tidak diubah atau dihapus.
-- 7. Parameter/satuan/arah ambang dikunci setelah konfigurasi memiliki readings.
-- 8. Pembacaan volume lama tidak menimpa current_volume_liter yang lebih baru.
-- 9. Perubahan ambang batas tidak menghitung ulang riwayat pembacaan terdahulu.
-- 10. change_note belum diisi oleh trigger; memerlukan alur RPC/UI lanjutan.
-- =============================================================================
