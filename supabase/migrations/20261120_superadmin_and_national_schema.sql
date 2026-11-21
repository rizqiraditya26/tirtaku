-- ==============================================================================
-- MIGRASI DATABASE TIRTAKu: HAK AKSES SUPERADMIN & SKEMA PEMANTAUAN NASIONAL
-- REVISI AUDIT KEEMPAT: HAK AKSES PROFIL, VERIFIKASI SUMBER AIR, KOORDINAT NULLABLE,
-- VOLUME AKTUAL DISTRIBUSI & VALIDASI ANGKA
-- ==============================================================================
-- Tanggal: 2026-11-20 (revisi 2026-11-21)
-- Prasyarat: PostgreSQL 14 atau lebih baru (memakai literal numeric 'Infinity').
-- Catatan Kepatuhan:
-- 1. TIDAK ADA simulasi data / data fiktif yang dimasukkan.
-- 2. TIDAK ADA penghapusan data atau pembersihan orphan otomatis tanpa laporan.
-- 3. TIDAK ADA blok EXCEPTION WHEN OTHERS THEN NULL yang menelan error constraint.
-- 4. Validasi enum menolak NULL; transisi status driver dan timestamp distribusi dilindungi.
-- 5. Armada hanya dapat kembali tersedia setelah distribusi berstatus selesai.
-- 6. RLS tetap membatasi akses berdasarkan role dan city_id.
-- 7. Penghapusan sumber air/laporan hanya mengosongkan FK distribusi (SET NULL); riwayat distribusi dipertahankan.
-- 8. Kota tidak dihapus melalui aplikasi; relasi operasional (termasuk profiles) memakai ON DELETE RESTRICT.
-- 9. Akun non-superadmin kehilangan akses otomatis saat kota asal dinonaktifkan.
-- 10. Migrasi dibungkus BEGIN/COMMIT agar kegagalan membatalkan seluruh perubahan.
-- 11. Validasi relasi distribusi hanya dijalankan untuk relasi yang BARU/BERUBAH, sehingga
--     pembaruan biasa dan aksi FK SET NULL tidak terblokir oleh status armada/driver saat ini.
-- 12. Fungsi SECURITY DEFINER tidak dapat dipanggil role anon; fungsi trigger tidak dapat
--     dipanggil langsung oleh client (REST/RPC).
-- 13. Data yang melanggar constraint baru menghentikan migrasi dengan pesan yang jelas
--     (tidak ada perubahan data otomatis).
-- 14. Admin hanya melihat dan mengelola akun officer dan driver di kotanya sendiri (ditambah
--     profilnya sendiri). Officer dapat melihat (bukan mengubah) driver di kotanya.
-- 15. profiles.created_by merujuk ke profiles(id) dengan ON DELETE RESTRICT (jejak audit utuh).
-- 16. Jenis sumber air harus dipilih eksplisit; sumber baru berstatus 'menunggu_verifikasi';
--     klien terautentikasi tidak dapat
--     membuatnya langsung sebagai aman/waspada/kritis.
-- 17. Koordinat tidak lagi berdefault 0,0: boleh NULL (keduanya), tetapi jika terisi harus
--     dalam rentang valid dan lengkap (latitude + longitude).
-- 18. Kapasitas armada, kapasitas sumber air (jika diisi), dan volume distribusi harus > 0
--     dan berhingga; kapasitas armada dan volume rencana wajib diisi eksplisit (tanpa angka asumsi).
-- 19. distributions.actual_volume_liter wajib dicatat (> 0) sebelum distribusi selesai;
--     distributed_at ditetapkan oleh database dan tidak dapat ditulis ulang client.
-- 20. Metadata created_at/id dilindungi; kota dan akun superadmin tidak dapat dihapus fisik.
-- 21. Riwayat distribusi tidak dapat dihapus fisik; status selesai/dibatalkan bersifat terminal.
-- 22. Kota tidak dapat dinonaktifkan selama masih ada distribusi aktif.
-- 23. Cakupan migration ini enam tabel inti. Tabel regions/readings/history/citizen_reports/
--     distribution_requests/drivers/logs/notifications/audit/WhatsApp dimigrasikan terpisah.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. PENYESUAIAN STRUKTUR TABEL PROFILES & CITIES
-- ------------------------------------------------------------------------------

-- A. Relaksasi city_id pada profiles agar Superadmin Nasional dapat bernilai NULL
ALTER TABLE public.profiles
  ALTER COLUMN city_id DROP NOT NULL;

-- B. Audit & Pembaruan Check Constraint Role pada profiles (Menghapus variasi lama secara dinamis)
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN (
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = c.conkey[1]
    WHERE n.nspname = 'public'
      AND t.relname = 'profiles'
      AND c.contype = 'c'
      AND cardinality(c.conkey) = 1
      AND a.attname = 'role'
  ) LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;
END $$;

-- Verifikasi data role yang ada sebelum memasang constraint
DO $$
DECLARE
  v_invalid_roles INT;
BEGIN
  SELECT count(*) INTO v_invalid_roles
  FROM public.profiles
  WHERE role IS NULL OR role NOT IN ('superadmin', 'admin', 'officer', 'driver');

  IF v_invalid_roles > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada profiles dengan role di luar daftar resmi (superadmin, admin, officer, driver).', v_invalid_roles;
  END IF;

  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IS NOT NULL AND role IN ('superadmin', 'admin', 'officer', 'driver'));
END $$;

-- C. Kolom Idempoten pada profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- D. Kolom Idempoten pada cities
ALTER TABLE public.cities
  ADD COLUMN IF NOT EXISTS province TEXT,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Koordinat kota juga boleh NULL sampai koordinat resmi tersedia.
ALTER TABLE public.cities
  ALTER COLUMN latitude DROP DEFAULT,
  ALTER COLUMN latitude DROP NOT NULL,
  ALTER COLUMN longitude DROP DEFAULT,
  ALTER COLUMN longitude DROP NOT NULL;

-- Pastikan status aktif tidak NULL agar hasil pemeriksaan akses tidak ambigu.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE is_active IS NULL) THEN
    RAISE EXCEPTION 'Migrasi dihentikan: terdapat profiles.is_active bernilai NULL. Periksa dan tetapkan status akun terlebih dahulu.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.cities WHERE is_active IS NULL) THEN
    RAISE EXCEPTION 'Migrasi dihentikan: terdapat cities.is_active bernilai NULL. Periksa dan tetapkan status kota terlebih dahulu.';
  END IF;
END $$;

ALTER TABLE public.profiles ALTER COLUMN is_active SET NOT NULL;
ALTER TABLE public.cities ALTER COLUMN is_active SET NOT NULL;

-- Akun nasional wajib tanpa city_id; seluruh akun operasional wajib memiliki city_id.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE (role = 'superadmin' AND city_id IS NOT NULL)
       OR (role <> 'superadmin' AND city_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan profil dengan kombinasi role dan city_id yang tidak sesuai.';
  END IF;

  ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_city_scope_check;
  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_city_scope_check
    CHECK (
      (role = 'superadmin' AND city_id IS NULL)
      OR (role IN ('admin', 'officer', 'driver') AND city_id IS NOT NULL)
    );
END $$;

-- E. Jejak pembuat akun: profiles.created_by merujuk ke profiles(id) dengan ON DELETE RESTRICT,
-- sehingga akun pembuat tidak dapat dihapus selama masih tercatat sebagai pembuat akun lain.
-- Semua FK satu-kolom lama pada created_by (apa pun targetnya) diganti dengan yang ini.
DO $$
DECLARE
  v_orphan_count BIGINT;
  v_fk RECORD;
BEGIN
  SELECT count(*) INTO v_orphan_count FROM public.profiles p
  WHERE p.created_by IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.profiles c WHERE c.id = p.created_by);
  IF v_orphan_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % profiles.created_by yang tidak merujuk ke profil mana pun.', v_orphan_count;
  END IF;

  FOR v_fk IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid
     AND a.attnum = c.conkey[1]
     AND NOT a.attisdropped
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.profiles'::regclass
      AND cardinality(c.conkey) = 1
      AND a.attname = 'created_by'
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_fk.conname);
  END LOOP;

  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE RESTRICT;
END $$;

-- ------------------------------------------------------------------------------
-- 2. JAMINAN DATABASE: HANYA BOLEH ADA 1 AKUN SUPERADMIN
-- ------------------------------------------------------------------------------

-- Pemeriksaan awal agar kegagalan membuat index tidak berupa pesan duplikat yang kabur.
DO $$
DECLARE
  v_super_count BIGINT;
BEGIN
  SELECT count(*) INTO v_super_count FROM public.profiles WHERE role = 'superadmin';
  IF v_super_count > 1 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % akun superadmin; sistem hanya mengizinkan satu.', v_super_count;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS one_superadmin_idx
  ON public.profiles(role)
  WHERE role = 'superadmin';

-- ------------------------------------------------------------------------------
-- 3. TABEL OPERASIONAL NASIONAL (STRUKTUR IDEMPOTEN & CONSTRAINT KETAT)
-- ------------------------------------------------------------------------------

-- A. Tabel Sumber Air (Water Sources)
CREATE TABLE IF NOT EXISTS public.water_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'menunggu_verifikasi',
    capacity_liter NUMERIC,
    current_volume_liter NUMERIC,
    latitude NUMERIC,
    longitude NUMERIC,
    address TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Catatan desain:
