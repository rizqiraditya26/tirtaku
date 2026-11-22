-- ==============================================================================
-- MIGRASI TIRTAKu: REVISI SISTEM SUMBER AIR (V4)
-- File: 20261122_water_source_revisions_v4.sql
--
-- Ringkasan Revisi:
-- 1. Penyatuan Status Operasional & Kondisi Ketersediaan:
--    - Kondisi sumber air adalah hasil penilaian fisik ('belum_diketahui', 'normal', 'waspada', 'kritis').
--    - Status verifikasi petugas dipisah ke kolom verification_status ('menunggu_verifikasi', 'terverifikasi').
--    - Ketika kondisi ketersediaan berubah, verification_status otomatis kembali ke 'menunggu_verifikasi'.
-- 2. Dukungan Soft Delete & Restorasi Sumber Air:
--    - Penambahan kolom deleted_at TIMESTAMPTZ NULL pada public.water_sources.
--    - Pencegahan soft delete bila sumber air sedang digunakan distribusi aktif.
--    - Pencegahan DELETE fisik (hard delete) pada tabel water_sources.
--    - Hanya Superadmin yang berwenang memulihkan sumber air terhapus.
-- 3. Fungsi RPC Verifikasi & Restorasi:
--    - public.toggle_water_source_verification(...) untuk verifikasi/batal verifikasi oleh petugas/admin/superadmin.
--    - public.restore_water_source(...) untuk pemulihan sumber air oleh superadmin.
-- 4. Pembaruan View water_source_availability_summary:
--    - Menyertakan kolom verification_status dan deleted_at.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. PENAMBAHAN KOLOM deleted_at & verification_status PADA public.water_sources
-- ------------------------------------------------------------------------------

-- A. Kolom Soft Delete
ALTER TABLE public.water_sources
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_water_sources_deleted_at
  ON public.water_sources(deleted_at);

CREATE INDEX IF NOT EXISTS idx_water_sources_active_city
  ON public.water_sources(city_id)
  WHERE deleted_at IS NULL;

-- B. Kolom Status Verifikasi Petugas
ALTER TABLE public.water_sources
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'menunggu_verifikasi';

-- Migrasi data awal verification_status dari status lama
UPDATE public.water_sources
SET verification_status = CASE
  WHEN status = 'menunggu_verifikasi' THEN 'menunggu_verifikasi'
  ELSE 'terverifikasi'
END
WHERE verification_status IS NULL OR verification_status = 'menunggu_verifikasi';

ALTER TABLE public.water_sources
  DROP CONSTRAINT IF EXISTS water_sources_verification_status_check;

ALTER TABLE public.water_sources
  ADD CONSTRAINT water_sources_verification_status_check
  CHECK (verification_status IN ('menunggu_verifikasi', 'terverifikasi'));

-- C. Perluas Nilai status Menjadi Kondisi Ketersediaan Terpadu
-- ('belum_diketahui', 'normal', 'waspada', 'kritis', 'aman')
ALTER TABLE public.water_sources
  DROP CONSTRAINT IF EXISTS water_sources_status_check;

-- Migrasi baris lama yang berstatus 'menunggu_verifikasi' ke 'belum_diketahui'
UPDATE public.water_sources
SET status = 'belum_diketahui'
WHERE status = 'menunggu_verifikasi';

ALTER TABLE public.water_sources
  ADD CONSTRAINT water_sources_status_check
  CHECK (status IN ('belum_diketahui', 'normal', 'waspada', 'kritis', 'aman'));

-- ------------------------------------------------------------------------------
-- 2. TRIGGER: RESET VERIFIKASI SAAT KONDISI KETERSEDIAAN BERUBAH
-- Sesuai ketentuan: ketika kondisi ketersediaan berubah, status verifikasi
-- otomatis kembali menjadi 'menunggu_verifikasi'.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_water_source_condition_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Jika kondisi ketersediaan (status) berubah, reset verifikasi petugas
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.verification_status := 'menunggu_verifikasi';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_water_source_condition_change ON public.water_sources;
CREATE TRIGGER trg_water_source_condition_change
  BEFORE UPDATE OF status ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_water_source_condition_change();

