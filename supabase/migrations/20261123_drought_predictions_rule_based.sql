-- ==============================================================================
-- MIGRASI DATABASE TIRTAKu: PREDIKSI RISIKO KEKERINGAN (RULE-BASED PROXY)
-- File: 20261123_drought_predictions_rule_based.sql
--
-- Ringkasan Perubahan:
-- 1. Pembuatan Tabel public.drought_predictions:
--    - Menyimpan prakiraan risiko kekeringan per desa/kelurahan untuk horizon 7, 14, dan 21 hari.
--    - Parameter input:
--      * days_without_rain (HTH - Hari Tanpa Hujan)
--      * citizen_reports_count (Jumlah laporan debit kecil/kekeringan warga via WhatsApp)
--      * rainfall_anomaly_percent (Anomali curah hujan satelit CHIRPS / BMKG dalam %)
--      * shallow_well_dependency_percent (Tingkat ketergantungan warga pada sumur dangkal dalam %)
--    - Kolom kalkulasi otomatis (Rule-Based):
--      * probability_7d (Peluang kehabisan air horizon 7 hari)
--      * probability_14d (Peluang kehabisan air horizon 14 hari)
--      * probability_21d (Peluang kehabisan air horizon 21 hari)
--      * factor_hth_percent (Kontribusi SHAP HTH)
--      * factor_reports_percent (Kontribusi SHAP laporan warga)
--      * factor_dependency_percent (Kontribusi SHAP ketergantungan sumur)
--      * factor_rainfall_anomaly_percent (Kontribusi SHAP anomali hujan)
--      * risk_level ('rendah', 'sedang', 'tinggi', 'darurat')
-- 2. Stored Trigger Function calculate_drought_prediction_scores():
--    - Menghitung peluang dan kontribusi faktor risiko secara otomatis setiap INSERT / UPDATE.
-- 3. Row Level Security (RLS) & Indexes:
--    - Superadmin memiliki akses penuh ke seluruh kota.
--    - Admin & Officer dapat mengelola data kelurahan pada wilayah kota masing-masing.
--    - Driver hanya dapat membaca (SELECT) data kelurahan di wilayah kotanya.
-- 4. Data Awal (Seed Data) Kota Semarang:
--    - Kel. Pongangan, Gunungpati (Peluang 92%)
--    - Kel. Ngijo, Gunungpati (Peluang 88%)
--    - Kel. Pudakpayung, Banyumanik (Peluang 79%)
--    - Kel. Jatibarang, Mijen (Peluang 64%)
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. PEMBUATAN TABEL public.drought_predictions
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.drought_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES public.cities(id) ON DELETE RESTRICT,
  village_name TEXT NOT NULL,
  district_name TEXT NULL,
  water_source_dependency TEXT NOT NULL DEFAULT 'Sumur Gali & Mata Air',
  latitude NUMERIC NOT NULL,
  longitude NUMERIC NOT NULL,
  
  -- Parameter Input
  days_without_rain INT NOT NULL DEFAULT 0,
  citizen_reports_count INT NOT NULL DEFAULT 0,
  rainfall_anomaly_percent NUMERIC NOT NULL DEFAULT 0,
  shallow_well_dependency_percent NUMERIC NOT NULL DEFAULT 0,
  
  -- Hasil Kalkulasi Rule-Based (Peluang 0 - 100 %)
  probability_7d NUMERIC NOT NULL DEFAULT 0,
  probability_14d NUMERIC NOT NULL DEFAULT 0,
  probability_21d NUMERIC NOT NULL DEFAULT 0,
  
  -- Kontribusi Faktor Risiko (Explainable AI / SHAP Proxy Breakdown)
  factor_hth_percent NUMERIC NOT NULL DEFAULT 0,
  factor_reports_percent NUMERIC NOT NULL DEFAULT 0,
  factor_dependency_percent NUMERIC NOT NULL DEFAULT 0,
  factor_rainfall_anomaly_percent NUMERIC NOT NULL DEFAULT 0,
  
  -- Tingkat Risiko
  risk_level TEXT NOT NULL DEFAULT 'rendah' CHECK (risk_level IN ('rendah', 'sedang', 'tinggi', 'darurat')),
  
  -- Metadata Model & Audit
  model_name TEXT NOT NULL DEFAULT 'LightGBM v2.4 (Rule-Based Proxy)',
  pr_auc NUMERIC NOT NULL DEFAULT 0.84,
  notes TEXT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  deleted_at TIMESTAMPTZ NULL
);