--   * status baru = 'menunggu_verifikasi' (bukan otomatis 'aman').
--   * capacity_liter NULL = belum diketahui / tidak berlaku (mis. sungai, mata air);
--     jika diisi harus > 0.
--   * latitude/longitude NULL = lokasi sebenarnya belum tersedia (tidak ada default 0,0).
ALTER TABLE public.water_sources
  ADD COLUMN IF NOT EXISTS type TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'menunggu_verifikasi',
  ADD COLUMN IF NOT EXISTS capacity_liter NUMERIC,
  ADD COLUMN IF NOT EXISTS current_volume_liter NUMERIC,
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Tabel yang sudah ada mungkin masih membawa default / NOT NULL lama (0, 0 dan 'aman').
-- Hanya DEFAULT dan NOT NULL kolom yang diubah; nilai pada baris yang sudah ada TIDAK disentuh.
ALTER TABLE public.water_sources
  ALTER COLUMN type DROP DEFAULT,
  ALTER COLUMN status SET DEFAULT 'menunggu_verifikasi',
  ALTER COLUMN capacity_liter DROP DEFAULT,
  ALTER COLUMN capacity_liter DROP NOT NULL,
  ALTER COLUMN current_volume_liter DROP DEFAULT,
  ALTER COLUMN current_volume_liter DROP NOT NULL,
  ALTER COLUMN latitude DROP DEFAULT,
  ALTER COLUMN latitude DROP NOT NULL,
  ALTER COLUMN longitude DROP DEFAULT,
  ALTER COLUMN longitude DROP NOT NULL;

-- Validasi & Pemasangan Constraint water_sources (Tanpa EXCEPTION swallow)
DO $$
DECLARE
  v_invalid_count INT;
BEGIN
  SELECT count(*) INTO v_invalid_count
  FROM public.water_sources
  WHERE type IS NULL OR type NOT IN ('waduk', 'mata_air', 'sumur_bor', 'sungai');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada water_sources dengan nilai type tidak valid.', v_invalid_count;
  END IF;

  SELECT count(*) INTO v_invalid_count
  FROM public.water_sources
  WHERE status IS NULL OR status NOT IN ('menunggu_verifikasi', 'aman', 'waspada', 'kritis');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada water_sources dengan nilai status tidak valid.', v_invalid_count;
  END IF;

  ALTER TABLE public.water_sources ALTER COLUMN type SET NOT NULL;
  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_type_check;
  ALTER TABLE public.water_sources ADD CONSTRAINT water_sources_type_check CHECK (type IS NOT NULL AND type IN ('waduk', 'mata_air', 'sumur_bor', 'sungai'));

  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_status_check;
  ALTER TABLE public.water_sources ADD CONSTRAINT water_sources_status_check CHECK (status IS NOT NULL AND status IN ('menunggu_verifikasi', 'aman', 'waspada', 'kritis'));
END $$;

-- B. Tabel Laporan Kekeringan (Drought Reports)
CREATE TABLE IF NOT EXISTS public.drought_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
    reporter_name TEXT,
    reporter_phone TEXT,
    severity TEXT NOT NULL DEFAULT 'sedang',
    status TEXT NOT NULL DEFAULT 'menunggu',
    description TEXT,
    latitude NUMERIC,
    longitude NUMERIC,
    address TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.drought_reports
  ADD COLUMN IF NOT EXISTS reporter_name TEXT,
  ADD COLUMN IF NOT EXISTS reporter_phone TEXT,
  ADD COLUMN IF NOT EXISTS severity TEXT DEFAULT 'sedang',
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'menunggu',
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Koordinat boleh kosong sampai lokasi sebenarnya tersedia (tanpa default 0,0).
-- Hanya DEFAULT dan NOT NULL kolom yang diubah; nilai pada baris yang sudah ada TIDAK disentuh.
ALTER TABLE public.drought_reports
  ALTER COLUMN latitude DROP DEFAULT,
  ALTER COLUMN latitude DROP NOT NULL,
  ALTER COLUMN longitude DROP DEFAULT,
  ALTER COLUMN longitude DROP NOT NULL;

-- Validasi & Pemasangan Constraint drought_reports (Tanpa EXCEPTION swallow)
DO $$
DECLARE
  v_invalid_count INT;
BEGIN
  SELECT count(*) INTO v_invalid_count
  FROM public.drought_reports
  WHERE severity IS NULL OR severity NOT IN ('rendah', 'sedang', 'tinggi', 'darurat');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada drought_reports dengan nilai severity tidak valid.', v_invalid_count;
  END IF;

  SELECT count(*) INTO v_invalid_count
  FROM public.drought_reports
  WHERE status IS NULL OR status NOT IN ('menunggu', 'diverifikasi', 'ditangani', 'selesai');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada drought_reports dengan nilai status tidak valid.', v_invalid_count;
  END IF;

  ALTER TABLE public.drought_reports DROP CONSTRAINT IF EXISTS drought_reports_severity_check;
  ALTER TABLE public.drought_reports ADD CONSTRAINT drought_reports_severity_check CHECK (severity IS NOT NULL AND severity IN ('rendah', 'sedang', 'tinggi', 'darurat'));

  ALTER TABLE public.drought_reports DROP CONSTRAINT IF EXISTS drought_reports_status_check;
  ALTER TABLE public.drought_reports ADD CONSTRAINT drought_reports_status_check CHECK (status IS NOT NULL AND status IN ('menunggu', 'diverifikasi', 'ditangani', 'selesai'));
END $$;

-- C. Tabel Armada Tangki Air (Fleets)
CREATE TABLE IF NOT EXISTS public.fleets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
    plate_number TEXT NOT NULL,
    vehicle_type TEXT DEFAULT 'truk_tangki',
    capacity_liter NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'tersedia',
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.fleets
  ADD COLUMN IF NOT EXISTS vehicle_type TEXT DEFAULT 'truk_tangki',
  ADD COLUMN IF NOT EXISTS capacity_liter NUMERIC,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'tersedia',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Kapasitas tidak boleh otomatis diasumsikan 5.000 liter pada armada lama/baru.
ALTER TABLE public.fleets ALTER COLUMN capacity_liter DROP DEFAULT;

-- Validasi & Pemasangan Constraint fleets (Tanpa EXCEPTION swallow)
DO $$
DECLARE
  v_invalid_count INT;
BEGIN
  SELECT count(*) INTO v_invalid_count
  FROM public.fleets
  WHERE status IS NULL OR status NOT IN ('tersedia', 'bertugas', 'pemeliharaan');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada fleets dengan nilai status tidak valid.', v_invalid_count;
  END IF;

  ALTER TABLE public.fleets DROP CONSTRAINT IF EXISTS fleets_status_check;
  ALTER TABLE public.fleets ADD CONSTRAINT fleets_status_check CHECK (status IS NOT NULL AND status IN ('tersedia', 'bertugas', 'pemeliharaan'));
END $$;

-- D. Tabel Distribusi Air Bersih (Distributions)
CREATE TABLE IF NOT EXISTS public.distributions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
    target_name TEXT NOT NULL,
    target_address TEXT,
    volume_liter NUMERIC NOT NULL,
    status TEXT NOT NULL DEFAULT 'dijadwalkan',
    latitude NUMERIC,
    longitude NUMERIC,
    scheduled_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- volume_liter  = volume RENCANA; actual_volume_liter = volume AKTUAL yang dicatat sopir.
ALTER TABLE public.distributions
  ADD COLUMN IF NOT EXISTS target_address TEXT,
  ADD COLUMN IF NOT EXISTS volume_liter NUMERIC,
  ADD COLUMN IF NOT EXISTS actual_volume_liter NUMERIC,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'dijadwalkan',
  ADD COLUMN IF NOT EXISTS latitude NUMERIC,
  ADD COLUMN IF NOT EXISTS longitude NUMERIC,
  ADD COLUMN IF NOT EXISTS scheduled_date DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS driver_id UUID,
  ADD COLUMN IF NOT EXISTS fleet_id UUID,
  ADD COLUMN IF NOT EXISTS water_source_id UUID,
  ADD COLUMN IF NOT EXISTS report_id UUID,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS distributed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by UUID,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Koordinat boleh kosong sampai lokasi sebenarnya tersedia (tanpa default 0,0).
-- Hanya DEFAULT dan NOT NULL kolom yang diubah; nilai pada baris yang sudah ada TIDAK disentuh.
ALTER TABLE public.distributions
  ALTER COLUMN volume_liter DROP DEFAULT,
  ALTER COLUMN latitude DROP DEFAULT,
  ALTER COLUMN latitude DROP NOT NULL,
  ALTER COLUMN longitude DROP DEFAULT,
  ALTER COLUMN longitude DROP NOT NULL;

-- Validasi & Pemasangan Constraint distributions (Tanpa EXCEPTION swallow)
DO $$
DECLARE
  v_invalid_count INT;
BEGIN
  SELECT count(*) INTO v_invalid_count
  FROM public.distributions
  WHERE status IS NULL OR status NOT IN ('dijadwalkan', 'proses', 'selesai', 'dibatalkan');

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: Ditemukan % baris pada distributions dengan nilai status tidak valid.', v_invalid_count;
  END IF;

  ALTER TABLE public.distributions DROP CONSTRAINT IF EXISTS distributions_status_check;
  ALTER TABLE public.distributions ADD CONSTRAINT distributions_status_check CHECK (status IS NOT NULL AND status IN ('dijadwalkan', 'proses', 'selesai', 'dibatalkan'));
END $$;

-- E. Audit Data Orphan & Pemasangan Foreign Key dengan target dan aksi DELETE yang tepat.
DO $$
DECLARE
  v_orphan_count BIGINT;
  v_fk RECORD;
