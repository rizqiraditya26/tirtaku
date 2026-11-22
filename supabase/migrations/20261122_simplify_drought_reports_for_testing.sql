-- Migration: Penyesuaian Modul Laporan Kekeringan untuk Pengujian
-- Tanggal: 2026-11-22

BEGIN;

-- 1. Hapus constraint status lama terlebih dahulu agar UPDATE data baru tidak melanggar constraint lama
ALTER TABLE public.drought_reports
  DROP CONSTRAINT IF EXISTS drought_reports_status_check;

-- 2. Tambah kolom kondisi debit air jika belum ada
ALTER TABLE public.drought_reports
  ADD COLUMN IF NOT EXISTS water_discharge_condition TEXT DEFAULT 'sedang';

-- 3. Migrasi data lama agar kompatibel
UPDATE public.drought_reports
  SET water_discharge_condition = 'sedang'
  WHERE water_discharge_condition IS NULL;

UPDATE public.drought_reports
  SET status = 'menunggu_verifikasi'
  WHERE status = 'menunggu' OR status IS NULL;

UPDATE public.drought_reports
  SET status = 'terverifikasi'
  WHERE status IN ('diverifikasi', 'ditangani', 'selesai');

UPDATE public.drought_reports
  SET status = 'menunggu_verifikasi'
  WHERE status NOT IN ('menunggu_verifikasi', 'terverifikasi', 'ditolak');

-- 4. Pasang constraint untuk water_discharge_condition
ALTER TABLE public.drought_reports
  DROP CONSTRAINT IF EXISTS drought_reports_water_discharge_check;

ALTER TABLE public.drought_reports
  ADD CONSTRAINT drought_reports_water_discharge_check
  CHECK (water_discharge_condition IN ('kecil', 'sedang', 'besar'));

ALTER TABLE public.drought_reports
  ALTER COLUMN water_discharge_condition SET NOT NULL;

-- 5. Pasang kembali constraint status laporan yang baru
ALTER TABLE public.drought_reports
  ADD CONSTRAINT drought_reports_status_check
  CHECK (status IN ('menunggu_verifikasi', 'terverifikasi', 'ditolak'));

ALTER TABLE public.drought_reports
  ALTER COLUMN status SET DEFAULT 'menunggu_verifikasi';

-- 6. Fleksibilitas kolom severity untuk kompatibilitas data baru
ALTER TABLE public.drought_reports
  ALTER COLUMN severity DROP NOT NULL;

ALTER TABLE public.drought_reports
  ALTER COLUMN severity SET DEFAULT 'sedang';

COMMIT;
