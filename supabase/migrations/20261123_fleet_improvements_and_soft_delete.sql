-- ==============================================================================
-- MIGRASI TIRTAKu: PENYEMPURNAAN MODUL ARMADA & SOFT DELETE (TAHAP 7)
-- File: 20261123_fleet_improvements_and_soft_delete.sql
--
-- Ringkasan Perubahan:
-- 1. Penambahan Kolom Informasi Armada:
--    - owner_institution TEXT: Lembaga pemilik armada (inputan teks).
--    - base_location TEXT: Lokasi pangkalan armada tangki air.
--    - fuel_capacity_liter NUMERIC: Kapasitas tangki bahan bakar kendaraan (liter).
--    - current_fuel_liter NUMERIC: Sisa bahan bakar yang saat ini tersedia (liter).
--    - fuel_consumption_per_km NUMERIC: Estimasi konsumsi BBM per kilometer (liter/km).
-- 2. Dukungan Soft Delete & Restorasi Armada:
--    - deleted_at TIMESTAMPTZ NULL pada public.fleets.
--    - Pencegahan soft delete bila armada sedang bertugas dalam distribusi aktif.
--    - Pencegahan DELETE fisik (hard delete) pada tabel fleets.
--    - Hanya Superadmin yang berwenang memulihkan (restore) armada yang terhapus.
-- 3. Fungsi RPC Restorasi:
--    - public.restore_fleet(p_fleet_id UUID) khusus Superadmin.
-- 4. Pembaruan RLS Policy public.fleets:
--    - Superadmin dapat membaca seluruh data (termasuk yang terhapus).
--    - Admin, Officer, Driver hanya dapat membaca armada aktif (deleted_at IS NULL).
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. PENAMBAHAN KOLOM PADA public.fleets
-- ------------------------------------------------------------------------------

-- A. Informasi Lembaga, Pangkalan & BBM
ALTER TABLE public.fleets
  ADD COLUMN IF NOT EXISTS owner_institution TEXT NULL,
  ADD COLUMN IF NOT EXISTS base_location TEXT NULL,
  ADD COLUMN IF NOT EXISTS fuel_capacity_liter NUMERIC NULL,
  ADD COLUMN IF NOT EXISTS current_fuel_liter NUMERIC NULL,
  ADD COLUMN IF NOT EXISTS fuel_consumption_per_km NUMERIC NULL;

-- B. Kolom Soft Delete
ALTER TABLE public.fleets
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- ------------------------------------------------------------------------------
-- 2. CONSTRAINT VALIDASI BBM
-- ------------------------------------------------------------------------------

ALTER TABLE public.fleets
  DROP CONSTRAINT IF EXISTS fleets_fuel_capacity_check;
ALTER TABLE public.fleets
  ADD CONSTRAINT fleets_fuel_capacity_check
  CHECK (fuel_capacity_liter IS NULL OR fuel_capacity_liter > 0);

ALTER TABLE public.fleets
  DROP CONSTRAINT IF EXISTS fleets_current_fuel_check;
ALTER TABLE public.fleets
  ADD CONSTRAINT fleets_current_fuel_check
  CHECK (current_fuel_liter IS NULL OR current_fuel_liter >= 0);

ALTER TABLE public.fleets
  DROP CONSTRAINT IF EXISTS fleets_fuel_limit_check;
ALTER TABLE public.fleets
  ADD CONSTRAINT fleets_fuel_limit_check
  CHECK (current_fuel_liter IS NULL OR fuel_capacity_liter IS NULL OR current_fuel_liter <= fuel_capacity_liter);

ALTER TABLE public.fleets
  DROP CONSTRAINT IF EXISTS fleets_fuel_consumption_check;
ALTER TABLE public.fleets
  ADD CONSTRAINT fleets_fuel_consumption_check
  CHECK (fuel_consumption_per_km IS NULL OR fuel_consumption_per_km > 0);

-- ------------------------------------------------------------------------------
-- 3. INDEX UNTUK PERFORMA QUERY SOFT DELETE
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_fleets_deleted_at
  ON public.fleets(deleted_at);

CREATE INDEX IF NOT EXISTS idx_fleets_active_city
  ON public.fleets(city_id)
  WHERE deleted_at IS NULL;