BEGIN
  SELECT count(*) INTO v_orphan_count FROM public.distributions d
  WHERE d.driver_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = d.driver_id);
  IF v_orphan_count > 0 THEN RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % driver_id orphan.', v_orphan_count; END IF;

  SELECT count(*) INTO v_orphan_count FROM public.distributions d
  WHERE d.fleet_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.fleets f WHERE f.id = d.fleet_id);
  IF v_orphan_count > 0 THEN RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % fleet_id orphan.', v_orphan_count; END IF;

  SELECT count(*) INTO v_orphan_count FROM public.distributions d
  WHERE d.created_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = d.created_by);
  IF v_orphan_count > 0 THEN RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % created_by orphan.', v_orphan_count; END IF;

  SELECT count(*) INTO v_orphan_count FROM public.distributions d
  WHERE d.water_source_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.water_sources ws WHERE ws.id = d.water_source_id);
  IF v_orphan_count > 0 THEN RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % water_source_id orphan.', v_orphan_count; END IF;

  SELECT count(*) INTO v_orphan_count FROM public.distributions d
  WHERE d.report_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.drought_reports dr WHERE dr.id = d.report_id);
  IF v_orphan_count > 0 THEN RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % report_id orphan.', v_orphan_count; END IF;

  -- Hapus SELURUH FK satu-kolom pada kolom relasi yang dikelola migrasi ini, apa pun tabel
  -- targetnya, lalu pasang ulang dengan target dan aksi DELETE yang benar. Dengan begitu FK
  -- lama yang menunjuk ke tabel lain (mis. auth.users) atau memakai nama berbeda tidak
  -- tertinggal dan tidak bentrok dengan nama constraint baru.
  -- Histori tetap terhubung ke sumber air/laporan yang dapat dihapus (SET NULL);
  -- driver, armada, dan pembuat distribusi tidak boleh dihapus jika masih direferensikan.
  FOR v_fk IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid
     AND a.attnum = c.conkey[1]
     AND NOT a.attisdropped
    WHERE c.contype = 'f'
      AND c.conrelid = 'public.distributions'::regclass
      AND cardinality(c.conkey) = 1
      AND a.attname IN ('driver_id', 'fleet_id', 'created_by', 'water_source_id', 'report_id')
  LOOP
    EXECUTE format('ALTER TABLE public.distributions DROP CONSTRAINT %I', v_fk.conname);
  END LOOP;

  ALTER TABLE public.distributions
    ADD CONSTRAINT distributions_driver_id_fkey FOREIGN KEY (driver_id) REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD CONSTRAINT distributions_fleet_id_fkey FOREIGN KEY (fleet_id) REFERENCES public.fleets(id) ON DELETE RESTRICT,
    ADD CONSTRAINT distributions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE RESTRICT,
    ADD CONSTRAINT distributions_water_source_id_fkey FOREIGN KEY (water_source_id) REFERENCES public.water_sources(id) ON DELETE SET NULL,
    ADD CONSTRAINT distributions_report_id_fkey FOREIGN KEY (report_id) REFERENCES public.drought_reports(id) ON DELETE SET NULL;
END $$;

-- F. Lindungi data operasional dari penghapusan kota (termasuk skema yang sudah ada).
-- FK city_id pada tabel operasional dan profiles dipastikan RESTRICT, bukan CASCADE,
-- agar penghapusan kota tidak ikut menghapus akun pengguna maupun riwayat operasional.
DO $$
DECLARE
  v_table TEXT;
  v_attnum SMALLINT;
  v_orphan_count BIGINT;
  v_constraint RECORD;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['profiles', 'water_sources', 'drought_reports', 'fleets', 'distributions'] LOOP
    SELECT attnum INTO v_attnum
    FROM pg_attribute
    WHERE attrelid = format('public.%I', v_table)::regclass
      AND attname = 'city_id' AND NOT attisdropped;

    IF v_attnum IS NULL THEN
      RAISE EXCEPTION 'Migrasi dihentikan: kolom city_id tidak ditemukan pada tabel %.', v_table;
    END IF;

    EXECUTE format(
      'SELECT count(*) FROM public.%I child WHERE child.city_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cities parent WHERE parent.id = child.city_id)',
      v_table
    ) INTO v_orphan_count;
    IF v_orphan_count > 0 THEN
      RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % city_id orphan pada tabel %.', v_orphan_count, v_table;
    END IF;

    FOR v_constraint IN
      SELECT conname FROM pg_constraint
      WHERE contype = 'f'
        AND conrelid = format('public.%I', v_table)::regclass
        AND confrelid = 'public.cities'::regclass
        AND cardinality(conkey) = 1 AND conkey[1] = v_attnum
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_table, v_constraint.conname);
    END LOOP;

    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (city_id) REFERENCES public.cities(id) ON DELETE RESTRICT',
      v_table, v_table || '_city_id_fkey'
    );
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 3.G. CONSTRAINT DOMAIN: KOORDINAT, KAPASITAS, DAN VOLUME
-- ------------------------------------------------------------------------------
-- Data yang sudah ada diperiksa lebih dulu; jika ada yang melanggar, migrasi berhenti
-- dengan jumlah baris yang bermasalah (data tidak diubah otomatis).
--
-- Catatan numerik: tipe NUMERIC menerima 'NaN' dan 'Infinity', dan NaN dianggap LEBIH BESAR
-- dari semua angka lain sehingga lolos pengujian "> 0". Karena itu setiap batas atas
-- ditulis "< 'Infinity'::numeric", yang menolak NaN dan +Infinity sekaligus.
DO $$
DECLARE
  v_table TEXT;
  v_bad BIGINT;
  -- Koordinat: keduanya NULL (lokasi belum tersedia), atau keduanya terisi dan dalam rentang.
  -- Ekspresi ini tidak pernah bernilai NULL, sehingga NOT (...) aman dipakai untuk audit data.
  v_coord_expr CONSTANT TEXT :=
    '(latitude IS NULL AND longitude IS NULL) OR '
    '(latitude IS NOT NULL AND longitude IS NOT NULL '
    'AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)';
BEGIN
  -- 1. Koordinat
  FOREACH v_table IN ARRAY ARRAY['cities', 'water_sources', 'drought_reports', 'distributions'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE NOT (%s)', v_table, v_coord_expr) INTO v_bad;
    IF v_bad > 0 THEN
      RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris pada % dengan koordinat tidak valid (di luar rentang, atau hanya salah satu dari latitude/longitude yang terisi).', v_bad, v_table
        USING HINT = 'Perbaiki datanya, atau kosongkan kedua kolom koordinat (NULL), lalu jalankan ulang migrasi.';
    END IF;

    -- Informasi saja: 0,0 adalah sisa default lama dan bukan lokasi di Indonesia.
    EXECUTE format('SELECT count(*) FROM public.%I WHERE latitude = 0 AND longitude = 0', v_table) INTO v_bad;
    IF v_bad > 0 THEN
      RAISE NOTICE '% baris pada % berkoordinat 0,0 (kemungkinan sisa default lama). Data tidak diubah otomatis; kosongkan manual jika bukan lokasi sebenarnya.', v_bad, v_table;
    END IF;

    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT IF EXISTS %I', v_table, v_table || '_coordinates_check');
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)', v_table, v_table || '_coordinates_check', v_coord_expr);
  END LOOP;

  -- 2. Kapasitas sumber air: NULL = belum diketahui/tidak berlaku; jika diisi harus > 0 dan berhingga.
  SELECT count(*) INTO v_bad FROM public.water_sources
  WHERE capacity_liter IS NOT NULL
    AND NOT (capacity_liter > 0 AND capacity_liter < 'Infinity'::numeric);
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris water_sources dengan capacity_liter nol/negatif/tidak berhingga.', v_bad
      USING HINT = 'Kapasitas 0 umumnya sisa default lama. Jika kapasitas belum diketahui, kosongkan: UPDATE public.water_sources SET capacity_liter = NULL WHERE capacity_liter <= 0;';
  END IF;

  SELECT count(*) INTO v_bad FROM public.water_sources
  WHERE current_volume_liter IS NOT NULL
    AND NOT (current_volume_liter >= 0 AND current_volume_liter < 'Infinity'::numeric);
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris water_sources dengan current_volume_liter negatif/tidak berhingga.', v_bad;
  END IF;

  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_volume_check;
  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_capacity_check;
  ALTER TABLE public.water_sources ADD CONSTRAINT water_sources_capacity_check
    CHECK (capacity_liter IS NULL OR (capacity_liter > 0 AND capacity_liter < 'Infinity'::numeric));
  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_current_volume_check;
  ALTER TABLE public.water_sources ADD CONSTRAINT water_sources_current_volume_check
    CHECK (current_volume_liter IS NULL OR (current_volume_liter >= 0 AND current_volume_liter < 'Infinity'::numeric));
  ALTER TABLE public.water_sources DROP CONSTRAINT IF EXISTS water_sources_capacity_current_check;
  ALTER TABLE public.water_sources ADD CONSTRAINT water_sources_capacity_current_check
    CHECK (capacity_liter IS NULL OR current_volume_liter IS NULL OR current_volume_liter <= capacity_liter);

  -- 3. Kapasitas armada: wajib terisi dan > 0.
  SELECT count(*) INTO v_bad FROM public.fleets
  WHERE capacity_liter IS NULL
     OR NOT (capacity_liter > 0 AND capacity_liter < 'Infinity'::numeric);
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris fleets dengan capacity_liter kosong/nol/negatif/tidak berhingga.', v_bad;
  END IF;
  ALTER TABLE public.fleets ALTER COLUMN capacity_liter SET NOT NULL;
  ALTER TABLE public.fleets DROP CONSTRAINT IF EXISTS fleets_capacity_check;
  ALTER TABLE public.fleets ADD CONSTRAINT fleets_capacity_check
    CHECK (capacity_liter > 0 AND capacity_liter < 'Infinity'::numeric);

  -- 4. Volume rencana distribusi: wajib terisi dan > 0.
  SELECT count(*) INTO v_bad FROM public.distributions
  WHERE volume_liter IS NULL
     OR NOT (volume_liter > 0 AND volume_liter < 'Infinity'::numeric);
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris distributions dengan volume_liter kosong/nol/negatif/tidak berhingga.', v_bad;
  END IF;
  ALTER TABLE public.distributions ALTER COLUMN volume_liter SET NOT NULL;
  ALTER TABLE public.distributions DROP CONSTRAINT IF EXISTS distributions_volume_check;
  ALTER TABLE public.distributions ADD CONSTRAINT distributions_volume_check
    CHECK (volume_liter > 0 AND volume_liter < 'Infinity'::numeric);

  -- 5. Volume aktual distribusi: boleh kosong selama belum selesai; jika terisi harus > 0.
  --    Kewajiban mengisinya sebelum status 'selesai' ditegakkan oleh trigger
  --    validate_distribution_completion (bagian 5.C3), bukan oleh CHECK, agar riwayat lama
  --    yang sudah 'selesai' tanpa volume aktual tidak membuat migrasi gagal.
  SELECT count(*) INTO v_bad FROM public.distributions
  WHERE actual_volume_liter IS NOT NULL
    AND NOT (actual_volume_liter > 0 AND actual_volume_liter < 'Infinity'::numeric);
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris distributions dengan actual_volume_liter nol/negatif/tidak berhingga.', v_bad;
  END IF;
  ALTER TABLE public.distributions DROP CONSTRAINT IF EXISTS distributions_actual_volume_check;
  ALTER TABLE public.distributions ADD CONSTRAINT distributions_actual_volume_check
    CHECK (actual_volume_liter IS NULL OR (actual_volume_liter > 0 AND actual_volume_liter < 'Infinity'::numeric));
