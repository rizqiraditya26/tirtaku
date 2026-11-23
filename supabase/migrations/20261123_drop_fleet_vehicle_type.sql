-- ==============================================================================
-- Migration: 20261123_drop_fleet_vehicle_type.sql
-- Tujuan: Menghapus kolom 'vehicle_type' yang redundan dari tabel public.fleets
--         dan memperbarui trigger guard_fleets_update agar tidak lagi merujuk vehicle_type.
-- ==============================================================================

BEGIN;

-- 1. Perbarui fungsi trigger guard_fleets_update tanpa referensi ke vehicle_type
CREATE OR REPLACE FUNCTION public.guard_fleets_update()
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

  -- 3. Larang mengubah field lain pada armada yang sedang terhapus (tanpa vehicle_type)
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NOT NULL THEN
    IF NEW.plate_number IS DISTINCT FROM OLD.plate_number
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

  -- 5. Batasan Akses Pengemudi (Driver Guard - tanpa vehicle_type)
  IF auth.uid() IS NOT NULL AND v_caller_role = 'driver' THEN
    IF NEW.city_id IS DISTINCT FROM OLD.city_id
       OR NEW.plate_number IS DISTINCT FROM OLD.plate_number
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

-- 2. Hapus kolom vehicle_type dari tabel public.fleets
ALTER TABLE public.fleets
  DROP COLUMN IF EXISTS vehicle_type;

COMMIT;