-- ------------------------------------------------------------------------------
-- 3. TRIGGER & ATURAN KEAMANAN SOFT DELETE SUMBER AIR
-- ------------------------------------------------------------------------------

-- A. Cegah soft delete saat ada tugas distribusi aktif, dan batasi restorasi hanya Superadmin
CREATE OR REPLACE FUNCTION public.protect_active_water_source_soft_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- 1. Soft Delete (deleted_at NULL -> NOT NULL): periksa keterkaitan distribusi aktif
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.distributions d
      WHERE d.water_source_id = OLD.id
        AND d.status IN ('dijadwalkan', 'proses')
    ) THEN
      RAISE EXCEPTION 'Sumber air tidak dapat dihapus selama masih digunakan dalam penugasan distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
    END IF;
  END IF;

  -- 2. Pemulihan (deleted_at NOT NULL -> NULL): wajib Superadmin
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    IF NOT public.is_active_superadmin() THEN
      RAISE EXCEPTION 'Hanya Superadmin yang berwenang memulihkan data sumber air yang telah terhapus.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_active_water_source_soft_delete ON public.water_sources;
CREATE TRIGGER trg_protect_active_water_source_soft_delete
  BEFORE UPDATE OF deleted_at ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_active_water_source_soft_delete();

-- B. Mencegah penghapusan fisik (hard delete) pada tabel water_sources
CREATE OR REPLACE FUNCTION public.prevent_water_source_physical_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Penghapusan fisik sumber air tidak diizinkan. Gunakan operasi soft delete (kolom deleted_at).';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_water_source_physical_delete ON public.water_sources;
CREATE TRIGGER trg_prevent_water_source_physical_delete
  BEFORE DELETE ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_water_source_physical_delete();