END $$;

-- ------------------------------------------------------------------------------
-- 3.H. PARTIAL UNIQUE INDEX: MENCEGAH KONFLIK PENUGASAN ARMADA DAN DRIVER
-- ------------------------------------------------------------------------------
-- Kedua index dibuat setelah tabel distributions beserta kolom fleet_id, driver_id,
-- dan status dipastikan tersedia oleh langkah-langkah di atas.
--
-- Prinsip:
--   Satu armada dan satu driver hanya boleh memiliki satu distribusi berstatus
--   'dijadwalkan' atau 'proses' pada satu waktu. Pembatasan ini tidak dapat
--   diandalkan sepenuhnya dari layer aplikasi karena dua request INSERT dapat
--   tiba hampir bersamaan (race condition). Partial unique index menegakkan
--   invariant ini secara atomik di level database.
--
-- Dampak pada data yang sudah ada:
--   Jika tabel distributions sudah berisi baris dengan fleet_id atau driver_id
--   yang sama dan status 'dijadwalkan'/'proses' lebih dari satu kali, migrasi
--   dihentikan oleh pemeriksaan di bawah dengan pesan yang jelas (sebelum
--   mencoba membuat index).

DO $$
DECLARE
  v_dup BIGINT;
BEGIN
  SELECT count(*) INTO v_dup FROM (
    SELECT fleet_id FROM public.distributions
    WHERE fleet_id IS NOT NULL AND status IN ('dijadwalkan', 'proses')
    GROUP BY fleet_id HAVING count(*) > 1
  ) q;
  IF v_dup > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: % armada memiliki lebih dari satu distribusi aktif (dijadwalkan/proses). Selesaikan atau batalkan duplikatnya terlebih dahulu.', v_dup;
  END IF;

  SELECT count(*) INTO v_dup FROM (
    SELECT driver_id FROM public.distributions
    WHERE driver_id IS NOT NULL AND status IN ('dijadwalkan', 'proses')
    GROUP BY driver_id HAVING count(*) > 1
  ) q;
  IF v_dup > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: % driver memiliki lebih dari satu distribusi aktif (dijadwalkan/proses). Selesaikan atau batalkan duplikatnya terlebih dahulu.', v_dup;
  END IF;
END $$;

-- Satu armada maksimal satu distribusi aktif (dijadwalkan atau proses).
CREATE UNIQUE INDEX IF NOT EXISTS distributions_fleet_active_uniq
  ON public.distributions (fleet_id)
  WHERE fleet_id IS NOT NULL
    AND status IN ('dijadwalkan', 'proses');

-- Satu driver maksimal satu distribusi aktif (dijadwalkan atau proses).
CREATE UNIQUE INDEX IF NOT EXISTS distributions_driver_active_uniq
  ON public.distributions (driver_id)
  WHERE driver_id IS NOT NULL
    AND status IN ('dijadwalkan', 'proses');

-- ------------------------------------------------------------------------------
-- 3.I. INDEX PENDUKUNG RLS, FK, DAN TRIGGER
-- ------------------------------------------------------------------------------
-- Hampir semua policy RLS menyaring berdasarkan city_id, dan trigger/FK RESTRICT/SET NULL
-- memindai distributions berdasarkan kolom relasi. Tanpa index, ini menjadi seq scan.

CREATE INDEX IF NOT EXISTS profiles_city_id_idx ON public.profiles (city_id);
CREATE INDEX IF NOT EXISTS water_sources_city_id_idx ON public.water_sources (city_id);
CREATE INDEX IF NOT EXISTS drought_reports_city_id_idx ON public.drought_reports (city_id);
CREATE INDEX IF NOT EXISTS fleets_city_id_idx ON public.fleets (city_id);
CREATE INDEX IF NOT EXISTS distributions_city_id_idx ON public.distributions (city_id);
CREATE INDEX IF NOT EXISTS distributions_driver_id_idx ON public.distributions (driver_id) WHERE driver_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS distributions_fleet_id_idx ON public.distributions (fleet_id) WHERE fleet_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS distributions_water_source_id_idx ON public.distributions (water_source_id) WHERE water_source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS distributions_report_id_idx ON public.distributions (report_id) WHERE report_id IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 3.J. KELENGKAPAN METADATA AUDIT & ATRIBUSI PEMBUAT
-- ------------------------------------------------------------------------------
-- Jangan mengisi timestamp historis yang NULL secara otomatis: audit harus melaporkannya.
-- Default dipakai hanya untuk INSERT baru; kolom wajib NOT NULL setelah data lama lolos audit.
DO $$
DECLARE
  v_table TEXT;
  v_bad BIGINT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['profiles', 'cities', 'water_sources', 'drought_reports', 'fleets', 'distributions'] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE created_at IS NULL OR updated_at IS NULL', v_table)
      INTO v_bad;
    IF v_bad > 0 THEN
      RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % baris dengan created_at/updated_at NULL pada tabel %.', v_bad, v_table
        USING HINT = 'Periksa dan lengkapi metadata historis sebelum menjalankan ulang migrasi.';
    END IF;

    EXECUTE format(
      'ALTER TABLE public.%I ALTER COLUMN created_at SET DEFAULT now(), ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN created_at SET NOT NULL, ALTER COLUMN updated_at SET NOT NULL',
      v_table
    );
  END LOOP;

  SELECT count(*) INTO v_bad FROM public.distributions WHERE created_by IS NULL;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Migrasi dihentikan: ditemukan % distribusi tanpa created_by.', v_bad
      USING HINT = 'Isi atribusi pembuat dengan profil pengguna yang benar sebelum menjalankan ulang migrasi.';
  END IF;
  ALTER TABLE public.distributions ALTER COLUMN created_by SET NOT NULL;
END $$;

-- ------------------------------------------------------------------------------
-- 4. FUNGSI HELPER KEAMANAN (SECURITY DEFINER DENGAN SEARCH_PATH KETAT)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'superadmin'
      AND is_active = true
  );
$$;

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
            AND p.city_id IS NOT NULL AND c.is_active = true)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.get_auth_user_role()
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT role FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_auth_user_city_id()
RETURNS UUID
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT city_id FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

-- Catatan: pada Supabase, default privileges memberi EXECUTE langsung ke anon/authenticated/
-- service_role untuk fungsi baru di schema public. REVOKE FROM PUBLIC saja TIDAK mencabut
-- grant langsung tersebut, sehingga anon harus dicabut secara eksplisit.
REVOKE EXECUTE ON FUNCTION public.is_active_superadmin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_active_user() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_auth_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_auth_user_city_id() FROM PUBLIC, anon;

-- authenticated tetap memerlukan EXECUTE karena policy RLS memanggil fungsi ini sebagai pemanggil.
GRANT EXECUTE ON FUNCTION public.is_active_superadmin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_auth_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_auth_user_city_id() TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 5. TRIGGER KEAMANAN: PROTEKSI PROFILES, DISTRIBUTIONS & FLEETS
-- ------------------------------------------------------------------------------
-- PERINGATAN PENAMAAN: jangan memakai nama variabel current_role / current_user / user
-- di PL/pgSQL. Itu kata kunci SQL; deklarasinya menyebabkan syntax error, dan bila lolos
-- ia akan dibaca sebagai fungsi bawaan (role database), bukan variabel. Gunakan prefiks v_.