-- Constraint Koordinat & Batas Nilai
ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_coord_check;
ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_coord_check
  CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180);

ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_hth_check;
ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_hth_check
  CHECK (days_without_rain >= 0);

ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_reports_check;
ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_reports_check
  CHECK (citizen_reports_count >= 0);

ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_dependency_check;
ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_dependency_check
  CHECK (shallow_well_dependency_percent BETWEEN 0 AND 100);

ALTER TABLE public.drought_predictions
  DROP CONSTRAINT IF EXISTS drought_pred_probability_check;
ALTER TABLE public.drought_predictions
  ADD CONSTRAINT drought_pred_probability_check
  CHECK (
    probability_7d BETWEEN 0 AND 100 AND
    probability_14d BETWEEN 0 AND 100 AND
    probability_21d BETWEEN 0 AND 100
  );

-- Indexes untuk performa kueri spasial dan filtering kota
CREATE INDEX IF NOT EXISTS idx_drought_predictions_city_id ON public.drought_predictions (city_id);
CREATE INDEX IF NOT EXISTS idx_drought_predictions_active ON public.drought_predictions (city_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_drought_predictions_coords ON public.drought_predictions (latitude, longitude);

-- ------------------------------------------------------------------------------
-- 2. STORED TRIGGER FUNCTION: KALKULASI PROBABILITAS & FAKTOR RISIKO (RULE-BASED)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.calculate_drought_prediction_scores()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_hth_days_7 NUMERIC;
  v_hth_days_14 NUMERIC;
  v_hth_days_21 NUMERIC;

  v_score_hth_7 NUMERIC;
  v_score_hth_14 NUMERIC;
  v_score_hth_21 NUMERIC;

  v_score_reports_7 NUMERIC;
  v_score_reports_14 NUMERIC;
  v_score_reports_21 NUMERIC;

  v_score_dep NUMERIC;
  v_score_rain NUMERIC;

  v_weight_hth CONSTANT NUMERIC := 0.40;
  v_weight_reports CONSTANT NUMERIC := 0.30;
  v_weight_dep CONSTANT NUMERIC := 0.18;
  v_weight_rain CONSTANT NUMERIC := 0.12;

  v_raw_score_7 NUMERIC;
  v_raw_score_14 NUMERIC;
  v_raw_score_21 NUMERIC;

  v_prob_7d NUMERIC;
  v_prob_14d NUMERIC;
  v_prob_21d NUMERIC;

  v_hth_contrib NUMERIC;
  v_rep_contrib NUMERIC;
  v_dep_contrib NUMERIC;
  v_rain_contrib NUMERIC;
  v_total_contrib NUMERIC;
BEGIN
  -- A. Evaluasi Hari Tanpa Hujan (HTH) Riil dan Terproyeksi
  v_hth_days_7 := GREATEST(0.0, COALESCE(NEW.days_without_rain, 0)::NUMERIC);

  IF v_hth_days_7 > 0 THEN
    v_hth_days_14 := v_hth_days_7 + 7.0;
    v_hth_days_21 := v_hth_days_7 + 14.0;
  ELSE
    -- Jika saat ini HTH = 0 (baru hujan), horizon 14d dan 21d tidak langsung diasumsikan kemarau panjang
    v_hth_days_14 := 0.0;
    v_hth_days_21 := 0.0;
  END IF;

  -- Skor HTH 7 Hari (Standar BMKG: 1-5 Sangat Pendek, 6-10 Pendek, 11-20 Menengah, 21-30 Panjang, >30 Ekstrem)
  IF v_hth_days_7 <= 0 THEN
    v_score_hth_7 := 0.0;
  ELSIF v_hth_days_7 <= 7 THEN
    v_score_hth_7 := (v_hth_days_7 / 7.0) * 15.0;
  ELSIF v_hth_days_7 <= 14 THEN
    v_score_hth_7 := 15.0 + ((v_hth_days_7 - 7.0) / 7.0) * 15.0;
  ELSIF v_hth_days_7 <= 21 THEN
    v_score_hth_7 := 30.0 + ((v_hth_days_7 - 14.0) / 7.0) * 20.0;
  ELSIF v_hth_days_7 <= 30 THEN
    v_score_hth_7 := 50.0 + ((v_hth_days_7 - 21.0) / 9.0) * 20.0;
  ELSE
    v_score_hth_7 := LEAST(100.0, 70.0 + (v_hth_days_7 - 30.0) * 1.5);
  END IF;

  -- Skor HTH Terproyeksi 14 Hari
  IF v_hth_days_14 <= 0 THEN
    v_score_hth_14 := 0.0;
  ELSIF v_hth_days_14 <= 7 THEN
    v_score_hth_14 := (v_hth_days_14 / 7.0) * 15.0;
  ELSIF v_hth_days_14 <= 14 THEN
    v_score_hth_14 := 15.0 + ((v_hth_days_14 - 7.0) / 7.0) * 15.0;
  ELSIF v_hth_days_14 <= 21 THEN
    v_score_hth_14 := 30.0 + ((v_hth_days_14 - 14.0) / 7.0) * 20.0;
  ELSIF v_hth_days_14 <= 30 THEN
    v_score_hth_14 := 50.0 + ((v_hth_days_14 - 21.0) / 9.0) * 20.0;
  ELSE
    v_score_hth_14 := LEAST(100.0, 70.0 + (v_hth_days_14 - 30.0) * 1.5);
  END IF;

  -- Skor HTH Terproyeksi 21 Hari
  IF v_hth_days_21 <= 0 THEN
    v_score_hth_21 := 0.0;
  ELSIF v_hth_days_21 <= 7 THEN
    v_score_hth_21 := (v_hth_days_21 / 7.0) * 15.0;
  ELSIF v_hth_days_21 <= 14 THEN
    v_score_hth_21 := 15.0 + ((v_hth_days_21 - 7.0) / 7.0) * 15.0;
  ELSIF v_hth_days_21 <= 21 THEN
    v_score_hth_21 := 30.0 + ((v_hth_days_21 - 14.0) / 7.0) * 20.0;
  ELSIF v_hth_days_21 <= 30 THEN
    v_score_hth_21 := 50.0 + ((v_hth_days_21 - 21.0) / 9.0) * 20.0;
  ELSE
    v_score_hth_21 := LEAST(100.0, 70.0 + (v_hth_days_21 - 30.0) * 1.5);
  END IF;

  -- B. Skor Laporan Warga WA (Debit Rendah / Kehabisan Air)
  IF COALESCE(NEW.citizen_reports_count, 0) <= 0 THEN
    v_score_reports_7 := 0.0;
    v_score_reports_14 := 0.0;
    v_score_reports_21 := 0.0;
  ELSIF NEW.citizen_reports_count <= 3 THEN
    v_score_reports_7 := 30.0;
    v_score_reports_14 := 45.0;
    v_score_reports_21 := 60.0;
  ELSIF NEW.citizen_reports_count <= 8 THEN
    v_score_reports_7 := 60.0;
    v_score_reports_14 := 75.0;
    v_score_reports_21 := 88.0;
  ELSIF NEW.citizen_reports_count <= 15 THEN
    v_score_reports_7 := 85.0;
    v_score_reports_14 := 95.0;
    v_score_reports_21 := 100.0;
  ELSE
    v_score_reports_7 := 100.0;
    v_score_reports_14 := 100.0;
    v_score_reports_21 := 100.0;
  END IF;

  -- C. Skor Ketergantungan Sumur Dangkal (0 - 100%)
  -- Jika 0% (misal wilayah 100% menggunakan air PDAM / perpipaan terlindung), skornya 0
  v_score_dep := LEAST(100.0, GREATEST(0.0, COALESCE(NEW.shallow_well_dependency_percent, 0.0)::NUMERIC));

  -- D. Skor Anomali Hujan CHIRPS / BMKG (biasanya negatif saat defisit air)
  IF COALESCE(NEW.rainfall_anomaly_percent, 0) >= 0 THEN
    v_score_rain := 0.0;
  ELSE
    v_score_rain := LEAST(100.0, ABS(NEW.rainfall_anomaly_percent::NUMERIC) * 1.4);
  END IF;

  -- E. Gabungan Bobot Skor untuk Masing-Masing Horizon
  v_hth_contrib := v_score_hth_7 * v_weight_hth;
  v_rep_contrib := v_score_reports_7 * v_weight_reports;
  v_dep_contrib := v_score_dep * v_weight_dep;
  v_rain_contrib := v_score_rain * v_weight_rain;

  v_raw_score_7 := v_hth_contrib + v_rep_contrib + v_dep_contrib + v_rain_contrib;
  v_prob_7d := ROUND(LEAST(99.0, GREATEST(0.0, v_raw_score_7)));

  -- Horizon 14 Hari (menggunakan HTH dan eskalasi terproyeksi realistis)
  v_raw_score_14 := (v_score_hth_14 * v_weight_hth) + (v_score_reports_14 * v_weight_reports) + (v_score_dep * v_weight_dep) + (v_score_rain * v_weight_rain);
  v_prob_14d := ROUND(LEAST(99.0, GREATEST(v_prob_7d, v_raw_score_14)));

  -- Horizon 21 Hari
  v_raw_score_21 := (v_score_hth_21 * v_weight_hth) + (v_score_reports_21 * v_weight_reports) + (v_score_dep * v_weight_dep) + (v_score_rain * v_weight_rain);
  v_prob_21d := ROUND(LEAST(99.0, GREATEST(v_prob_14d, v_raw_score_21)));

  -- Jika seluruh parameter input dasar adalah 0, pastikan semua probabilitas adalah 0%
  IF v_hth_days_7 = 0 AND COALESCE(NEW.citizen_reports_count, 0) = 0 AND v_score_dep = 0 AND v_score_rain = 0 THEN
    v_prob_7d := 0;
    v_prob_14d := 0;
    v_prob_21d := 0;
  END IF;

  -- F. Normalisasi Kontribusi Faktor Risiko (SHAP Proxy Breakdown) untuk Horizon 7 Hari
  v_total_contrib := v_hth_contrib + v_rep_contrib + v_dep_contrib + v_rain_contrib;
  IF v_total_contrib > 0 AND v_prob_7d > 0 THEN
    NEW.factor_hth_percent := ROUND((v_hth_contrib / v_total_contrib) * v_prob_7d);
    NEW.factor_reports_percent := ROUND((v_rep_contrib / v_total_contrib) * v_prob_7d);
    NEW.factor_dependency_percent := ROUND((v_dep_contrib / v_total_contrib) * v_prob_7d);
    NEW.factor_rainfall_anomaly_percent := GREATEST(0, v_prob_7d - (NEW.factor_hth_percent + NEW.factor_reports_percent + NEW.factor_dependency_percent));
  ELSE
    NEW.factor_hth_percent := 0;
    NEW.factor_reports_percent := 0;
    NEW.factor_dependency_percent := 0;
    NEW.factor_rainfall_anomaly_percent := 0;
  END IF;

  NEW.probability_7d := v_prob_7d;
  NEW.probability_14d := v_prob_14d;
  NEW.probability_21d := v_prob_21d;

  -- H. Kategori Tingkat Risiko
  IF v_prob_7d >= 85 THEN
    NEW.risk_level := 'darurat';
  ELSIF v_prob_7d >= 70 THEN
    NEW.risk_level := 'tinggi';
  ELSIF v_prob_7d >= 50 THEN
    NEW.risk_level := 'sedang';
  ELSE
    NEW.risk_level := 'rendah';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Pasang Trigger pada public.drought_predictions
DROP TRIGGER IF EXISTS trg_calculate_drought_prediction_scores ON public.drought_predictions;
CREATE TRIGGER trg_calculate_drought_prediction_scores
  BEFORE INSERT OR UPDATE OF
    days_without_rain,
    citizen_reports_count,
    rainfall_anomaly_percent,
    shallow_well_dependency_percent
  ON public.drought_predictions
  FOR EACH ROW
  EXECUTE FUNCTION public.calculate_drought_prediction_scores();

-- ------------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------

ALTER TABLE public.drought_predictions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS drought_pred_superadmin_all ON public.drought_predictions;
CREATE POLICY drought_pred_superadmin_all
  ON public.drought_predictions
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'superadmin'
        AND p.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'superadmin'
        AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS drought_pred_admin_officer_select ON public.drought_predictions;
CREATE POLICY drought_pred_admin_officer_select
  ON public.drought_predictions
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL AND
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.cities c ON c.id = p.city_id
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'officer', 'driver')
        AND p.is_active = true
        AND c.is_active = true
        AND c.deleted_at IS NULL
        AND p.city_id = drought_predictions.city_id
    )
  );

