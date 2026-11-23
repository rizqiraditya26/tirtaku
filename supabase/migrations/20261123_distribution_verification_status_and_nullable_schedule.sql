-- ==============================================================================
-- MIGRASI DATABASE TIRTAKu: STATUS VERIFIKASI DISTRIBUSI & JADWAL FLEKSIBEL
-- File: 20261123_distribution_verification_status_and_nullable_schedule.sql
--
-- Ringkasan Perubahan:
-- 1. Penambahan Status 'menunggu_verifikasi' pada tabel public.distributions:
--    - Nilai status yang sah: ('menunggu_verifikasi', 'dijadwalkan', 'proses', 'selesai', 'dibatalkan').
--    - Nilai default status untuk baris baru diubah menjadi 'menunggu_verifikasi'.
-- 2. Fleksibilitas Tanggal Jadwal (scheduled_date):
--    - Kolom scheduled_date dijadikan nullable (DROP NOT NULL dan DROP DEFAULT)
--      sehingga saat pembuatan draft/rute baru di tahap menunggu_verifikasi,
--      tanggal tidak wajib diisi terlebih dahulu.
-- 3. Mekanisme Multi-Permohonan Armada & Pengemudi:
--    - Pada status 'menunggu_verifikasi', armada dan driver belum dikunci aktif.
--    - Driver dan armada yang sama dapat dipilih pada permohonan lain yang berstatus
--      'menunggu_verifikasi'.
--    - Penguncian eksklusif (partial unique index & status armada 'bertugas') hanya
--      berlaku saat penugasan diverifikasi dan dijadwalkan (status = 'dijadwalkan').
-- ==============================================================================

BEGIN;

-- 1. Perbarui Constraint Status pada Tabel public.distributions
ALTER TABLE public.distributions DROP CONSTRAINT IF EXISTS distributions_status_check;

ALTER TABLE public.distributions ADD CONSTRAINT distributions_status_check 
  CHECK (
    status IS NOT NULL 
    AND status IN ('menunggu_verifikasi', 'dijadwalkan', 'proses', 'selesai', 'dibatalkan')
  );

-- Atur default status menjadi 'menunggu_verifikasi'
ALTER TABLE public.distributions ALTER COLUMN status SET DEFAULT 'menunggu_verifikasi';

-- 2. Perbarui Kolom scheduled_date agar Nullable (Tanpa Default Current Date Otomatis)
ALTER TABLE public.distributions ALTER COLUMN scheduled_date DROP DEFAULT;
ALTER TABLE public.distributions ALTER COLUMN scheduled_date DROP NOT NULL;

-- 3. Pastikan Indeks Unik Eksklusif Tetap Hanya Berlaku untuk Status Aktif ('dijadwalkan', 'proses')
--    (Status 'menunggu_verifikasi' sengaja tidak dimasukkan ke dalam partial index agar driver & armada 
--     dapat dipilih di beberapa draf/permohonan sebelum diverifikasi).
DROP INDEX IF EXISTS public.distributions_fleet_active_uniq;
CREATE UNIQUE INDEX distributions_fleet_active_uniq
  ON public.distributions (fleet_id)
  WHERE fleet_id IS NOT NULL
    AND status IN ('dijadwalkan', 'proses');

DROP INDEX IF EXISTS public.distributions_driver_active_uniq;
CREATE UNIQUE INDEX distributions_driver_active_uniq
  ON public.distributions (driver_id)
  WHERE driver_id IS NOT NULL
    AND status IN ('dijadwalkan', 'proses');

COMMIT;