-- A. Trigger Proteksi Profil (Dipisahkan Bersih antara INSERT dan UPDATE)
CREATE OR REPLACE FUNCTION public.protect_profile_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_uid UUID;
  v_caller_role TEXT;
  v_caller_city UUID;
  v_super_count INT;
  v_is_super BOOLEAN := false;
BEGIN
  v_caller_uid := auth.uid();
  SELECT count(*) INTO v_super_count FROM public.profiles WHERE role = 'superadmin';

  IF v_caller_uid IS NOT NULL THEN
    v_is_super := public.is_active_superadmin();
    v_caller_role := public.get_auth_user_role();
    v_caller_city := public.get_auth_user_city_id();
  END IF;

  -- Superadmin tunggal tidak boleh dihapus, termasuk melalui cascade auth.users.
  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'superadmin' THEN
      RAISE EXCEPTION 'Penghapusan akun Superadmin tidak diizinkan.';
    END IF;
    RETURN OLD;
  END IF;

  -- 1. Penanganan Operasi INSERT
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.updated_at := now();
    -- Semua akun operasional wajib terikat pada satu kota.
    IF NEW.role <> 'superadmin' AND NEW.city_id IS NULL THEN
      RAISE EXCEPTION 'Akun admin, officer, dan driver wajib memiliki city_id.';
    END IF;

    -- Mencegah pembuatan superadmin kedua
    IF NEW.role = 'superadmin' THEN
      IF v_super_count > 0 THEN
        RAISE EXCEPTION 'Akses ditolak: Sistem hanya mengizinkan satu akun Superadmin.';
      END IF;
      IF NEW.city_id IS NOT NULL THEN
        RAISE EXCEPTION 'Superadmin berlingkup nasional dan city_id harus bernilai NULL.';
      END IF;
      IF NEW.is_active IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Akun Superadmin harus berstatus aktif.';
      END IF;
    END IF;

    -- Validasi wewenang jika request berasal dari client terautentikasi (bukan service_role)
    IF v_caller_uid IS NOT NULL THEN
      IF NEW.role = 'admin' AND NOT v_is_super THEN
        RAISE EXCEPTION 'Akses ditolak: Hanya Superadmin yang berwenang membuat akun Administrator.';
      END IF;

      IF NOT v_is_super THEN
        IF v_caller_role = 'admin' THEN
          IF NEW.city_id IS DISTINCT FROM v_caller_city THEN
            RAISE EXCEPTION 'Akses ditolak: Administrator hanya dapat membuat pengguna dalam wilayah kotanya sendiri.';
          END IF;
          IF NEW.role NOT IN ('officer', 'driver') THEN
            RAISE EXCEPTION 'Akses ditolak: Administrator hanya dapat membuat akun Petugas atau Pengemudi.';
          END IF;
        ELSE
          RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki wewenang untuk membuat akun pengguna.';
        END IF;
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- 2. Penanganan Operasi UPDATE
  IF TG_OP = 'UPDATE' THEN
    -- Identitas dan waktu pembuatan adalah metadata audit yang tidak boleh diubah.
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Akses ditolak: ID dan created_at profil tidak boleh diubah.';
    END IF;

    -- created_by adalah jejak audit kepemilikan akun; tidak boleh diubah setelah INSERT.
    IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'Akses ditolak: created_by profil tidak boleh diubah setelah akun dibuat.';
    END IF;

    NEW.updated_at := now();

    -- A. Proteksi Khusus Superadmin: Tidak dapat diturunkan rolenya, dinonaktifkan, atau diberi city_id
    IF OLD.role = 'superadmin' THEN
      IF NEW.role IS DISTINCT FROM 'superadmin' THEN
        RAISE EXCEPTION 'Akses ditolak: Role Superadmin tidak dapat diubah.';
      END IF;
      IF NEW.is_active IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Akses ditolak: Akun Superadmin tidak dapat dinonaktifkan.';
      END IF;
      IF NEW.city_id IS NOT NULL THEN
        RAISE EXCEPTION 'Akses ditolak: Superadmin berlingkup nasional dan city_id harus bernilai NULL.';
      END IF;
    END IF;

    -- B. Mencegah eskalasi role menjadi Superadmin
    IF NEW.role = 'superadmin' AND OLD.role IS DISTINCT FROM 'superadmin' THEN
      IF v_super_count > 0 THEN
        RAISE EXCEPTION 'Akses ditolak: Sistem hanya mengizinkan satu akun Superadmin.';
      END IF;
      IF NEW.city_id IS NOT NULL THEN
        RAISE EXCEPTION 'Akses ditolak: Superadmin berlingkup nasional dan city_id harus bernilai NULL.';
      END IF;
      IF NEW.is_active IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Akses ditolak: Akun Superadmin harus berstatus aktif.';
      END IF;
    END IF;

    -- C. Proteksi Mutasi Mandiri Pengguna (Self-Mutation Check)
    IF v_caller_uid IS NOT NULL AND v_caller_uid = OLD.id THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Akses ditolak: Pengguna tidak diizinkan mengubah role akunnya sendiri.';
      END IF;
      IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        RAISE EXCEPTION 'Akses ditolak: Pengguna tidak diizinkan mengubah status aktif akunnya sendiri.';
      END IF;
      IF NEW.city_id IS DISTINCT FROM OLD.city_id THEN
        RAISE EXCEPTION 'Akses ditolak: Pengguna tidak diizinkan mengubah wilayah kota akunnya sendiri.';
      END IF;
    END IF;

    -- D. Pembatasan Pengguna Non-Superadmin
    IF v_caller_uid IS NOT NULL AND NOT v_is_super THEN
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Akses ditolak: Pengubahan role akun hanya dapat dilakukan oleh Superadmin.';
      END IF;
      IF NEW.city_id IS DISTINCT FROM OLD.city_id THEN
        RAISE EXCEPTION 'Akses ditolak: Pengubahan wilayah operasional kota hanya dapat dilakukan oleh Superadmin.';
      END IF;

      IF v_caller_role = 'admin' THEN
        -- Admin hanya mengelola akun officer dan driver di kotanya sendiri
        -- (ditambah profilnya sendiri); admin lain dan superadmin tidak dapat disentuh.
        IF OLD.city_id IS DISTINCT FROM v_caller_city THEN
          RAISE EXCEPTION 'Akses ditolak: Administrator tidak dapat mengelola pengguna di luar kotanya.';
        END IF;
        IF OLD.id IS DISTINCT FROM v_caller_uid AND OLD.role NOT IN ('officer', 'driver') THEN
          RAISE EXCEPTION 'Akses ditolak: Administrator hanya dapat mengelola akun Petugas dan Pengemudi di kotanya.';
        END IF;
      ELSIF OLD.id IS DISTINCT FROM v_caller_uid THEN
        -- Officer/driver hanya boleh mengubah profil miliknya sendiri (mis. nama, telepon);
        -- pengubahan role/status/kota sendiri sudah ditolak oleh blok C di atas.
        RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki wewenang untuk mengubah profil pengguna lain.';
      END IF;
    END IF;

    -- Driver tidak boleh dinonaktifkan/diubah rolenya selama masih memiliki tugas aktif.
    IF OLD.role = 'driver'
       AND (NEW.role IS DISTINCT FROM 'driver' OR NEW.is_active IS DISTINCT FROM true)
       AND EXISTS (
         SELECT 1 FROM public.distributions d
         WHERE d.driver_id = OLD.id
           AND d.status IN ('dijadwalkan', 'proses')
       ) THEN
      RAISE EXCEPTION 'Akun pengemudi tidak dapat dinonaktifkan atau diubah rolenya selama masih memiliki distribusi aktif.';
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_roles ON public.profiles;
CREATE TRIGGER trg_protect_profile_roles
  BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_roles();

