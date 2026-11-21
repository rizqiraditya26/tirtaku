-- ==============================================================================
-- MIGRASI TIRTAKu: SOFT DELETE & RESTORASI MANAJEMEN KOTA
-- File: 20261121_superadmin_city_soft_delete.sql
-- Keterangan:
-- 1. Menambahkan kolom deleted_at TIMESTAMPTZ NULL pada public.cities.
-- 2. Menambahkan check constraint integritas status kota (Aktif, Nonaktif, Terhapus).
-- 3. Memperbarui public.is_active_user() agar kota terhapus tidak memiliki akses operasional,
--    dengan tetap mempertahankan akses superadmin tanpa city_id.
-- 4. Memperbarui trigger pencegahan penonaktifan dan soft delete saat ada distribusi aktif.
-- 5. Menambahkan trigger proteksi kota terhapus:
--    - Mencegah pengeditan kota terhapus sebelum dipulihkan (termasuk perubahan timestamp deleted_at).
--    - Memastikan pemulihan hanya mengubah status ke Nonaktif (is_active = false)
--      dan menolak perubahan data (nama, provinsi, koordinat) saat pemulihan.
--    - Menolak perubahan data saat operasi soft delete.
--    - Tidak mengintervensi updated_at agar tetap dikelola secara konsisten oleh trg_cities_touch_updated_at.
-- 6. Menolak DELETE fisik pada public.cities.
-- 7. Menyesuaikan RLS policy cities_select.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. PENAMBAHAN KOLOM deleted_at PADA public.cities
-- ------------------------------------------------------------------------------

ALTER TABLE public.cities
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ NULL;

-- Index parsial untuk query performa
CREATE INDEX IF NOT EXISTS idx_cities_deleted_at 
  ON public.cities(deleted_at);

CREATE INDEX IF NOT EXISTS idx_cities_active_not_deleted 
  ON public.cities(is_active) 
  WHERE deleted_at IS NULL;

-- ------------------------------------------------------------------------------
-- 2. CONSTRAINT STATUS KOTA
-- Matriks:
-- - Aktif: is_active = true AND deleted_at IS NULL
-- - Nonaktif: is_active = false AND deleted_at IS NULL
-- - Terhapus: is_active = false AND deleted_at IS NOT NULL
-- - Dilarang: is_active = true AND deleted_at IS NOT NULL
-- ------------------------------------------------------------------------------

ALTER TABLE public.cities
  DROP CONSTRAINT IF EXISTS chk_cities_deleted_status;

ALTER TABLE public.cities
  ADD CONSTRAINT chk_cities_deleted_status
  CHECK (deleted_at IS NULL OR is_active = false);

-- ------------------------------------------------------------------------------
-- 3. PEMBARUAN HELPER FUNCTION is_active_user()
-- Mempertahankan seluruh aturan otorisasi core migration:
-- - Superadmin (is_active = true AND role = 'superadmin' AND city_id IS NULL)
-- - Operational (admin, officer, driver) wajib kota aktif dan belum terhapus
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    LEFT JOIN public.cities c ON c.id = p.city_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        (p.role = 'superadmin' AND p.city_id IS NULL)
        OR (p.role IN ('admin', 'officer', 'driver')
            AND p.city_id IS NOT NULL 
            AND c.is_active = true 
            AND c.deleted_at IS NULL)
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 4. TRIGGER: PENCEGAHAN PENONAKTIFAN & SOFT DELETE DENGAN DISTRIBUSI AKTIF
-- Kota tidak boleh dinonaktifkan atau dihapus jika masih ada distribusi
-- berstatus 'dijadwalkan' atau 'proses'.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_city_deactivation_with_active_distributions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Periksa jika is_active berubah true -> false
  -- ATAU deleted_at berubah NULL -> NOT NULL (Soft Delete)
  IF ((OLD.is_active IS TRUE AND NEW.is_active IS FALSE) OR (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL))
     AND EXISTS (
       SELECT 1 FROM public.distributions d
       WHERE d.city_id = OLD.id
         AND d.status IN ('dijadwalkan', 'proses')
     ) THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'Kota tidak dapat dihapus selama masih memiliki distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
    ELSE
      RAISE EXCEPTION 'Kota tidak dapat dinonaktifkan selama masih memiliki distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cities_prevent_deactivation ON public.cities;
CREATE TRIGGER trg_cities_prevent_deactivation
  BEFORE UPDATE OF is_active, deleted_at ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_city_deactivation_with_active_distributions();

