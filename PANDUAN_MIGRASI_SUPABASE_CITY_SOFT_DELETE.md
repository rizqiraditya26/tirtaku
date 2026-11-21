# PANDUAN MANUAL SUPABASE SQL EDITOR: SOFT DELETE & RESTORASI MANAJEMEN KOTA TIRTAKu

Dokumen ini memandu Anda menjalankan migrasi database untuk mengimplementasikan fitur **Soft Delete dan Pemulihan (Restoration) Wilayah Kota** pada platform TIRTAKu melalui **Supabase Dashboard SQL Editor**.

> [!CAUTION]
> **PERINGATAN PENTING KEAMANAN DATABASE:**  
> - Jangan pernah menjalankan migrasi database melalui terminal, CLI, atau skrip otomatis tanpa pengawasan.  
> - Eksekusi seluruh langkah di bawah ini secara manual melalui peramban (*browser*) pada SQL Editor Supabase resmi proyek Anda.  
> - Semua kueri pemeriksaan awal (Bagian 3) dan verifikasi akhir (Bagian 6) bersifat **Read-Only (SELECT)** dan 100% aman bagi data operasional.  
> - Jangan jalankan skrip migrasi (Bagian 5) jika ada salah satu kondisi pada **Kondisi yang Harus Menghentikan Migrasi** yang terpenuhi.

---

## 1. Buka Proyek Supabase yang Benar