-- ------------------------------------------------------------------------------
-- 4. RPC: TOGGLE VERIFIKASI SUMBER AIR OLEH PETUGAS
-- Menggantikan modal status lama menjadi tombol toggle verifikasi / batalkan verifikasi.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.toggle_water_source_verification(
  p_water_source_id UUID,
  p_verify BOOLEAN,
  p_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_city_id UUID;
  v_old_verif TEXT;
  v_new_verif TEXT;
  v_deleted_at TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi pengguna diperlukan.';
  END IF;

  SELECT ws.city_id, ws.verification_status, ws.deleted_at
    INTO v_city_id, v_old_verif, v_deleted_at
  FROM public.water_sources AS ws
  WHERE ws.id = p_water_source_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sumber air tidak ditemukan dalam sistem.';
  END IF;

  IF v_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Sumber air berstatus terhapus tidak dapat diubah status verifikasinya.';
  END IF;

  -- Otorisasi: Superadmin (lintas kota), Admin & Officer (kota masing-masing)
  IF NOT public.is_active_superadmin()
     AND NOT (
       public.is_active_user()
       AND public.get_auth_user_role() IN ('admin', 'officer')
       AND public.get_auth_user_city_id() = v_city_id
     ) THEN
    RAISE EXCEPTION 'Anda tidak memiliki hak wewenang untuk memverifikasi sumber air ini.';
  END IF;

  v_new_verif := CASE WHEN p_verify THEN 'terverifikasi' ELSE 'menunggu_verifikasi' END;

  UPDATE public.water_sources
  SET verification_status = v_new_verif,
      updated_at = now()
  WHERE id = p_water_source_id;

  -- Catat log audit ke water_source_status_history
  INSERT INTO public.water_source_status_history (
    water_source_id,
    old_status,
    new_status,
    changed_by,
    change_note,
    changed_at
  )
  VALUES (
    p_water_source_id,
    v_old_verif,
    v_new_verif,
    auth.uid(),
    COALESCE(
      p_note,
      CASE WHEN p_verify THEN 'Diverifikasi kelayakannya oleh petugas' ELSE 'Verifikasi kelayakan dibatalkan oleh petugas' END
    ),
    now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.toggle_water_source_verification(UUID, BOOLEAN, TEXT)
TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. RPC: PEMULIHAN SUMBER AIR TERHAPUS (HANYA SUPERADMIN)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.restore_water_source(p_water_source_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_active_superadmin() THEN
    RAISE EXCEPTION 'Hanya Superadmin yang berwenang memulihkan sumber air terhapus.';
  END IF;

  UPDATE public.water_sources
  SET deleted_at = NULL,
      updated_at = now()
  WHERE id = p_water_source_id
    AND deleted_at IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sumber air yang terhapus tidak ditemukan atau sudah aktif.';
  END IF;

  -- Catat riwayat pemulihan
  INSERT INTO public.water_source_status_history (
    water_source_id,
    old_status,
    new_status,
    changed_by,
    change_note,
    changed_at
  )
  VALUES (
    p_water_source_id,
    'terhapus',
    'dipulihkan',
    auth.uid(),
    'Sumber air dipulihkan dari soft delete oleh Superadmin',
    now()
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.restore_water_source(UUID)
TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. PERBARUI CONSTRAINT TABLE water_source_status_history
-- Agar mencakup transisi verifikasi dan kondisi terpadu
-- ------------------------------------------------------------------------------

ALTER TABLE public.water_source_status_history
  DROP CONSTRAINT IF EXISTS water_source_status_history_status_check;

ALTER TABLE public.water_source_status_history
  ADD CONSTRAINT water_source_status_history_status_check
  CHECK (
    old_status IN ('menunggu_verifikasi', 'terverifikasi', 'aman', 'normal', 'waspada', 'kritis', 'belum_diketahui', 'terhapus', 'dipulihkan')
    AND new_status IN ('menunggu_verifikasi', 'terverifikasi', 'aman', 'normal', 'waspada', 'kritis', 'belum_diketahui', 'terhapus', 'dipulihkan')
    AND old_status <> new_status
  );

-- ------------------------------------------------------------------------------
-- 7. PERBARUI RLS POLICY PADA public.water_sources
-- Superadmin dapat melihat seluruh data (termasuk deleted_at).
-- Admin, Officer, Driver hanya dapat melihat data non-terhapus (deleted_at IS NULL).
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "water_sources_select" ON public.water_sources;
CREATE POLICY "water_sources_select"
  ON public.water_sources FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "water_sources_update" ON public.water_sources;
CREATE POLICY "water_sources_update"
  ON public.water_sources FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND public.get_auth_user_role() IN ('admin', 'officer')
      AND city_id = public.get_auth_user_city_id()
      AND deleted_at IS NULL
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND public.get_auth_user_role() IN ('admin', 'officer')
      AND city_id = public.get_auth_user_city_id()
      AND deleted_at IS NULL
    )
  );

-- ------------------------------------------------------------------------------
-- 8. PEMBARUAN VIEW water_source_availability_summary
-- Menyertakan verification_status dan deleted_at
-- Catatan: Gunakan DROP VIEW terlebih dahulu karena PostgreSQL melarang penggantian
-- nama atau penambahan urutan kolom di tengah melalui CREATE OR REPLACE VIEW.
-- ------------------------------------------------------------------------------

DROP VIEW IF EXISTS public.water_source_availability_summary CASCADE;

CREATE VIEW public.water_source_availability_summary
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
  GROUP BY ws.id, ws.city_id, ws.name, ws.type, ws.verification_status, ws.deleted_at
)
SELECT
  water_source_id,
  city_id,
  water_source_name,
  water_source_type,
  verification_status,
  deleted_at,
  active_parameter_count,
  measured_parameter_count,
  latest_measured_at,
  overall_condition
FROM source_conditions;

GRANT SELECT ON public.water_source_availability_summary TO authenticated, service_role;

COMMIT;