-- B. Trigger Integritas Pembaruan Distribusi oleh Driver (Transisi Ketat & IS DISTINCT FROM)
CREATE OR REPLACE FUNCTION public.protect_distribution_updates()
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
    -- Atribusi dari sesi terautentikasi tidak boleh dipalsukan oleh payload client.
    -- Request service_role wajib mengisi created_by melalui validasi backend.
    IF auth.uid() IS NOT NULL THEN
      NEW.created_by := auth.uid();
    END IF;

    IF NEW.status = 'selesai' THEN
      NEW.distributed_at := now();
    ELSIF NEW.distributed_at IS NOT NULL THEN
      RAISE EXCEPTION 'distributed_at hanya boleh ditetapkan otomatis saat status distribusi menjadi selesai.';
    END IF;
    RETURN NEW;
  END IF;

  -- Metadata identitas dan atribusi bersifat permanen.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Akses ditolak: id dan created_at distribusi tidak boleh diubah setelah data dibuat.';
  END IF;
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Akses ditolak: created_by distribusi tidak boleh diubah setelah data dibuat.';
  END IF;

  -- Distribusi yang telah selesai tidak boleh dibuka kembali; koreksi administratif
  -- sebaiknya dicatat sebagai proses koreksi terpisah agar histori tetap konsisten.
  IF OLD.status = 'selesai' AND NEW.status IS DISTINCT FROM 'selesai' THEN
    RAISE EXCEPTION 'Distribusi yang sudah selesai tidak dapat dikembalikan ke status sebelumnya.';
  END IF;
  IF OLD.status = 'dibatalkan' AND NEW.status IS DISTINCT FROM 'dibatalkan' THEN
    RAISE EXCEPTION 'Distribusi yang sudah dibatalkan tidak dapat diaktifkan kembali; buat penugasan baru agar riwayat tetap jelas.';
  END IF;
  IF OLD.status = 'selesai'
     AND OLD.actual_volume_liter IS NOT NULL
     AND NEW.actual_volume_liter IS DISTINCT FROM OLD.actual_volume_liter THEN
    RAISE EXCEPTION 'Volume aktual pada distribusi selesai tidak dapat diubah; gunakan mekanisme koreksi yang tercatat.';
  END IF;

  -- Driver hanya boleh memperbarui distribusi miliknya dan tidak boleh mengubah metadata.
  IF auth.uid() IS NOT NULL AND v_caller_role = 'driver' THEN
    IF OLD.driver_id IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Akses ditolak: Anda hanya dapat memperbarui distribusi yang ditugaskan kepada Anda.';
    END IF;

    IF NEW.city_id IS DISTINCT FROM OLD.city_id
       OR NEW.driver_id IS DISTINCT FROM OLD.driver_id
       OR NEW.fleet_id IS DISTINCT FROM OLD.fleet_id
       OR NEW.target_name IS DISTINCT FROM OLD.target_name
       OR NEW.target_address IS DISTINCT FROM OLD.target_address
       OR NEW.volume_liter IS DISTINCT FROM OLD.volume_liter
       OR NEW.latitude IS DISTINCT FROM OLD.latitude
       OR NEW.longitude IS DISTINCT FROM OLD.longitude
       OR NEW.scheduled_date IS DISTINCT FROM OLD.scheduled_date
       OR NEW.water_source_id IS DISTINCT FROM OLD.water_source_id
       OR NEW.report_id IS DISTINCT FROM OLD.report_id THEN
      RAISE EXCEPTION 'Akses ditolak: Pengemudi dilarang mengubah rincian administratif distribusi.';
    END IF;

    IF OLD.status = 'dibatalkan'
       AND NEW.actual_volume_liter IS DISTINCT FROM OLD.actual_volume_liter THEN
      RAISE EXCEPTION 'Akses ditolak: volume aktual pada distribusi final tidak dapat diubah oleh Pengemudi.';
    END IF;

    IF OLD.status = 'dibatalkan' AND NEW.status IS DISTINCT FROM 'dibatalkan' THEN
      RAISE EXCEPTION 'Distribusi yang dibatalkan tidak dapat diproses kembali oleh Pengemudi.';
    END IF;
    IF NEW.status = 'dibatalkan' AND OLD.status IS DISTINCT FROM 'dibatalkan' THEN
      RAISE EXCEPTION 'Pembatalan distribusi hanya dapat dilakukan oleh Petugas atau Administrator.';
    END IF;

    IF OLD.status = 'dijadwalkan' AND NEW.status NOT IN ('dijadwalkan', 'proses') THEN
      RAISE EXCEPTION 'Transisi status Pengemudi harus berurutan: dijadwalkan lalu proses.';
    ELSIF OLD.status = 'proses' AND NEW.status NOT IN ('proses', 'selesai') THEN
      RAISE EXCEPTION 'Transisi status Pengemudi harus berurutan: proses lalu selesai.';
    END IF;
  END IF;

  -- Timestamp selesai sepenuhnya dikendalikan database. Client tidak dapat menulis ulang.
  IF NEW.status = 'selesai' AND OLD.status IS DISTINCT FROM 'selesai' THEN
    NEW.distributed_at := now();
  ELSIF OLD.status = 'selesai' THEN
    IF NEW.distributed_at IS DISTINCT FROM OLD.distributed_at THEN
      RAISE EXCEPTION 'distributed_at tidak boleh diubah setelah distribusi selesai.';
    END IF;
    IF NEW.distributed_at IS NULL THEN
      NEW.distributed_at := now();
    END IF;
  ELSE
    IF NEW.distributed_at IS DISTINCT FROM OLD.distributed_at THEN
      RAISE EXCEPTION 'distributed_at hanya boleh ditetapkan otomatis oleh database.';
    END IF;
    NEW.distributed_at := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_distribution_updates ON public.distributions;
CREATE TRIGGER trg_protect_distribution_updates
  BEFORE INSERT OR UPDATE ON public.distributions
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_distribution_updates();

-- Riwayat distribusi tidak boleh dihapus secara fisik; gunakan status 'dibatalkan'.
-- Trigger ini juga melindungi histori dari operasi service_role.
CREATE OR REPLACE FUNCTION public.prevent_distribution_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Riwayat distribusi tidak dapat dihapus. Gunakan status dibatalkan untuk penugasan yang tidak dilanjutkan.';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_distributions_prevent_delete ON public.distributions;
CREATE TRIGGER trg_distributions_prevent_delete
  BEFORE DELETE ON public.distributions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_distribution_delete();

-- C. Validasi agar seluruh relasi distribusi berasal dari kota yang sama.
-- SECURITY DEFINER diperlukan agar pemeriksaan lintas baris tidak terhalang RLS.
--
-- Validasi hanya dijalankan untuk relasi yang baru atau berubah:
--   * INSERT                          -> semua relasi diperiksa.
--   * UPDATE city_id                  -> semua relasi diperiksa ulang terhadap kota baru.
--   * UPDATE driver_id/fleet_id/...   -> hanya relasi yang berubah yang diperiksa.
--   * status non-aktif -> aktif       -> driver (aktif) dan armada (tersedia) diperiksa ulang.
-- Syarat "driver aktif" dan "armada tersedia" hanya relevan untuk distribusi yang aktif
-- (dijadwalkan/proses). Riwayat selesai/dibatalkan tidak dipersoalkan, dan pembaruan biasa
-- atau aksi FK ON DELETE SET NULL tidak boleh gagal hanya karena armada sudah bertugas
-- atau driver kemudian dinonaktifkan.
CREATE OR REPLACE FUNCTION public.validate_distribution_city_relations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_related_city UUID;
  v_related_role TEXT;
  v_related_active BOOLEAN;
  v_related_fleet_status TEXT;
  v_related_source_status TEXT;
  v_new_active BOOLEAN;
  v_activated BOOLEAN;
  v_city_changed BOOLEAN;
  v_driver_changed BOOLEAN;
  v_fleet_changed BOOLEAN;
  v_source_changed BOOLEAN;
  v_report_changed BOOLEAN;
BEGIN
  v_new_active := NEW.status IN ('dijadwalkan', 'proses');

  IF TG_OP = 'INSERT' THEN
    v_city_changed := true;
    v_driver_changed := true;
    v_fleet_changed := true;
    v_source_changed := true;
    v_report_changed := true;
    v_activated := v_new_active;
  ELSE
    v_city_changed := NEW.city_id IS DISTINCT FROM OLD.city_id;
    v_driver_changed := NEW.driver_id IS DISTINCT FROM OLD.driver_id;
    v_fleet_changed := NEW.fleet_id IS DISTINCT FROM OLD.fleet_id;
    v_source_changed := NEW.water_source_id IS DISTINCT FROM OLD.water_source_id;
    v_report_changed := NEW.report_id IS DISTINCT FROM OLD.report_id;
    v_activated := v_new_active AND OLD.status NOT IN ('dijadwalkan', 'proses');
  END IF;

  IF NEW.driver_id IS NOT NULL
     AND (v_city_changed OR v_driver_changed OR v_activated) THEN
    SELECT city_id, role, is_active
      INTO v_related_city, v_related_role, v_related_active
    FROM public.profiles WHERE id = NEW.driver_id;

    IF NOT FOUND OR v_related_role IS DISTINCT FROM 'driver'
       OR v_related_city IS DISTINCT FROM NEW.city_id THEN
      RAISE EXCEPTION 'Distribusi ditolak: pengemudi harus ber-role driver dan berasal dari kota yang sama.';
    END IF;
    IF v_new_active AND v_related_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Distribusi ditolak: pengemudi harus aktif untuk penugasan berjalan.';
    END IF;
  END IF;

  IF NEW.fleet_id IS NOT NULL
     AND (v_city_changed OR v_fleet_changed OR v_activated) THEN
    SELECT city_id, status
      INTO v_related_city, v_related_fleet_status
    FROM public.fleets WHERE id = NEW.fleet_id;

    IF NOT FOUND OR v_related_city IS DISTINCT FROM NEW.city_id THEN
      RAISE EXCEPTION 'Distribusi ditolak: armada harus berasal dari kota yang sama.';
    END IF;
    IF v_new_active AND (v_fleet_changed OR v_activated)
       AND v_related_fleet_status IS DISTINCT FROM 'tersedia' THEN
      RAISE EXCEPTION 'Distribusi ditolak: armada harus berstatus tersedia untuk penugasan baru.';
    END IF;
  END IF;

  IF NEW.water_source_id IS NOT NULL
     AND (v_city_changed OR v_source_changed OR v_activated) THEN
    SELECT city_id, status
      INTO v_related_city, v_related_source_status
    FROM public.water_sources WHERE id = NEW.water_source_id;
    IF NOT FOUND OR v_related_city IS DISTINCT FROM NEW.city_id THEN
      RAISE EXCEPTION 'Distribusi ditolak: sumber air harus berasal dari kota yang sama.';
    END IF;
    IF v_new_active AND v_related_source_status IS DISTINCT FROM 'aman' THEN
      RAISE EXCEPTION 'Distribusi ditolak: hanya sumber air terverifikasi dengan status aman yang boleh digunakan.';
    END IF;
  END IF;

  IF NEW.report_id IS NOT NULL AND (v_city_changed OR v_report_changed) THEN
    SELECT city_id INTO v_related_city FROM public.drought_reports WHERE id = NEW.report_id;
    IF NOT FOUND OR v_related_city IS DISTINCT FROM NEW.city_id THEN
      RAISE EXCEPTION 'Distribusi ditolak: laporan kekeringan harus berasal dari kota yang sama.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_distribution_city_relations ON public.distributions;