1. Buka peramban (*browser*) dan masuk ke [Supabase Dashboard](https://supabase.com/dashboard).
2. Pilih proyek resmi **TIRTAKu**.  
   *Pastikan URL referensi proyek sama persis dengan nilai `NEXT_PUBLIC_SUPABASE_URL` pada berkas `.env.local` lokal Anda.*

---

## 2. Buka SQL Editor

1. Pada bilah navigasi kiri Supabase Dashboard, klik ikon **SQL Editor** (ikon terminal/database).
2. Klik tombol **+ New query** untuk membuka tab kueri baru.
3. Beri nama tab kueri: `20261121_city_soft_delete`.

---

## 3. Pemeriksaan Awal Schema (Read-Only)

Sebelum mengeksekusi migrasi, jalankan kueri read-only berikut secara utuh di tab SQL Editor untuk memeriksa struktur awal tabel `public.cities`, trigger yang sedang terpasang, definisi helper function otorisasi, RLS policy `cities_select`, dan integritas data status:

```sql
-- 1. Periksa kolom yang sudah ada pada public.cities
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'cities'
ORDER BY ordinal_position;

-- 2. Periksa constraint yang sudah ada pada public.cities
SELECT conname, pg_get_constraintdef(c.oid) AS constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON n.oid = c.connamespace
WHERE n.nspname = 'public' AND conrelid = 'public.cities'::regclass
ORDER BY conname;

-- 3. Periksa seluruh trigger yang sedang terpasang pada public.cities
SELECT 
  t.tgname AS trigger_name,
  CASE t.tgtype & 2 WHEN 2 THEN 'BEFORE' ELSE 'AFTER' END AS timing,
  CASE t.tgtype & 28 
    WHEN 4 THEN 'INSERT'
    WHEN 8 THEN 'DELETE'
    WHEN 16 THEN 'UPDATE'
    WHEN 20 THEN 'INSERT OR UPDATE'
    WHEN 24 THEN 'UPDATE OR DELETE'
    WHEN 28 THEN 'INSERT OR UPDATE OR DELETE'
  END AS event,
  p.proname AS function_name,
  t.tgenabled AS is_enabled
FROM pg_trigger t
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE t.tgrelid = 'public.cities'::regclass AND NOT tgisinternal
ORDER BY t.tgname;

-- 4. Periksa definisi fungsi is_active_user() saat ini
SELECT pg_get_functiondef('public.is_active_user()'::regprocedure);

-- 5. Periksa definisi policy cities_select saat ini
SELECT policyname, permissive, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'public' 
  AND tablename = 'cities' 
  AND policyname = 'cities_select';

-- 6. Periksa ketersediaan fungsi otorisasi pendukung (wajib ada dari migrasi inti)
SELECT proname, prosecdef, pg_get_functiondef(oid)
FROM pg_proc 
WHERE proname IN ('is_active_superadmin', 'get_auth_user_city_id', 'touch_updated_at')
  AND pronamespace = 'public'::regnamespace;

-- 7. Periksa apakah sudah ada data anomali status (aman dijalankan meski kolom deleted_at belum ada)
SELECT 
  c.id, 
  c.name, 
  c.is_active, 
  to_jsonb(c)->>'deleted_at' AS deleted_at
FROM public.cities c
WHERE c.is_active = true 
  AND to_jsonb(c)->>'deleted_at' IS NOT NULL;

-- 8. Periksa apakah ada distribusi aktif dengan referensi kota yang tidak konsisten
SELECT d.id, d.city_id, c.name, d.status 
FROM public.distributions d 
LEFT JOIN public.cities c ON c.id = d.city_id 
WHERE d.status IN ('dijadwalkan', 'proses') AND (c.id IS NULL OR c.is_active IS NULL);
```

---

## 4. Hasil yang Diharapkan dan Kondisi yang Harus Menghentikan Migrasi

### A. Hasil yang Harus Diperiksa Secara Manual Sebelum Migrasi:

1. **Struktur Kolom `public.cities` (Kueri 1):**  
   - Kolom wajib: `id` (UUID, NOT NULL), `name` (TEXT, NOT NULL), `province` (TEXT, NOT NULL), `is_active` (BOOLEAN, NOT NULL), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
   - Koordinat `latitude` dan `longitude` bertipe NUMERIC / DOUBLE PRECISION (nullable).
   - Kolom `deleted_at` belum ada, atau jika sudah ada bernilai `NULL` untuk seluruh kota aktif.

2. **Daftar Trigger Eksisting (Kueri 3):**  
   - **PENTING:** Jangan mengasumsikan jumlah trigger selalu berjumlah tepat empat. Kueri ini akan menampilkan setiap trigger yang aktif.
   - Trigger wajib bawaan migrasi inti yang harus ada:
     - `trg_cities_prevent_deactivation` (`BEFORE UPDATE`, fungsi `prevent_city_deactivation_with_active_distributions`, status `O` / enabled)
     - `trg_cities_prevent_delete` (`BEFORE DELETE`, fungsi `prevent_city_delete`, status `O` / enabled)
     - `trg_cities_touch_updated_at` (`BEFORE INSERT OR UPDATE`, fungsi `touch_updated_at`, status `O` / enabled)
   - Jika terdapat trigger tambahan (misalnya trigger audit, logging, atau ekstensi pihak ketiga), catat namanya dan pastikan trigger tersebut tidak mengintervensi kolom `is_active` atau `deleted_at`.

3. **Definisi Asli `is_active_user()` (Kueri 4):**  
   - Output harus memuat logika baseline migrasi inti:
     ```sql
     (p.role = 'superadmin' AND p.city_id IS NULL)
     OR (p.role IN ('admin', 'officer', 'driver') AND p.city_id IS NOT NULL AND c.is_active = true)
     ```
   - Pastikan fungsi ini berstatus `SECURITY DEFINER` dengan `search_path = ''`.

4. **Definisi Asli Policy `cities_select` (Kueri 5):**  
   - Output harus memuat baseline:
     ```sql
     public.is_active_superadmin() OR (public.is_active_user() AND (id = public.get_auth_user_city_id() OR is_active = true))
     ```

5. **Integritas Data Status (Kueri 7 & 8):**  
   - Kueri 7 menggunakan `to_jsonb(c)->>'deleted_at'` sehingga aman dijalankan baik sebelum maupun sesudah kolom `deleted_at` tersedia. Jika kolom `deleted_at` belum ada di tabel `public.cities`, kueri ini tetap berjalan sukses dan menghasilkan 0 baris (karena `to_jsonb(c)->>'deleted_at'` bernilai NULL). Jika kolom `deleted_at` sudah ada, kueri memastikan tidak ada baris kota aktif yang memiliki timestamp `deleted_at`. Kueri ini **wajib menghasilkan 0 baris**.
   - Kueri 8 **wajib menghasilkan 0 baris**. Seluruh distribusi aktif harus terhubung ke kota yang valid.

---

### B. Kondisi yang HARUS Menghentikan Proses Migrasi (Stop Conditions):

> [!WARNING]
> **HENTIKAN PROSES MIGRASI DAN JANGAN JALANKAN SKRIP JIKA:**
> 1. Tabel `public.cities` tidak ditemukan di database atau kolom kunci (`id`, `name`, `province`, `is_active`) tidak ada.
> 2. Kueri 7 menghasilkan baris data anomali (`is_active = true` bersamaan dengan `deleted_at IS NOT NULL`). Status anomali ini harus diperbaiki terlebih dahulu secara terpisah.
> 3. Fungsi inti `public.is_active_superadmin()`, `public.get_auth_user_city_id()`, atau `public.touch_updated_at()` tidak ditemukan di database.
> 4. Kueri 8 menghasilkan data distribusi aktif yang tidak memiliki kota valid.
> 5. Ada transaksi lain yang sedang mengunci tabel `cities` (*exclusive lock / deadlock*).

---

## 5. Salin dan Jalankan Skrip Migrasi

Jika pemeriksaan awal memenuhi seluruh syarat di atas, salin skrip SQL di bawah ini secara utuh (skrip ini identik 100% dengan berkas `supabase/migrations/20261121_superadmin_city_soft_delete.sql`):

```sql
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
```

### Langkah Eksekusi:
1. Tempelkan (*paste*) skrip di atas ke dalam tab SQL Editor Supabase.
2. Periksa bahwa skrip diawali dengan `BEGIN;` dan diakhiri dengan `COMMIT;`.
3. Klik tombol **Run** (atau tekan `Ctrl+Enter` / `Cmd+Enter`).
4. Pastikan pesan eksekusi yang muncul adalah: **Success. No rows returned**.

---

## 6. Verifikasi Pasca-Migrasi (Read-Only)

Setelah tombol **Run** berhasil tanpa kesalahan, buka tab baru di SQL Editor dan jalankan kueri read-only berikut untuk memvalidasi seluruh objek database:

```sql
-- 1. Verifikasi penambahan kolom deleted_at
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'cities' 
  AND column_name = 'deleted_at';

-- 2. Verifikasi check constraint chk_cities_deleted_status
SELECT conname, pg_get_constraintdef(oid) AS constraint_def
FROM pg_constraint
WHERE conname = 'chk_cities_deleted_status';

-- 3. Verifikasi daftar trigger aktif pada public.cities
SELECT 
  t.tgname AS trigger_name,
  CASE t.tgtype & 2 WHEN 2 THEN 'BEFORE' ELSE 'AFTER' END AS timing,
  CASE t.tgtype & 28 
    WHEN 4 THEN 'INSERT'
    WHEN 8 THEN 'DELETE'
    WHEN 16 THEN 'UPDATE'
    WHEN 20 THEN 'INSERT OR UPDATE'
    WHEN 24 THEN 'UPDATE OR DELETE'
    WHEN 28 THEN 'INSERT OR UPDATE OR DELETE'
  END AS event,
  p.proname AS function_name,
  t.tgenabled AS is_enabled
FROM pg_trigger t
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE t.tgrelid = 'public.cities'::regclass AND NOT tgisinternal
ORDER BY t.tgname;

-- 4. Verifikasi definisi fungsi is_active_user() memuat c.deleted_at IS NULL
SELECT pg_get_functiondef('public.is_active_user()'::regprocedure);

-- 5. Verifikasi definisi RLS policy cities_select memuat deleted_at IS NULL
SELECT policyname, permissive, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'public' 
  AND tablename = 'cities' 
  AND policyname = 'cities_select';
```

### Hasil yang Diharapkan Pasca-Migrasi:
- **Kueri 1:** Menghasilkan 1 baris (`deleted_at`, `timestamp with time zone`, `YES`).
- **Kueri 2:** Menghasilkan `CHECK ((deleted_at IS NULL) OR (is_active = false))`.
- **Kueri 3 (Trigger):**
  - Trigger operasional berikut **wajib terdaftar dan berstatus aktif (`tgenabled = 'O'`)**:
    1. `trg_cities_prevent_deactivation` (`BEFORE UPDATE`, fungsi `prevent_city_deactivation_with_active_distributions`)
    2. `trg_cities_prevent_delete` (`BEFORE DELETE`, fungsi `prevent_city_delete`)
    3. `trg_cities_protect_deleted_operations` (`BEFORE UPDATE`, fungsi `protect_deleted_city_operations`)
    4. `trg_cities_touch_updated_at` (`BEFORE INSERT OR UPDATE`, fungsi `touch_updated_at`)
  - Trigger lama `trg_protect_deleted_city_operations` **tidak boleh muncul** (sudah dihapus oleh skrip).
  - Jika ada trigger tambahan di luar 4 trigger di atas, pastikan trigger tersebut adalah trigger bawaan Supabase/ekstensi dan bukan trigger duplikat.
- **Kueri 4:** Fungsi `is_active_user()` memuat kondisi `c.deleted_at IS NULL` untuk role admin/officer/driver dan tetap mempertahankan superadmin tanpa `city_id`.
- **Kueri 5:** Policy `cities_select` membatasi visibilitas pengguna operasional hanya pada kota dengan `deleted_at IS NULL`, sementara superadmin tetap dapat membaca seluruh baris kota.

---

## 7. Panduan Penyelesaian Masalah (Troubleshooting)

Skrip dibungkus di dalam blok transaksi `BEGIN; ... COMMIT;`. Jika terjadi kegagalan di baris mana pun, database secara otomatis membatalkan seluruh perubahan (*rollback*) ke kondisi semula.

1. **Error `current transaction is aborted, commands ignored until end of transaction block`:**  
   Jalankan perintah `ROLLBACK;` di SQL Editor untuk mereset status koneksi sesi, lalu periksa pesan kesalahan baris pertama.
2. **Error `check constraint "chk_cities_deleted_status" of relation "cities" is violated by some row`:**  
   Artinya terdapat data kota yang memiliki `is_active = true` bersamaan dengan `deleted_at IS NOT NULL`. Jalankan Kueri 7 pada Pemeriksaan Awal untuk menemukan baris tersebut dan perbaiki statusnya sebelum menjalankan migrasi.
3. **Error `relation "public.cities" does not exist`:**  
   Pastikan Anda terhubung ke proyek Supabase TIRTAKu yang benar, bukan proyek baru yang kosong.
4. **Error `table lock contention / deadlock`:**  
   Pastikan tidak ada sesi query atau developer lain yang sedang menjalankan UPDATE/INSERT massal tanpa commit pada tabel `cities`. Coba jalankan ulang setelah beberapa detik.
