-- ==============================================================================
-- Migrasi: Penambahan Kolom Unit / Instansi pada Tabel Profiles
-- Tanggal: 2026-11-22
-- Deskripsi:
-- Menambahkan kolom `organization_unit` pada tabel `public.profiles`.
-- Digunakan untuk menyimpan:
-- - Driver: Unit armada / kendaraan operasional yang digunakan (misal: "Truk Tangki 01", "Unit Reaksi Cepat")
-- - Admin & Officer: Nama instansi / dinas / badan (misal: "BPBD Kota Semarang", "Dinas ESDM")
-- ==============================================================================

BEGIN;

-- 1. Tambahkan kolom organization_unit ke tabel profiles jika belum ada
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS organization_unit TEXT NULL;

-- 2. Tambahkan komentar deskripsi dokumentasi pada kolom
COMMENT ON COLUMN public.profiles.organization_unit IS 
  'Unit operasional armada (untuk driver) atau nama dinas/instansi kerja (untuk admin/officer/superadmin)';

COMMIT;