CREATE TRIGGER trg_validate_distribution_city_relations
  BEFORE INSERT OR UPDATE OF city_id, driver_id, fleet_id, water_source_id, report_id, status
  ON public.distributions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_distribution_city_relations();

-- C3. Distribusi tidak boleh berstatus 'selesai' sebelum volume aktual dicatat.
-- Berlaku untuk semua role (driver, officer, admin, superadmin) dan untuk INSERT maupun UPDATE:
--   * INSERT dengan status 'selesai'           -> actual_volume_liter wajib terisi.
--   * UPDATE menjadi 'selesai'                 -> actual_volume_liter wajib terisi.
--   * UPDATE pada distribusi yang sudah 'selesai' dan volume aktualnya sudah tercatat
--     -> volume aktual tidak boleh diubah setelah sudah tercatat; riwayat lama yang NULL boleh dilengkapi.
-- Riwayat lama yang sudah 'selesai' tanpa volume aktual tidak disentuh (tetap dapat diedit
-- hal lain) sampai volume aktualnya dilengkapi. Nilai harus > 0 dan berhingga; itu ditegakkan
-- oleh constraint distributions_actual_volume_check.
CREATE OR REPLACE FUNCTION public.validate_distribution_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_requires_actual BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_requires_actual := NEW.status = 'selesai';
  ELSE
    v_requires_actual := NEW.status = 'selesai'
      AND (OLD.status IS DISTINCT FROM 'selesai' OR OLD.actual_volume_liter IS NOT NULL);
  END IF;

  IF v_requires_actual AND NEW.actual_volume_liter IS NULL THEN
    RAISE EXCEPTION 'Distribusi tidak dapat diselesaikan: volume aktual (actual_volume_liter) wajib dicatat terlebih dahulu dan harus lebih dari nol.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_distribution_completion ON public.distributions;
CREATE TRIGGER trg_validate_distribution_completion
  BEFORE INSERT OR UPDATE ON public.distributions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_distribution_completion();

-- C2. Cegah perubahan city_id pada entitas yang sudah direferensikan distribusi.
-- Ini menjaga konsistensi lintas kota meskipun perubahan dilakukan oleh Superadmin.
CREATE OR REPLACE FUNCTION public.prevent_referenced_entity_city_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_referenced BOOLEAN := false;
BEGIN
  IF NEW.city_id IS NOT DISTINCT FROM OLD.city_id THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'profiles' THEN
    SELECT EXISTS (SELECT 1 FROM public.distributions d
                   WHERE d.driver_id = OLD.id AND d.city_id IS DISTINCT FROM NEW.city_id)
      INTO v_is_referenced;
  ELSIF TG_TABLE_NAME = 'fleets' THEN
    SELECT EXISTS (SELECT 1 FROM public.distributions d
                   WHERE d.fleet_id = OLD.id AND d.city_id IS DISTINCT FROM NEW.city_id)
      INTO v_is_referenced;
  ELSIF TG_TABLE_NAME = 'water_sources' THEN
    SELECT EXISTS (SELECT 1 FROM public.distributions d
                   WHERE d.water_source_id = OLD.id AND d.city_id IS DISTINCT FROM NEW.city_id)
      INTO v_is_referenced;
  ELSIF TG_TABLE_NAME = 'drought_reports' THEN
    SELECT EXISTS (SELECT 1 FROM public.distributions d
                   WHERE d.report_id = OLD.id AND d.city_id IS DISTINCT FROM NEW.city_id)
      INTO v_is_referenced;
  END IF;

  IF v_is_referenced THEN
    RAISE EXCEPTION 'Perubahan kota ditolak: data sudah digunakan dalam riwayat distribusi. Buat data baru di kota tujuan agar riwayat tetap konsisten.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_city_change ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_city_change
  BEFORE UPDATE OF city_id ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_entity_city_change();

DROP TRIGGER IF EXISTS trg_fleets_prevent_city_change ON public.fleets;
CREATE TRIGGER trg_fleets_prevent_city_change
  BEFORE UPDATE OF city_id ON public.fleets
  FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_entity_city_change();

DROP TRIGGER IF EXISTS trg_water_sources_prevent_city_change ON public.water_sources;
CREATE TRIGGER trg_water_sources_prevent_city_change
  BEFORE UPDATE OF city_id ON public.water_sources
  FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_entity_city_change();

DROP TRIGGER IF EXISTS trg_drought_reports_prevent_city_change ON public.drought_reports;
CREATE TRIGGER trg_drought_reports_prevent_city_change
  BEFORE UPDATE OF city_id ON public.drought_reports
  FOR EACH ROW EXECUTE FUNCTION public.prevent_referenced_entity_city_change();

-- D. Trigger Integritas Pembaruan Armada oleh Driver (Dukungan Status Bertugas & Kembali Tersedia)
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

  -- Invarian status armada berlaku untuk semua role, termasuk operasi backend.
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

  IF auth.uid() IS NOT NULL AND v_caller_role = 'driver' THEN
    IF NEW.city_id IS DISTINCT FROM OLD.city_id
       OR NEW.plate_number IS DISTINCT FROM OLD.plate_number
       OR NEW.vehicle_type IS DISTINCT FROM OLD.vehicle_type
       OR NEW.capacity_liter IS DISTINCT FROM OLD.capacity_liter THEN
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

-- E. Penyegaran updated_at otomatis untuk tabel yang belum memiliki trigger sendiri
-- (profiles, distributions, dan fleets sudah menyegarkannya di trigger masing-masing).
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Akses ditolak: id dan created_at merupakan metadata permanen dan tidak boleh diubah.';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cities_touch_updated_at ON public.cities;
CREATE TRIGGER trg_cities_touch_updated_at
  BEFORE INSERT OR UPDATE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_water_sources_touch_updated_at ON public.water_sources;
CREATE TRIGGER trg_water_sources_touch_updated_at
  BEFORE INSERT OR UPDATE ON public.water_sources
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_drought_reports_touch_updated_at ON public.drought_reports;
CREATE TRIGGER trg_drought_reports_touch_updated_at
  BEFORE INSERT OR UPDATE ON public.drought_reports
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Cegah perubahan status sumber air menjadi tidak layak selama masih dipakai distribusi aktif.
CREATE OR REPLACE FUNCTION public.protect_active_water_source_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IS DISTINCT FROM 'aman'
     AND EXISTS (
       SELECT 1 FROM public.distributions d
       WHERE d.water_source_id = OLD.id
         AND d.status IN ('dijadwalkan', 'proses')
     ) THEN
    RAISE EXCEPTION 'Status sumber air tidak dapat diubah selama masih digunakan distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_active_water_source_status ON public.water_sources;
CREATE TRIGGER trg_protect_active_water_source_status
  BEFORE UPDATE OF status ON public.water_sources
  FOR EACH ROW EXECUTE FUNCTION public.protect_active_water_source_status();

-- Penghapusan fisik kota tidak diizinkan, termasuk melalui service_role.
CREATE OR REPLACE FUNCTION public.prevent_city_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Penghapusan kota tidak diizinkan. Nonaktifkan kota melalui is_active = false agar riwayat tetap terjaga.';
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_cities_prevent_delete ON public.cities;
CREATE TRIGGER trg_cities_prevent_delete
  BEFORE DELETE ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_city_delete();

-- Kota tidak boleh dinonaktifkan ketika masih ada distribusi berjalan.
CREATE OR REPLACE FUNCTION public.prevent_city_deactivation_with_active_distributions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.is_active IS TRUE AND NEW.is_active IS FALSE
     AND EXISTS (
       SELECT 1 FROM public.distributions d
       WHERE d.city_id = OLD.id
         AND d.status IN ('dijadwalkan', 'proses')
     ) THEN
    RAISE EXCEPTION 'Kota tidak dapat dinonaktifkan selama masih memiliki distribusi aktif. Selesaikan atau batalkan distribusi terlebih dahulu.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cities_prevent_deactivation ON public.cities;
CREATE TRIGGER trg_cities_prevent_deactivation
  BEFORE UPDATE OF is_active ON public.cities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_city_deactivation_with_active_distributions();

-- F. Sumber air baru wajib berstatus 'menunggu_verifikasi'.
-- Klien terautentikasi (authenticated) tidak dapat langsung membuat sumber air berstatus
-- aman/waspada/kritis; status berubah lewat UPDATE setelah diverifikasi. Pemasukan data
-- massal lewat service_role / SQL Editor (auth.uid() NULL) tidak dibatasi.
CREATE OR REPLACE FUNCTION public.enforce_water_source_initial_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NEW.status IS DISTINCT FROM 'menunggu_verifikasi' THEN
    RAISE EXCEPTION 'Akses ditolak: sumber air baru wajib berstatus menunggu_verifikasi; ubah statusnya setelah diverifikasi.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_water_sources_initial_status ON public.water_sources;
CREATE TRIGGER trg_water_sources_initial_status
  BEFORE INSERT ON public.water_sources
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_water_source_initial_status();

