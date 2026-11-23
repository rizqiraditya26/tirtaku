-- Migrasi: Memperbolehkan sumber air berstatus 'normal' dan 'aman' untuk distribusi air bersih
-- Sesuai dengan spesifikasi task.md §3.3:
-- "Sumber yang dipakai distribusi aktif harus berstatus aman atau normal dan tidak berstatus kritis."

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
    -- Mengizinkan sumber air dengan status 'aman' maupun 'normal'
    IF v_new_active AND v_related_source_status NOT IN ('aman', 'normal') THEN
      RAISE EXCEPTION 'Distribusi ditolak: hanya sumber air dengan status aman atau normal yang boleh digunakan.';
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

-- Perbarui juga trigger proteksi perubahan status sumber air selama ada distribusi aktif
CREATE OR REPLACE FUNCTION public.protect_active_water_source_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status NOT IN ('aman', 'normal')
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