REVOKE EXECUTE ON FUNCTION public.prevent_city_deactivation_with_active_distributions() FROM PUBLIC, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. TRIGGER: PROTEKSI PENGEDITAN KOTA TERHAPUS & ATURAN PEMULIHAN
-- - Kota terhapus tidak boleh diubah datanya sebelum dipulihkan (termasuk nilai deleted_at).
-- - Pemulihan hanya boleh memulihkan status ke Nonaktif (is_active = false)
--   dan menolak perubahan nama, provinsi, koordinat secara bersamaan.
-- - Soft delete hanya menandai terhapus dan menolak perubahan data bersamaan.
-- - updated_at tidak disentuh di sini agar konsisten dikelola oleh trg_cities_touch_updated_at.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.protect_deleted_city_operations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- 1. Jika kota sedang dalam status terhapus dan BUKAN sedang dipulihkan (tetap terhapus)
  -- Perubahan data atribut maupun perubahan nilai deleted_at dilarang keras
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NOT NULL THEN
    IF (OLD.name IS DISTINCT FROM NEW.name
        OR OLD.province IS DISTINCT FROM NEW.province
        OR OLD.latitude IS DISTINCT FROM NEW.latitude
        OR OLD.longitude IS DISTINCT FROM NEW.longitude
        OR OLD.is_active IS DISTINCT FROM NEW.is_active
        OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at) THEN
      RAISE EXCEPTION 'Kota yang berstatus terhapus tidak dapat diubah (termasuk timestamp penghapusan). Pulihkan kota terlebih dahulu sebelum melakukan pengeditan.';
    END IF;
  END IF;

  -- 2. Jika kota sedang dipulihkan (deleted_at berubah dari NOT NULL menjadi NULL)
  IF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    -- Operasi pemulihan dilarang mengubah data atribut kota (nama, provinsi, koordinat)
    IF (OLD.name IS DISTINCT FROM NEW.name
        OR OLD.province IS DISTINCT FROM NEW.province
        OR OLD.latitude IS DISTINCT FROM NEW.latitude
        OR OLD.longitude IS DISTINCT FROM NEW.longitude) THEN
      RAISE EXCEPTION 'Operasi pemulihan hanya boleh memulihkan status kota. Perubahan data kota (nama, provinsi, koordinat) harus dilakukan melalui operasi pengeditan terpisah setelah kota dipulihkan.';
    END IF;

    -- Kota yang dipulihkan wajib berstatus Nonaktif (is_active = false)
    IF NEW.is_active IS TRUE THEN
      RAISE EXCEPTION 'Kota yang dipulihkan harus berstatus nonaktif terlebih dahulu. Aktifkan kota secara terpisah setelah pemulihan.';
    END IF;
    NEW.is_active := false;
  END IF;

  -- 3. Jika kota sedang di-soft delete (deleted_at berubah dari NULL menjadi NOT NULL)
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    -- Operasi penghapusan dilarang digabungkan dengan pengeditan data atribut kota
    IF (OLD.name IS DISTINCT FROM NEW.name
        OR OLD.province IS DISTINCT FROM NEW.province
        OR OLD.latitude IS DISTINCT FROM NEW.latitude
        OR OLD.longitude IS DISTINCT FROM NEW.longitude) THEN
      RAISE EXCEPTION 'Operasi penghapusan hanya boleh menandai status kota terhapus. Perubahan data kota tidak boleh digabungkan dengan tindakan penghapusan.';
    END IF;
    NEW.is_active := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_deleted_city_operations ON public.cities;
DROP TRIGGER IF EXISTS trg_cities_protect_deleted_operations ON public.cities;
CREATE TRIGGER trg_cities_protect_deleted_operations
  BEFORE UPDATE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.protect_deleted_city_operations();

REVOKE EXECUTE ON FUNCTION public.protect_deleted_city_operations() FROM PUBLIC, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. TRIGGER: LARANGAN KERAS HARD DELETE FISIK
-- Mencegah query DELETE FROM public.cities, termasuk dari service_role.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_city_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Penghapusan fisik kota tidak diizinkan. Gunakan mekanisme Soft Delete (deleted_at = now()) agar riwayat data operasional tetap terjaga.';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cities_prevent_delete ON public.cities;
CREATE TRIGGER trg_cities_prevent_delete
  BEFORE DELETE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_city_delete();

REVOKE EXECUTE ON FUNCTION public.prevent_city_delete() FROM PUBLIC, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 7. PEMBARUAN RLS POLICY: cities_select
-- Superadmin dapat melihat seluruh kota (termasuk yang terhapus).
-- Pengguna operasional aktif hanya dapat melihat kotanya sendiri atau kota aktif,
-- dan kota yang dilihat HARUS belum terhapus (deleted_at IS NULL).
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "cities_select" ON public.cities;
CREATE POLICY "cities_select"
  ON public.cities FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND deleted_at IS NULL
      AND (
        id = public.get_auth_user_city_id()
        OR is_active = true
      )
    )
  );

COMMIT;