-- ------------------------------------------------------------------------------
-- 4. PENCEGAHAN DELETE FISIK (HARD DELETE) PADA FLEETS
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_fleet_physical_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Penghapusan fisik armada tidak diizinkan. Gunakan operasi soft delete (kolom deleted_at).';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_fleet_physical_delete ON public.fleets;
CREATE TRIGGER trg_prevent_fleet_physical_delete
  BEFORE DELETE ON public.fleets
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_fleet_physical_delete();

-- ------------------------------------------------------------------------------
-- 5. PEMBARUAN TRIGGER PROTEKSI UPDATE ARMADA (Soft Delete, Restore, Driver Guard)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.protect_fleet_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_role TEXT;
BEGIN
  v_caller_role := public.get_auth_user_role();

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.updated_at := now();
    IF NEW.status = 'bertugas' THEN
      RAISE EXCEPTION 'Armada baru harus berstatus tersedia atau pemeliharaan; status bertugas memerlukan distribusi aktif.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Akses ditolak: id dan created_at armada tidak boleh diubah setelah data dibuat.';
  END IF;

  -- 1. Operasi Soft Delete (deleted_at NULL -> NOT NULL)
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    -- Larang menghapus armada yang sedang bertugas dalam distribusi aktif
    IF EXISTS (
      SELECT 1 FROM public.distributions d
      WHERE d.fleet_id = OLD.id AND d.status IN ('dijadwalkan', 'proses')
    ) THEN
      RAISE EXCEPTION 'Armada tidak dapat dihapus selama masih memiliki penugasan distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
    END IF;

    -- Hanya Admin atau Superadmin yang berwenang soft delete
    IF auth.uid() IS NOT NULL AND v_caller_role NOT IN ('admin', 'superadmin') THEN
      RAISE EXCEPTION 'Akses ditolak: Hanya Admin dan Superadmin yang berwenang menghapus armada.';
    END IF;
  END IF;

  -- 2. Operasi Pemulihan / Restore (deleted_at NOT NULL -> NULL)
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    IF NOT public.is_active_superadmin() THEN
      RAISE EXCEPTION 'Akses ditolak: Hanya Superadmin yang berwenang memulihkan armada yang telah terhapus.';
    END IF;
  END IF;

  -- 3. Larang mengubah field lain pada armada yang sedang terhapus
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NOT NULL THEN
    IF NEW.plate_number IS DISTINCT FROM OLD.plate_number
       OR NEW.vehicle_type IS DISTINCT FROM OLD.vehicle_type
       OR NEW.capacity_liter IS DISTINCT FROM OLD.capacity_liter
       OR NEW.owner_institution IS DISTINCT FROM OLD.owner_institution
       OR NEW.base_location IS DISTINCT FROM OLD.base_location
       OR NEW.fuel_capacity_liter IS DISTINCT FROM OLD.fuel_capacity_liter
       OR NEW.current_fuel_liter IS DISTINCT FROM OLD.current_fuel_liter
       OR NEW.fuel_consumption_per_km IS DISTINCT FROM OLD.fuel_consumption_per_km
       OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Armada yang telah dihapus tidak dapat diubah. Pulihkan armada terlebih dahulu sebelum melakukan pengeditan.';
    END IF;
  END IF;

  -- 4. Invarian Status Operasional Berlaku untuk Semua Role
  IF NEW.status = 'bertugas' AND NOT EXISTS (
    SELECT 1 FROM public.distributions d
    WHERE d.fleet_id = OLD.id AND d.status IN ('dijadwalkan', 'proses')
  ) THEN
    RAISE EXCEPTION 'Status armada tidak dapat menjadi bertugas tanpa distribusi aktif.';
  END IF;

  IF NEW.status IN ('tersedia', 'pemeliharaan') AND EXISTS (
    SELECT 1 FROM public.distributions d
    WHERE d.fleet_id = OLD.id AND d.status IN ('dijadwalkan', 'proses')
  ) THEN
    RAISE EXCEPTION 'Armada yang memiliki distribusi aktif tidak dapat diubah menjadi tersedia atau pemeliharaan.';
  END IF;

  -- 5. Batasan Akses Pengemudi (Driver Guard)
  IF auth.uid() IS NOT NULL AND v_caller_role = 'driver' THEN
    IF NEW.city_id IS DISTINCT FROM OLD.city_id
       OR NEW.plate_number IS DISTINCT FROM OLD.plate_number
       OR NEW.vehicle_type IS DISTINCT FROM OLD.vehicle_type
       OR NEW.capacity_liter IS DISTINCT FROM OLD.capacity_liter
       OR NEW.owner_institution IS DISTINCT FROM OLD.owner_institution
       OR NEW.base_location IS DISTINCT FROM OLD.base_location
       OR NEW.fuel_capacity_liter IS DISTINCT FROM OLD.fuel_capacity_liter
       OR NEW.current_fuel_liter IS DISTINCT FROM OLD.current_fuel_liter
       OR NEW.fuel_consumption_per_km IS DISTINCT FROM OLD.fuel_consumption_per_km
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
      RAISE EXCEPTION 'Akses ditolak: Pengemudi hanya berwenang memperbarui status operasional armada.';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.distributions d
      WHERE d.fleet_id = OLD.id AND d.driver_id = auth.uid()
        AND (d.status IN ('dijadwalkan', 'proses') OR (d.status = 'selesai' AND OLD.status = 'bertugas'))
    ) THEN
      RAISE EXCEPTION 'Akses ditolak: Anda hanya dapat memperbarui status armada yang terkait tugas distribusi Anda.';
    END IF;

    IF NEW.status = 'bertugas' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.distributions d
        WHERE d.fleet_id = OLD.id AND d.driver_id = auth.uid()
          AND d.status IN ('dijadwalkan', 'proses')
      ) THEN
        RAISE EXCEPTION 'Armada hanya dapat diubah menjadi bertugas jika terdapat jadwal aktif milik Anda.';
      END IF;
    ELSIF NEW.status = 'tersedia' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.distributions d
        WHERE d.fleet_id = OLD.id AND d.driver_id = auth.uid() AND d.status = 'selesai'
          AND NOT EXISTS (
            SELECT 1 FROM public.distributions d_newer
            WHERE d_newer.fleet_id = d.fleet_id
              AND (d_newer.created_at > d.created_at
                OR (d_newer.created_at = d.created_at AND d_newer.id > d.id))
          )
      ) OR EXISTS (
        SELECT 1 FROM public.distributions d
        WHERE d.fleet_id = OLD.id AND d.status IN ('dijadwalkan', 'proses')
      ) THEN
        RAISE EXCEPTION 'Armada hanya dapat dikembalikan tersedia oleh sopir pada penugasan terakhir yang telah selesai.';
      END IF;
    ELSE
      RAISE EXCEPTION 'Pengemudi hanya diizinkan mengatur status armada menjadi bertugas atau tersedia.';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_fleet_updates ON public.fleets;