-- G. Fungsi trigger tidak boleh dapat dipanggil langsung oleh client (REST/RPC).
-- Hak EXECUTE hanya diperiksa saat CREATE TRIGGER, bukan saat trigger dijalankan,
-- sehingga pencabutan ini tidak memengaruhi cara kerja trigger.
REVOKE EXECUTE ON FUNCTION public.protect_profile_roles() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.protect_distribution_updates() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.validate_distribution_city_relations() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.validate_distribution_completion() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.prevent_referenced_entity_city_change() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.protect_fleet_updates() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.protect_active_water_source_status() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.prevent_city_delete() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.prevent_city_deactivation_with_active_distributions() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.prevent_distribution_delete() FROM PUBLIC, anon, authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.enforce_water_source_initial_status() FROM PUBLIC, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 6. PEMBERSIHAN POLICY RLS LAMA SECARA DINAMIS
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN (
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles', 'cities', 'water_sources', 'drought_reports', 'fleets', 'distributions')
  ) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 7. PENEGAKAN HAK AKSES & ROW LEVEL SECURITY (RLS) BARU
-- ------------------------------------------------------------------------------

-- Pastikan RLS aktif di seluruh tabel operasional
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.water_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drought_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fleets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.distributions ENABLE ROW LEVEL SECURITY;

-- Cabut seluruh izin berlebih dari anon dan authenticated.
-- (Tanpa policy untuk anon, RLS sudah menolak akses; pencabutan grant adalah lapisan kedua.)
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.cities FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.water_sources FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.drought_reports FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.fleets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.distributions FROM PUBLIC, anon, authenticated;

-- Hak backend tepercaya dinyatakan eksplisit; service_role tetap wajib divalidasi pada server.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cities TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.water_sources TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.drought_reports TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fleets TO service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.distributions TO service_role;

-- Berikan hak akses DML yang terukur
-- Catatan: INSERT dan DELETE pada profiles TIDAK diberikan ke authenticated (wajib lewat backend service_role)
-- Endpoint backend wajib memverifikasi role, status akun, dan city_id sebelum memakai service_role.
GRANT SELECT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cities TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.water_sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.drought_reports TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.fleets TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.distributions TO authenticated;

-- A. PROFILES
-- SELECT:
--   * Superadmin nasional: semua profil.
--   * Setiap pengguna aktif: profilnya sendiri.
--   * Admin: HANYA akun officer dan driver di kotanya sendiri (bukan admin lain, bukan superadmin).
--   * Officer: HANYA akun driver di kotanya sendiri (untuk menugaskan driver pada distribusi);
--     bersifat baca saja. Catatan: RLS bekerja per baris, sehingga seluruh kolom profil driver
--     (termasuk phone dan is_active) ikut terbaca oleh officer di kota yang sama.
CREATE POLICY "profiles_select"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND (
        id = auth.uid()
        OR (
          city_id = public.get_auth_user_city_id()
          AND (
            (public.get_auth_user_role() = 'admin' AND role IN ('officer', 'driver'))
            OR (public.get_auth_user_role() = 'officer' AND role = 'driver')
          )
        )
      )
    )
  );

-- UPDATE: Superadmin nasional, pengguna aktif atas profilnya sendiri, ATAU Admin atas
-- akun officer/driver di kotanya (admin lain dan superadmin tidak dapat dikelola admin).
-- Officer hanya membaca driver; tidak ada hak UPDATE atas profil orang lain.
CREATE POLICY "profiles_update"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND (
        id = auth.uid()
        OR (
          public.get_auth_user_role() = 'admin'
          AND city_id = public.get_auth_user_city_id()
          AND role IN ('officer', 'driver')
        )
      )
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND (
        id = auth.uid()
        OR (
          public.get_auth_user_role() = 'admin'
          AND city_id = public.get_auth_user_city_id()
          AND role IN ('officer', 'driver')
        )
      )
    )
  );

-- B. CITIES
CREATE POLICY "cities_select"
  ON public.cities FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND (
        id = public.get_auth_user_city_id()
        OR is_active = true
      )
    )
  );

-- Hanya Superadmin yang dapat menambah atau mengubah master kota.
-- Tidak ada grant/policy DELETE: kota dinonaktifkan melalui is_active=false.
CREATE POLICY "cities_superadmin_insert"
  ON public.cities FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_superadmin());

CREATE POLICY "cities_superadmin_update"
  ON public.cities FOR UPDATE
  TO authenticated
  USING (public.is_active_superadmin())
  WITH CHECK (public.is_active_superadmin());

-- C. WATER SOURCES
CREATE POLICY "water_sources_select"
  ON public.water_sources FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
    )
  );

CREATE POLICY "water_sources_insert"
  ON public.water_sources FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  );

CREATE POLICY "water_sources_update"
  ON public.water_sources FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  );

CREATE POLICY "water_sources_delete"
  ON public.water_sources FOR DELETE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() = 'admin'
    )
  );

-- D. DROUGHT REPORTS (Driver Dilarang Kelola Laporan)
CREATE POLICY "drought_reports_select"
  ON public.drought_reports FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
    )
  );

CREATE POLICY "drought_reports_insert"
  ON public.drought_reports FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  );

CREATE POLICY "drought_reports_update"
  ON public.drought_reports FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  );

CREATE POLICY "drought_reports_delete"
  ON public.drought_reports FOR DELETE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() = 'admin'
    )
  );

-- E. FLEETS (Penyelarasan Sempurna USING dan WITH CHECK untuk Driver)
CREATE POLICY "fleets_select"
  ON public.fleets FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (public.is_active_user() AND city_id = public.get_auth_user_city_id())
  );

CREATE POLICY "fleets_admin_insert"
  ON public.fleets FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() = 'admin'
    )
  );

CREATE POLICY "fleets_admin_delete"
  ON public.fleets FOR DELETE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() = 'admin'
    )
  );

CREATE POLICY "fleets_update"
  ON public.fleets FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        public.get_auth_user_role() IN ('admin', 'officer')
        OR (
          public.get_auth_user_role() = 'driver'
          AND EXISTS (
            SELECT 1 FROM public.distributions d
            WHERE d.fleet_id = fleets.id
              AND d.driver_id = auth.uid()
              AND (
                d.status IN ('dijadwalkan', 'proses')
                OR (d.status = 'selesai' AND fleets.status = 'bertugas')
              )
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
        public.get_auth_user_role() IN ('admin', 'officer')
        OR (
          public.get_auth_user_role() = 'driver'
          AND fleets.status IN ('tersedia', 'bertugas')
          AND EXISTS (
            SELECT 1 FROM public.distributions d
            WHERE d.fleet_id = fleets.id
              AND d.driver_id = auth.uid()
              AND (
                (fleets.status = 'bertugas' AND d.status IN ('dijadwalkan', 'proses'))
                OR (
                  fleets.status = 'tersedia'
                  AND d.status = 'selesai'
                  AND NOT EXISTS (
                    SELECT 1 FROM public.distributions d_newer
                    WHERE d_newer.fleet_id = fleets.id
                      AND (d_newer.created_at > d.created_at
                        OR (d_newer.created_at = d.created_at AND d_newer.id > d.id))
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM public.distributions d_active
                    WHERE d_active.fleet_id = fleets.id
                      AND d_active.status IN ('dijadwalkan', 'proses')
                  )
                )
              )
          )
        )
      )
    )
  );

-- F. DISTRIBUTIONS (Pembatasan Ketat Hak Akses Driver)
CREATE POLICY "distributions_select"
  ON public.distributions FOR SELECT
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        public.get_auth_user_role() IN ('admin', 'officer')
        OR (public.get_auth_user_role() = 'driver' AND driver_id = auth.uid())
      )
    )
  );

CREATE POLICY "distributions_insert"
  ON public.distributions FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND public.get_auth_user_role() IN ('admin', 'officer')
    )
  );

-- Tidak ada policy DELETE: distribusi dibatalkan, bukan dihapus.

CREATE POLICY "distributions_update"
  ON public.distributions FOR UPDATE
  TO authenticated
  USING (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        public.get_auth_user_role() IN ('admin', 'officer')
        OR (public.get_auth_user_role() = 'driver' AND driver_id = auth.uid())
      )
    )
  )
  WITH CHECK (
    public.is_active_superadmin()
    OR (
      public.is_active_user()
      AND city_id = public.get_auth_user_city_id()
      AND (
        public.get_auth_user_role() IN ('admin', 'officer')
        OR (public.get_auth_user_role() = 'driver' AND driver_id = auth.uid())
      )
    )
  );

-- ==============================================================================
-- PANDUAN PENETAPAN SATU SUPERADMIN PERTAMA SECARA MANUAL:
-- ==============================================================================
-- Jalankan perintah ini di SQL Editor Supabase setelah migrasi berhasil:
--
-- UPDATE public.profiles
-- SET role = 'superadmin', city_id = NULL
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'email_superadmin_anda@tirtaku.id');


-- CATATAN OPERASIONAL KOTA:
-- 1. Kota dinonaktifkan dengan UPDATE public.cities SET is_active = false WHERE id = '<uuid-kota>';
-- 2. is_active_user() memastikan admin/officer/driver dari kota nonaktif kehilangan akses
--    melalui seluruh kebijakan RLS yang menggunakan fungsi tersebut.
-- 3. Tidak diberikan hak DELETE pada public.cities untuk role authenticated.
-- 4. Trigger database menolak penghapusan fisik kota, termasuk melalui service_role; gunakan penonaktifan.
-- 5. Operasi backend dengan service_role harus memvalidasi role, akun aktif, dan city_id di server.
-- 6. Distribusi dibatalkan (status='dibatalkan'), bukan dihapus; volume/timestamp selesai terkunci.

COMMIT;
