-- ==============================================================================
-- MIGRASI DATABASE TIRTAKu: VERIFIKASI PREDIKSI RISIKO KEKERINGAN
-- File: 20261124_add_drought_prediction_verification.sql
--
-- Ringkasan Perubahan:
-- 1. Penambahan Kolom Verifikasi pada public.drought_predictions:
--    - verification_status VARCHAR(50) DEFAULT 'menunggu_verifikasi' NOT NULL
--      CHECK (verification_status IN ('menunggu_verifikasi', 'terverifikasi', 'ditolak'))
--    - verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
--    - verified_at TIMESTAMPTZ NULL
--    - verification_notes TEXT NULL
-- 2. Migrasi Data Eksisting:
--    - Mengubah data prediksi lama yang sudah ada menjadi 'terverifikasi'
--    - Semua data prediksi baru setelah migrasi akan berstatus 'menunggu_verifikasi'
-- 3. Stored Function & RPC:
--    - public.toggle_drought_prediction_verification(...)
--    - Dapat dijalankan oleh role Superadmin, Admin, dan Officer
-- ==============================================================================

BEGIN;

-- 1. Tambah Kolom Verifikasi
ALTER TABLE public.drought_predictions
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'menunggu_verifikasi';

ALTER TABLE public.drought_predictions
  ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.drought_predictions
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ NULL;

ALTER TABLE public.drought_predictions
  ADD COLUMN IF NOT EXISTS verification_notes TEXT NULL;

-- 2. Tambah Check Constraint
ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_verification_status_check;

ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_verification_status_check
  CHECK (verification_status IN ('menunggu_verifikasi', 'terverifikasi', 'ditolak'));

-- 3. Set Default & Update Data Eksisting ke 'terverifikasi' agar riwayat sebelumnya tetap aktif
UPDATE public.drought_predictions
SET verification_status = 'terverifikasi',
    verified_at = COALESCE(verified_at, now())
WHERE verification_status IS NULL OR verification_status = 'menunggu_verifikasi';

-- Set default baru tetap 'menunggu_verifikasi'
ALTER TABLE public.drought_predictions
  ALTER COLUMN verification_status SET DEFAULT 'menunggu_verifikasi';

ALTER TABLE public.drought_predictions
  ALTER COLUMN verification_status SET NOT NULL;

-- 4. Index untuk Performa Filter Status Verifikasi
CREATE INDEX IF NOT EXISTS idx_drought_predictions_verification_status
  ON public.drought_predictions (verification_status);

CREATE INDEX IF NOT EXISTS idx_drought_predictions_verified_city
  ON public.drought_predictions (city_id, verification_status)
  WHERE deleted_at IS NULL;

-- 5. Stored Function / RPC untuk Verifikasi Cepat
CREATE OR REPLACE FUNCTION public.toggle_drought_prediction_verification(
  p_prediction_id UUID,
  p_status VARCHAR DEFAULT 'terverifikasi',
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_user_role TEXT;
  v_user_city_id UUID;
  v_target_city_id UUID;
  v_result public.drought_predictions%ROWTYPE;
BEGIN
  -- Ambil ID pengguna saat ini dari Supabase Auth
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak: Pengguna tidak terautentikasi.';
  END IF;

  -- Ambil profil dan peran pengguna
  SELECT role, city_id INTO v_user_role, v_user_city_id
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_user_role IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak: Profil pengguna tidak ditemukan.';
  END IF;

  -- Driver dilarang melakukan verifikasi
  IF v_user_role = 'driver' THEN
    RAISE EXCEPTION 'Akses ditolak: Pengemudi (Driver) tidak berwenang memverifikasi prediksi kekeringan.';
  END IF;

  -- Validasi status target
  IF p_status NOT IN ('menunggu_verifikasi', 'terverifikasi', 'ditolak') THEN
    RAISE EXCEPTION 'Status verifikasi tidak valid. Pilihan: menunggu_verifikasi, terverifikasi, ditolak.';
  END IF;

  -- Ambil city_id data prediksi
  SELECT city_id INTO v_target_city_id
  FROM public.drought_predictions
  WHERE id = p_prediction_id AND deleted_at IS NULL;

  IF v_target_city_id IS NULL THEN
    RAISE EXCEPTION 'Data prediksi kekeringan tidak ditemukan atau sudah dihapus.';
  END IF;

  -- Superadmin boleh verifikasi seluruh kota; Admin dan Officer hanya boleh di kotanya sendiri
  IF v_user_role <> 'superadmin' AND v_user_city_id <> v_target_city_id THEN
    RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki wewenang memverifikasi data di luar kota operasional Anda.';
  END IF;

  -- Lakukan Pembaruan
  UPDATE public.drought_predictions
  SET verification_status = p_status,
      verified_by = CASE WHEN p_status = 'menunggu_verifikasi' THEN NULL ELSE v_user_id END,
      verified_at = CASE WHEN p_status = 'menunggu_verifikasi' THEN NULL ELSE now() END,
      verification_notes = p_note,
      updated_at = now()
  WHERE id = p_prediction_id
  RETURNING * INTO v_result;

  RETURN jsonb_build_object(
    'success', true,
    'id', v_result.id,
    'verification_status', v_result.verification_status,
    'verified_by', v_result.verified_by,
    'verified_at', v_result.verified_at,
    'message', 'Status verifikasi prediksi kekeringan berhasil diperbarui.'
  );
END;
$$;

-- Berikan hak akses RPC
GRANT EXECUTE ON FUNCTION public.toggle_drought_prediction_verification(UUID, VARCHAR, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_drought_prediction_verification(UUID, VARCHAR, TEXT) TO service_role;

COMMIT;