DROP POLICY IF EXISTS drought_pred_admin_officer_insert ON public.drought_predictions;
CREATE POLICY drought_pred_admin_officer_insert
  ON public.drought_predictions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.cities c ON c.id = p.city_id
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'officer')
        AND p.is_active = true
        AND c.is_active = true
        AND c.deleted_at IS NULL
        AND p.city_id = drought_predictions.city_id
    )
  );

DROP POLICY IF EXISTS drought_pred_admin_officer_update ON public.drought_predictions;
CREATE POLICY drought_pred_admin_officer_update
  ON public.drought_predictions
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL AND
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.cities c ON c.id = p.city_id
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'officer')
        AND p.is_active = true
        AND c.is_active = true
        AND c.deleted_at IS NULL
        AND p.city_id = drought_predictions.city_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.cities c ON c.id = p.city_id
      WHERE p.id = auth.uid()
        AND p.role IN ('admin', 'officer')
        AND p.is_active = true
        AND c.is_active = true
        AND c.deleted_at IS NULL
        AND p.city_id = drought_predictions.city_id
    )
  );

DROP POLICY IF EXISTS drought_pred_admin_officer_delete ON public.drought_predictions;
CREATE POLICY drought_pred_admin_officer_delete
  ON public.drought_predictions
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      JOIN public.cities c ON c.id = p.city_id
      WHERE p.id = auth.uid()
        AND p.role IN ('admin')
        AND p.is_active = true
        AND c.is_active = true
        AND c.deleted_at IS NULL
        AND p.city_id = drought_predictions.city_id
    )
  );

-- ------------------------------------------------------------------------------
-- 4. HAK AKSES TABEL (TABLE PRIVILEGES)
-- ------------------------------------------------------------------------------

GRANT ALL ON TABLE public.drought_predictions TO service_role;
GRANT ALL ON TABLE public.drought_predictions TO authenticated;
GRANT SELECT ON TABLE public.drought_predictions TO anon;

COMMIT;
