-- ==============================================================================
-- MIGRASI DATABASE TIRTAKu: PERBAIKAN PERHITUNGAN PREDIKSI KEKERINGAN & SKOR 0
-- File: 20261123_fix_drought_prediction_scores_and_zero_values.sql
--
-- Ringkasan Perbaikan:
-- 1. Mengubah DEFAULT shallow_well_dependency_percent dari 50 menjadi 0.
-- 2. Memperbaiki fungsi calculate_drought_prediction_scores():
--    - Jika HTH = 0, skor HTH adalah 0 (tidak lagi menyumbang risiko palsu +4%).
--    - Jika ketergantungan sumur = 0 (misal 100% PDAM), skor ketergantungan adalah 0.
--    - Jika semua indikator 0, probabilitas 7d, 14d, 21d adalah 0% dan faktor risiko 0%.
--    - Proyeksi Horizon 14d (+7 hari) dan 21d (+14 hari) menggunakan kalkulasi ilmiah
--      pertambahan hari kering (bukan lonjakan flat +25%/+30% dari kuota 100).
--      Sehingga wilayah aman (HTH 4 hari, PDAM 100%) naik bertahap secara wajar
--      (misal: 4% -> 9% -> 17%), TIDAK melonjak sampai 50% apalagi mentok 100%.
-- 3. Memperbarui seluruh data yang ada agar dikalkulasi ulang dengan formula baru.
-- ==============================================================================

BEGIN;

-- 1. Ubah DEFAULT shallow_well_dependency_percent menjadi 0 (bukan 50)
ALTER TABLE public.drought_predictions
  ALTER COLUMN shallow_well_dependency_percent SET DEFAULT 0;

-- 2. Perbarui Fungsi Trigger Kalkulasi Skor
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

  -- G. Kategori Tingkat Risiko (berdasarkan 7 hari)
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

-- 3. Trigger ulang kalkulasi data yang ada
UPDATE public.drought_predictions
SET updated_at = now()
WHERE deleted_at IS NULL;

COMMIT;