CREATE TRIGGER trg_protect_fleet_updates
  BEFORE INSERT OR UPDATE ON public.fleets
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_fleet_updates();

-- ------------------------------------------------------------------------------
-- 6. FUNGSI RPC PEMULIHAN ARMADA TERHAPUS (Hanya Superadmin)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.restore_fleet(p_fleet_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_active_superadmin() THEN
    RAISE EXCEPTION 'Akses ditolak: Hanya Superadmin yang berwenang memulihkan data armada yang terhapus.';
  END IF;

  UPDATE public.fleets
  SET deleted_at = NULL,
      updated_at = now()
  WHERE id = p_fleet_id
    AND deleted_at IS NOT NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Armada yang terhapus tidak ditemukan atau sudah aktif.';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.restore_fleet(UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. PEMBARUAN RLS POLICY PADA public.fleets
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "fleets_select" ON public.fleets;
CREATE POLICY "fleets_select"
  ON public.fleets FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "fleets_update" ON public.fleets;
CREATE POLICY "fleets_update"
  ON public.fleets FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        (public.get_auth_user_role() IN ('admin', 'officer') AND deleted_at IS NULL)
        OR (
          public.get_auth_user_role() = 'driver'
          AND deleted_at IS NULL
          AND EXISTS (
            SELECT 1 FROM public.distributions d
            WHERE d.fleet_id = fleets.id
              AND d.driver_id = auth.uid()
              AND (d.status IN ('dijadwalkan', 'proses') OR (d.status = 'selesai' AND fleets.status = 'bertugas'))
          )
        )
      )
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        public.get_auth_user_role() = 'admin'
        OR (public.get_auth_user_role() = 'officer' AND deleted_at IS NULL)
        OR (public.get_auth_user_role() = 'driver' AND deleted_at IS NULL)
      )
    )
  );

COMMIT;
