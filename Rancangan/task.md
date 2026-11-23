# TIRTAKu — `task.md`

**Dokumen kerja implementasi prototipe non-AI**  
**Baseline database:** migrasi inti `20261120_TIRTAKu_MIGRATION_FINAL_AUDIT(2).sql`, migrasi soft delete kota `20261121_superadmin_city_soft_delete(3).sql`, migrasi pengukuran manual `20261122_water_source_manual_measurements_v3.sql`, dan migrasi penyempurnaan `20261122_water_source_measurement_improvements.sql`  
**Cakupan awal:** Kota Semarang  
**Versi dokumen:** 2.2 — 22 November 2026

---

## 1. Instruksi utama untuk Antigravity

Bangun dan lanjutkan prototipe website TIRTAKu berdasarkan panduan rancangan versi 2.2 dan `design.md` yang menyertai dokumen ini. Website harus benar-benar terhubung ke Supabase dan menggunakan sembilan tabel aplikasi yang sudah tersedia. Fokus hanya pada fitur operasional non-AI, termasuk pengukuran sumber air secara manual.

**Aturan yang tidak boleh dilanggar:**

1. Mulai dengan memeriksa repository, package, route, komponen, konfigurasi Supabase, dan environment variable yang sudah ada. Jangan membuat ulang project atau menimpa implementasi yang masih berfungsi.
2. Jangan mengubah schema, menjalankan SQL, membuat migration, menghapus tabel/policy/trigger, atau mengubah data Supabase. Database sudah dimigrasikan. Jika implementasi membutuhkan schema baru, berhenti dan laporkan kebutuhan tersebut terlebih dahulu.
3. Jangan membuat data dummy atau seed otomatis di database. Gunakan data yang sudah ada. Data uji hanya boleh dibuat secara eksplisit di lingkungan development/staging dan harus diberi label yang jelas serta tidak dikirim ke production.
4. Jangan mengasumsikan tabel `regions`, `citizen_reports`, `drivers`, `distribution_requests`, `distribution_logs`, `notifications`, atau `audit_logs` tersedia. Tabel `water_source_measurement_configs`, `water_source_readings`, dan `water_source_status_history` SUDAH tersedia setelah migrasi 22 November 2026.
5. Jangan menambahkan fitur AI, prediksi kekeringan, rekomendasi rute otomatis, integrasi sensor/perangkat IoT, simulasi sensor, MQTT, ESP32, GPS tracking, atau integrasi WhatsApp otomatis. Pengukuran sumber air pada prototipe dilakukan dengan input manual.
6. Semua pembatasan role dan kota harus diperiksa di server. RLS tetap aktif sebagai pertahanan database. Menyembunyikan menu di frontend saja bukan keamanan.
7. Jangan pernah mengirim `SUPABASE_SECRET_KEY`/service-role key ke browser, komponen client, URL, log, atau repository. Operasi Admin Auth dan pembuatan profil dilakukan dari server saja.
8. Jangan menggunakan `service_role` untuk query rutin pengguna. Gunakan Supabase client berbasis sesi pengguna untuk baca/tulis operasional agar RLS diterapkan.
9. Jangan menghapus distribusi. Status terminal `selesai` dan `dibatalkan` tidak boleh dibuka kembali. Akun dan kota dinonaktifkan, bukan dihapus dari UI.
10. Kerjakan satu tahap sampai selesai, jalankan pemeriksaan, laporkan file yang berubah dan hasil pengujian, lalu tunggu instruksi untuk tahap berikutnya. Jangan mengerjakan semua tahap sekaligus.

## 2. Konteks produk dan batas prototipe

TIRTAKu adalah platform operasional BPBD untuk memantau data sumber air, menerima pencatatan laporan kekeringan/kebutuhan air dari WhatsApp secara manual oleh petugas, mengelola armada, dan mencatat penugasan serta realisasi distribusi.

### Fitur yang dibangun sekarang

- Login, logout, pemulihan password, dan profil pengguna.
- Role `superadmin`, `admin`, `officer`, `driver`.
- Dashboard nasional untuk superadmin dan dashboard operasional kota untuk admin/officer.
- Manajemen kota oleh superadmin.
- Manajemen akun melalui `profiles` dan Supabase Auth.
- CRUD sumber air dan perubahan status verifikasi.
- Input manual laporan WhatsApp ke `drought_reports`, daftar, detail, dan perubahan status/severity.
- Manajemen armada melalui `fleets`.
- Penjadwalan distribusi dan pembaruan progres oleh driver.
- Peta dan ringkasan/grafik yang bersumber dari kolom yang benar-benar ada.
- Antarmuka driver mobile-first.

### Tidak termasuk dalam prototipe ini

- AI/prediksi/optimasi rute.
- Webhook atau pengiriman/penerimaan WhatsApp otomatis.
- Login/portal/form masyarakat.
- Data wilayah kecamatan/kelurahan/RW bertingkat.
- Integrasi sensor, pembacaan sensor, sensor real-time, simulasi sensor, MQTT, atau ESP32.
- Riwayat perubahan status laporan/distribusi terpisah. Riwayat perubahan status operasional sumber air dan riwayat pengukuran tersedia melalui tabel baru.
- Lampiran foto atau bukti distribusi melalui Storage.
- Permintaan distribusi sebagai entitas terpisah.
- Notifikasi internal dan audit log terpisah.
- Pelacakan GPS armada.

## 3. Baseline schema — wajib diikuti

Database yang tersedia memiliki sembilan tabel aplikasi: enam tabel inti (`cities`, `profiles`, `water_sources`, `drought_reports`, `fleets`, `distributions`) dan tiga tabel pengukuran sumber air (`water_source_measurement_configs`, `water_source_readings`, `water_source_status_history`). Profil login terhubung ke `auth.users` melalui `profiles.id`.

### 3.1 `cities`

| Kolom | Kegunaan / aturan |
|---|---|
| `id` | UUID primary key. |
| `name` | Nama kota/kabupaten (wajib diisi). |
| `province` | Nama provinsi (wajib diisi / NOT NULL). |
| `latitude`, `longitude` | Boleh keduanya `NULL`; jika terisi harus berpasangan dan dalam rentang koordinat. |
| `is_active` | Status operasional kota (`true` = beroperasi, `false` = ditangguhkan/nonaktif). |
| `deleted_at` | Waktu soft delete (`TIMESTAMPTZ NULL`). `NULL` = belum dihapus, `NOT NULL` = terhapus. |
| `created_at`, `updated_at` | Metadata otomatis; jangan diubah oleh form. |

Aturan Matriks Status Kota:
- **Aktif**: `is_active = true` DAN `deleted_at IS NULL`. Kota dapat dipilih dan operasional berjalan.
- **Nonaktif**: `is_active = false` DAN `deleted_at IS NULL`. Kota ditangguhkan sementara; akun operasional terkunci, data operasional baru tidak dapat dibuat.
- **Terhapus (Soft Delete)**: `is_active = false` DAN `deleted_at IS NOT NULL`. Kota disembunyikan dari daftar normal dan dropdown operasional. Tidak ada penghapusan fisik (`DELETE`).
- **Kombinasi Dilarang**: `is_active = true` DAN `deleted_at IS NOT NULL` dicegah oleh check constraint database `chk_cities_deleted_status`.

### 3.2 `profiles`

| Kolom | Kegunaan / aturan |
|---|---|
| `id` | UUID PK sekaligus FK ke `auth.users.id`. |
| `full_name` | Nama pengguna. |
| `phone` | Nomor kontak, nullable. |
| `role` | Check: `superadmin`, `admin`, `officer`, `driver`. Bukan enum yang dibuat migration. |
| `city_id` | FK `cities.id`; `NULL` khusus superadmin, wajib terisi untuk role lain. |
| `is_active` | Status akun; pengguna tidak boleh mengubah status dirinya sendiri. |
| `created_by` | FK ke `profiles.id`, `ON DELETE RESTRICT`, immutable setelah INSERT. |
| `created_at`, `updated_at` | Metadata otomatis. |

Hanya boleh ada satu profil `superadmin`. Superadmin harus aktif dan `city_id = NULL`. Role lain wajib memiliki `city_id`.

### 3.3 `water_sources` (Bak Penampungan / Reservoir Air Bersih)

Seluruh titik pasokan air bersih untuk pengisian truk tangki bantuan diseragamkan sebagai fasilitas **Bak Penampungan / Reservoir Air Bersih** (stasiun pengisian / hidran PDAM Tirta Moedal). Kolom `type` lama dihapus dan digantikan oleh `raw_water_source` untuk mencatat asal air baku hasil olahan.

Kolom: `id`, `city_id`, `name`, `raw_water_source`, `status`, `verification_status`, `deleted_at`, `capacity_liter`, `current_volume_liter`, `latitude`, `longitude`, `address`, `created_at`, `updated_at`.

Aturan:
- Fasilitas Fisik: Seluruh sumber air adalah **Bak Reservoir / Bak Penampungan Air Bersih**.
- `raw_water_source` (Asal Air Baku): `air_permukaan` (Sungai Kaligarang/Klambu olahan IPA PDAM), `mata_air` (Mata Air Alami Pegunungan), `sumur_bor` (Air Tanah Dalam / Sumur Artetis PDAM), `lainnya` (Pasokan Lainnya).
- `capacity_liter`: Wajib diisi pada form/API, bernilai positif dan finite (kapasitas wadah tampung reservoir).
- `current_volume_liter`: Volume air yang sedang tertampung di bak (nullable/diperbarui otomatis oleh trigger untuk pembacaan parameter volume).
- `status`: Kondisi fisik/ketersediaan terpadu sumber air: `belum_diketahui`, `normal`, `waspada`, `kritis`, `aman`. Sumber baru dimulai dengan `belum_diketahui` (atau `normal` jika ada input awal).
- `verification_status`: Status administratif verifikasi petugas lapangan: `menunggu_verifikasi` atau `terverifikasi`.
- Setiap kali kondisi fisik (`status`) berubah akibat hasil pengukuran baru atau perubahan data, trigger database secara otomatis mengembalikan `verification_status = 'menunggu_verifikasi'`.
- Tombol aksi verifikasi langsung: Jika `menunggu_verifikasi`, petugas dapat menekan "Verifikasi" (`terverifikasi`). Jika `terverifikasi`, petugas dapat menekan "Batalkan Verifikasi" (`menunggu_verifikasi`).
- `deleted_at`: Soft delete timestamp (nullable). Sumber air tidak dapat dihapus secara fisik (hard delete dicegah oleh trigger). Admin/Officer hanya melihat data aktif (`deleted_at IS NULL`). Hanya Superadmin yang dapat melihat data terhapus dan melakukan pemulihan (*restore*).
- Sumber air tidak dapat dihapus (soft delete) bila masih memiliki distribusi aktif berstatus `dijadwalkan` atau `proses`.
- Sumber yang dipakai distribusi aktif harus berstatus `aman` atau `normal` dan tidak berstatus `kritis`. Status sumber tidak dapat diubah ke `kritis` selama masih dipakai distribusi aktif.

### 3.4 `drought_reports`

Kolom: `id`, `city_id`, `reporter_name`, `reporter_phone`, `severity`, `status`, `description`, `latitude`, `longitude`, `address`, `created_at`, `updated_at`.

Aturan:
- `severity`: `rendah`, `sedang`, `tinggi`, `darurat`.
- `status`: `menunggu`, `diverifikasi`, `ditangani`, `selesai`.
- Catatan laporan WhatsApp dimasukkan secara manual oleh petugas ke tabel ini.
- Tidak ada kolom `channel`, `category`, `priority`, `region_id`, `received_at`, lampiran, atau riwayat status pada schema saat ini. Jangan membuat form yang menganggap nilai tersebut tersimpan.
- Koordinat boleh kosong berpasangan; jika terisi harus valid.

### 3.5 `fleets`

Kolom: `id`, `city_id`, `plate_number` (Kode / Nomor Polisi Truk), `owner_institution` (Lembaga Pemilik), `capacity_liter` (Kapasitas Tangki Air), `base_location` (Lokasi Pangkalan), `fuel_capacity_liter` (Kapasitas BBM), `current_fuel_liter` (BBM Tersedia), `fuel_consumption_per_km` (Konsumsi BBM per km), `status`, `deleted_at`, `created_at`, `updated_at`.

Aturan:
- `capacity_liter` wajib positif dan finite; tidak ada nilai kapasitas asumsi/default.
- `owner_institution` input teks (contoh: BPBD, PDAM, Dinas Sosial).
- `base_location` input teks lokasi pangkalan/pos armada.
- `fuel_capacity_liter` kapasitas tangki BBM armada (liter, wajib diisi pada formulir/API, harus > 0).
- `current_fuel_liter` BBM yang tersedia / sisa BBM saat ini (liter, wajib diisi pada formulir/API, >= 0 dan kapasitas BBM > sisa BBM).
- `fuel_consumption_per_km` estimasi konsumsi BBM armada per kilometer (liter/km, wajib diisi pada formulir/API, > 0).
- `status`: `tersedia`, `bertugas`, `pemeliharaan`.
- `deleted_at` timestamp soft delete (nullable). Data armada tidak dihapus secara fisik (hard delete dicegah oleh trigger). Admin/Officer hanya melihat data aktif (`deleted_at IS NULL`). Hanya Superadmin yang berwenang melihat data terhapus dan melakukan pemulihan (*restore* melalui RPC `public.restore_fleet`).
- Soft delete dilarang jika armada sedang dalam jadwal penugasan distribusi aktif (`dijadwalkan` atau `proses`).
- Tidak ada kolom `driver_id`, `vehicle_code`, `notes`, atau relasi sopir permanen pada tabel ini. Sopir ditautkan ke armada secara fleksibel melalui `distributions.driver_id` dan `distributions.fleet_id`.

### 3.6 `distributions`

Kolom: `id`, `city_id`, `target_name`, `target_address`, `volume_liter`, `actual_volume_liter`, `status`, `latitude`, `longitude`, `scheduled_date`, `driver_id`, `fleet_id`, `water_source_id`, `report_id`, `notes`, `distributed_at`, `created_by`, `created_at`, `updated_at`.

Aturan:
- `volume_liter` wajib positif dan finite.
- `actual_volume_liter` nullable selama belum selesai; jika diisi harus positif dan finite. Wajib ada sebelum status `selesai`.
- `status`: `dijadwalkan`, `proses`, `selesai`, `dibatalkan`.
- `distributed_at` diatur database ketika status menjadi `selesai`; jangan diisi dari form.
- `created_by`, `id`, dan `created_at` immutable.
- Tidak ada `request_id`, `scheduled_at`, `started_at`, `completed_at`, status log, atau evidence path pada schema saat ini.
- Distribusi tidak dapat dihapus. `selesai` dan `dibatalkan` adalah status terminal.
- Satu driver dan satu armada maksimal memiliki satu distribusi aktif (`dijadwalkan`/`proses`) pada satu waktu.
- Untuk distribusi aktif: driver harus role `driver`, aktif, dan satu kota; armada harus satu kota dan tersedia saat penugasan/aktivasi; sumber air harus satu kota dan status `aman`; laporan yang ditautkan harus satu kota.

### 3.7 `water_source_measurement_configs` (Konfigurasi Pengukuran Bak Reservoir)

Kolom aktual: `id`, `water_source_id`, `parameter`, `unit`, `threshold_direction`, `warning_threshold`, `critical_threshold`, `is_active`, `created_at`, `updated_at`.

Aturan:
- FK `water_source_id` mengacu ke `water_sources`; konfigurasi terikat pada satu sumber air (bak penampungan).
- Unique `(water_source_id, parameter)`: satu sumber hanya memiliki satu konfigurasi untuk setiap parameter.
- Parameter (diselaraskan untuk bak penampungan): `water_level` (Tinggi Muka Air - TMA) dan `volume` (Volume Air Tersedia).
- Satuan: `water_level` menggunakan `cm` atau `m`; `volume` menggunakan `liter`.
- Arah threshold: Seluruh parameter bak reservoir menggunakan `lower_is_worse` (nilai semakin kecil mengindikasikan air surut/kritis).
- Nilai threshold harus finite dan non-negatif. `warning_threshold` dan `critical_threshold` harus sama-sama NULL atau sama-sama terisi, dengan urutan `warning_threshold > critical_threshold`.
- Kompatibilitas Sensor IoT: Format parameter `water_level` ini kompatibel langsung dengan sensor ultrasonik tahan air (waterproof ultrasonic sensor JSN-SR04T) yang dipasang menghadap ke bawah dari bibir/tutup bak reservoir.
- Satu sumber air dapat memiliki konfigurasi parameter aktif TMA dan/atau Volume.
- Perubahan parameter, unit, atau arah threshold dibatasi jika sudah ada pembacaan terkait. Ikuti penolakan database, jangan mengakalinya.

### 3.8 `water_source_readings`

Kolom aktual: `id`, `water_source_id`, `measurement_config_id`, `measured_value`, `availability_condition`, `measured_at`, `recorded_by`, `notes`, `created_at`.

Aturan:
- Seluruh data pengukuran prototipe dimasukkan manual oleh Superadmin/Admin/Officer; tidak ada sensor atau simulasi sensor.
- `measured_value` harus finite dan non-negatif.
- `availability_condition` dihitung otomatis oleh trigger database berdasarkan konfigurasi aktif dan threshold ketika INSERT. Nilainya: `belum_diketahui`, `normal`, `waspada`, `kritis`.
- `recorded_by` ditentukan dari actor terautentikasi di server, bukan input browser.
- Pembacaan bersifat immutable: tidak boleh UPDATE atau DELETE. Koreksi dilakukan dengan pembacaan baru dan catatan koreksi.
- Untuk parameter `volume`, trigger memperbarui `water_sources.current_volume_liter` berdasarkan pembacaan terbaru; pembacaan lama tidak boleh menimpa nilai yang lebih baru.
- FK historis menggunakan aturan RESTRICT; jangan menghapus konfigurasi/sumber yang masih memiliki pembacaan jika database menolak.

### 3.9 `water_source_status_history`

Kolom aktual: `id`, `water_source_id`, `old_status`, `new_status`, `changed_by`, `change_note`, `changed_at`.

Aturan:
- Menyimpan riwayat perubahan **status operasional** sumber air, bukan kondisi pengukuran.
- Riwayat dibuat oleh trigger ketika `water_sources.status` berubah.
- `change_note` wajib diisi untuk perubahan status yang dilakukan pengguna terautentikasi melalui aplikasi.
- Gunakan RPC `change_water_source_operational_status(p_water_source_id UUID, p_new_status TEXT, p_change_note TEXT)` untuk mengubah status operasional dari aplikasi.
- RPC memvalidasi actor, role, cakupan kota, status tujuan, dan alasan perubahan. Hak EXECUTE diberikan kepada role `authenticated`; jangan memanggil RPC dengan service role dari browser.
- Status operasional tetap `menunggu_verifikasi`, `aman`, `waspada`, `kritis`. Jangan otomatis mengubah status ini berdasarkan kondisi pembacaan.

### 3.10 View ringkasan kondisi

View `water_source_availability_summary` menyediakan ringkasan kondisi pengukuran per sumber air, dengan `security_invoker=true`. Gunakan view ini untuk membaca `active_parameter_count`, `measured_parameter_count`, `latest_measured_at`, dan `overall_condition`. View menghitung kondisi berdasarkan pembacaan terbaru dari setiap konfigurasi parameter aktif:
- Tidak ada pembacaan untuk semua parameter aktif → `belum_diketahui`.
- Ada minimal satu `kritis` → `kritis`.
- Tidak ada `kritis`, tetapi ada minimal satu `waspada` → `waspada`.
- Pembacaan terbaru yang tersedia seluruhnya `normal` → `normal`.

Kondisi pengukuran tidak sama dengan status operasional sumber air.

### 3.11 Relasi dan aksi penghapusan

| Relasi | Aturan FK |
|---|---|
| `profiles.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `profiles.created_by` → `profiles.id` | `ON DELETE RESTRICT` |
| `water_sources.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `drought_reports.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `fleets.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `distributions.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `distributions.driver_id` → `profiles.id` | `ON DELETE RESTRICT` |
| `distributions.fleet_id` → `fleets.id` | `ON DELETE RESTRICT` |
| `distributions.created_by` → `profiles.id` | `ON DELETE RESTRICT` |
| `distributions.water_source_id` → `water_sources.id` | `ON DELETE SET NULL` |
| `distributions.report_id` → `drought_reports.id` | `ON DELETE SET NULL` |
| `drought_predictions.city_id` → `cities.id` | `ON DELETE RESTRICT` |
| `drought_predictions.created_by` → `profiles.id` | `ON DELETE SET NULL` |

`cities` tidak dapat dihapus fisik. Penghapusan kota menggunakan mekanisme **Soft Delete** (`is_active = false` dan `deleted_at = now()`). Kota tidak dapat dinonaktifkan atau dihapus (soft delete) bila masih memiliki distribusi aktif berstatus `dijadwalkan` atau `proses`. Pemulihan kota terhapus mengembalikan `deleted_at = NULL` dan `is_active = false` (masuk ke kategori Nonaktif; pengaktifan kembali dilakukan secara terpisah). Pengeditan kota terhapus dicegah sebelum dipulihkan. Distribusi tidak dapat dihapus fisik. Penghapusan sumber air/laporan dapat mengosongkan FK pada distribusi, tetapi catatan distribusinya tetap ada. Akun dinonaktifkan melalui `is_active`, bukan tombol hapus. Riwayat data operasional historis pada kota terhapus tetap tersimpan utuh dan tidak dipindahkan ke kota lain.

### 3.12 `drought_predictions` (Prediksi Risiko Kekeringan — Rule-Based Proxy)

Tabel ini menyimpan parameter wilayah/kelurahan dan hasil kalkulasi peluang kekeringan (kehabisan air bersih) untuk horizon 7, 14, dan 21 hari dengan estimasi kontribusi faktor risiko (Explainable AI / SHAP breakdown).

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | UUID PK | Default `gen_random_uuid()`. |
| `city_id` | UUID FK | Merujuk ke `cities.id`, `ON DELETE RESTRICT`. |
| `village_name` | TEXT | Nama kelurahan/desa (misal: "Kel. Pongangan, Gunungpati"). |
| `district_name` | TEXT | Nama kecamatan (misal: "Gunungpati"). |
| `water_source_dependency` | TEXT | Jenis ketergantungan sumber air (misal: "Sumur Gali & Mata Air (68%)"). |
| `latitude`, `longitude` | NUMERIC | Koordinat spasial wilayah kelurahan. |
| `days_without_rain` | INT | Hari Tanpa Hujan (HTH), default `0`. |
| `citizen_reports_count` | INT | Jumlah laporan warga via WhatsApp debit kecil, default `0`. |
| `rainfall_anomaly_percent` | NUMERIC | Anomali curah hujan satelit CHIRPS / BMKG (%), default `0`. |
| `shallow_well_dependency_percent` | NUMERIC | Persentase ketergantungan sumur dangkal / non-PDAM (0-100%), default `0`. Diisi 0 jika warga 100% menggunakan air PDAM / perpipaan. |
| `probability_7d` | NUMERIC | Peluang kehabisan air horizon 7 hari (0-100%), dikalkulasi trigger. |
| `probability_14d` | NUMERIC | Peluang kehabisan air horizon 14 hari (0-100%), dikalkulasi trigger. |
| `probability_21d` | NUMERIC | Peluang kehabisan air horizon 21 hari (0-100%), dikalkulasi trigger. |
| `factor_hth_percent` | NUMERIC | Kontribusi SHAP HTH ke peluang total. |
| `factor_reports_percent` | NUMERIC | Kontribusi SHAP laporan warga ke peluang total. |
| `factor_dependency_percent` | NUMERIC | Kontribusi SHAP ketergantungan sumur. |
| `factor_rainfall_anomaly_percent` | NUMERIC | Kontribusi SHAP anomali hujan satelit. |
| `risk_level` | TEXT | Check: `'rendah'`, `'sedang'`, `'tinggi'`, `'darurat'`. |
| `model_name` | TEXT | Nama model: `'LightGBM v2.4 (Rule-Based Proxy)'`. |
| `pr_auc` | NUMERIC | PR-AUC model: `0.84`. |
| `notes` | TEXT | Catatan validasi tambahan. |
| `created_by` | UUID FK | Merujuk ke `profiles.id`. |
| `created_at`, `updated_at` | TIMESTAMPTZ | Metadata otomatis. |
| `deleted_at` | TIMESTAMPTZ NULL | Kolom soft delete. |

Kalkulasi otomatis dilakukan oleh stored trigger function `calculate_drought_prediction_scores()` pada event `BEFORE INSERT OR UPDATE`.

## 4. Role dan akses aplikasi

| Fitur/data | Superadmin | Admin | Officer | Driver |
|---|---|---|---|---|
| Dashboard | Nasional | Kota sendiri | Kota sendiri | Tugas sendiri |
| Konfigurasi parameter pengukuran | Lihat/CRUD/aktif-nonaktif lintas kota | Lihat/CRUD/aktif-nonaktif kota sendiri | Lihat/CRUD/aktif-nonaktif kota sendiri | Tidak ada akses |
| Pembacaan pengukuran manual | Lihat/tambah lintas kota | Lihat/tambah kota sendiri | Lihat/tambah kota sendiri | Tidak ada akses |
| Ringkasan kondisi pengukuran | Lintas kota | Kota sendiri | Kota sendiri | Tidak ada akses |
| Riwayat pembacaan | Lintas kota | Kota sendiri | Kota sendiri | Tidak ada akses |
| Riwayat perubahan status operasional | Lintas kota | Kota sendiri | Kota sendiri | Tidak ada akses |
| Kota | Lihat/tambah/ubah | Lihat kota aktif | Lihat kota aktif | Lihat kota aktif |
| Profil pengguna | Lihat semua; kelola selain superadmin | Pengguna kota sendiri (lihat sesama admin, officer, driver; kelola officer/driver) | Profil sendiri; baca driver kota sendiri | Profil sendiri |
| Membuat akun | Admin/officer/driver via server | Officer/driver kota sendiri via server | Tidak | Tidak |
| Sumber air | Lintas kota | Baca/tambah/ubah/hapus kota sendiri | Baca/tambah/ubah kota sendiri | Tidak ada halaman/aksi aplikasi |
| Laporan | Lintas kota | Baca/tambah/ubah/hapus kota sendiri | Baca/tambah/ubah kota sendiri | Tidak ada halaman/aksi aplikasi |
| Armada | Lintas kota; semua aksi sesuai policy | Baca/tambah/ubah/hapus kota sendiri | Baca/ubah kota sendiri | Tampilkan hanya informasi armada pada tugas; update status armada hanya dalam alur tugasnya |
| Distribusi | Lintas kota; semua aksi sesuai policy | Baca/tambah/ubah kota sendiri | Baca/tambah/ubah kota sendiri | Baca/ubah tugas miliknya saja |

Catatan keamanan penting:
- `authenticated` tidak mendapat hak `INSERT` atau `DELETE` pada `profiles`. Pembuatan akun membutuhkan Supabase Auth Admin API dan operasi insert `profiles` dari server memakai secret key. Server harus memvalidasi actor, target role, dan `city_id` sebelum menggunakan service role.
- Admin hanya boleh membuat `officer`/`driver` di kota sendiri. `city_id` ditetapkan server dari profil admin, bukan dari request browser.
- Superadmin hanya satu dan tidak dapat dinonaktifkan atau dihapus melalui mekanisme aplikasi.
- Trigger database mencegah self-escalation, mutasi role/kota/status sendiri, perubahan `created_by`, dan perubahan role oleh non-superadmin.
- RLS `drought_reports_select` dan `fleets_select` memberikan pembacaan pada pengguna aktif dalam kota; UI driver tetap tidak menampilkan menu laporan/armada. Jangan mengklaim bahwa RLS database menolak SELECT driver untuk dua tabel tersebut. Jika pembatasan database yang lebih ketat dibutuhkan, ajukan perubahan policy terpisah dan jangan ubah diam-diam.
- `profiles` tidak memiliki policy/GRANT INSERT untuk `authenticated`; operasi pembuatan akun harus memakai server-only service role dengan pemeriksaan server yang ketat.

## 5. Halaman dan navigasi

### Umum

- `/login`
- `/forgot-password`
- `/reset-password`
- `/profile`

### Superadmin

- `/superadmin/dashboard` — ringkasan nasional, total kota, pengguna dan data operasional lintas kota.
- `/superadmin/cities` — daftar, tambah, ubah dan aktif/nonaktif kota. Tidak ada delete.
- `/superadmin/users` — kelola profil admin/officer/driver lintas kota; buat Auth user dan profile melalui server. Jangan sediakan pembuatan superadmin kedua.
- Modul `/water-sources`, `/reports`, `/fleets`, `/distributions`, `/map` tersedia dalam cakupan nasional. Superadmin dapat memilih kota aktif sebagai filter/konteks tulis; server memvalidasi kota pilihan. Hak akses lintas kota sesuai policy RLS superadmin.

### Admin dan Officer

- `/dashboard` — ringkasan operasional untuk kota akun.
- `/users` — hanya admin; kelola officer/driver di kota sendiri.
- `/water-sources` — daftar sumber air dengan filter tipe, status, verifikasi, dan tombol aksi cepat (detail, edit, catat pengukuran).
- `/water-sources/new` — tambah sumber air dengan input parameter dinamis sesuai tipe sumber (tanpa input volume generik).
- `/water-sources/[id]` — detail sumber air murni read-only: info dasar, peta, ringkasan kondisi, riwayat pembacaan, riwayat verifikasi, serta tombol aksi verifikasi/batalkan verifikasi.
- `/water-sources/[id]/edit` — edit sumber air sekaligus pemusatan konfigurasi parameter pengukuran & threshold.
- `/water-sources/[id]/measurements/new` — halaman khusus pencatatan pengukuran manual baru.
- `/reports`, `/reports/new`, `/reports/[id]` — pencatatan manual WhatsApp dan laporan kekeringan.
- `/fleets`, `/fleets/new`, `/fleets/[id]` — armada. Tambah/hapus admin; ubah admin/officer.
- `/distributions`, `/distributions/new`, `/distributions/[id]` — penugasan dan pemantauan distribusi.
- `/map` — marker dari data yang memiliki koordinat.

### Driver

- `/driver/tasks` — hanya penugasan miliknya.
- `/driver/tasks/[id]` — tujuan, sumber, armada, jadwal, volume rencana, catatan, dan progres.

Jangan membuat halaman `/regions`, `/distribution-requests`, `/notifications`, `/audit-logs`, `/drivers` sebagai entitas terpisah, atau portal masyarakat pada tahap ini.

## 6. Tahapan implementasi — kerjakan berurutan

Setiap tahap adalah unit kerja tersendiri. Jangan lanjut ke tahap berikutnya sebelum tahap aktif selesai dan hasilnya dilaporkan.

### Tahap 0 — Audit repository tanpa mengubah kode

- [ ] Inventarisasi Next.js/React/TypeScript/Tailwind dan versi package.
- [ ] Periksa struktur `app/`, `components/`, `lib/`, `services/`, `types/`.
- [ ] Periksa konfigurasi Supabase client/server dan `proxy.ts`/middleware yang sudah ada.
- [ ] Periksa nama environment variable yang dipakai; tampilkan hanya nama, jangan nilainya.
- [ ] Periksa route yang sudah tersedia, UI yang bisa dipakai ulang, dan masalah build.
- [ ] Laporkan gap terhadap `design.md`; jangan mengubah file pada tahap audit.

**Kriteria selesai:** laporan kondisi repository, daftar file relevan, dan rencana perubahan minimum disetujui.

### Tahap 1 — Fondasi Supabase, tipe data, dan autentikasi

- [x] Buat/rapikan Supabase browser client dan server client dengan `@supabase/ssr`.
- [x] Buat tipe TypeScript untuk sembilan tabel aktual, termasuk tiga tabel pengukuran sumber air. Jangan menambahkan tipe untuk tabel masa depan yang belum tersedia.
- [x] Implementasikan pembacaan sesi dan profil aktif dari `profiles`.
- [x] Buat server guard `requireUser`, `requireActiveUser`, `requireRole`, dan city scope.
- [x] Pastikan superadmin aktif tetap bisa masuk tanpa `city_id`; role lain butuh kota aktif.
- [x] Implementasikan login, logout, forgot password, reset password.
- [x] Gunakan Proxy/middleware untuk refresh sesi dan redirect awal saja; semua server action/route handler tetap wajib memvalidasi ulang.
- [x] Jangan mengubah role atau `city_id` di user metadata/JWT sebagai sumber kebenaran; `profiles` adalah sumber role/kota aplikasi.

**Kriteria selesai:** login tiap role berjalan; akun nonaktif/kota nonaktif ditolak; halaman terproteksi tidak dapat dibuka hanya dengan mengetik URL.

### Tahap 2 — Layout aplikasi dan profil

- [x] Buat app shell sesuai `design.md`: sidebar desktop (tanpa navigasi profil di sidebar), header dengan dropdown profil & logout terpadu, breadcrumb, area konten, bottom navigation bar untuk driver.
- [x] Navigasi berubah berdasarkan role; driver menggunakan bottom navigation bar di bawah.
- [x] Buat halaman `/profile` untuk edit `full_name` dan `phone`.
- [x] Password diubah melalui Supabase Auth, bukan disimpan di `profiles`.
- [x] Jangan izinkan pengguna mengubah role, `city_id`, `is_active`, `created_by`, `id`, atau timestamp dari halaman profil.

**Kriteria selesai:** layout konsisten dan halaman profil berjalan dengan RLS.

### Tahap 3 — Dashboard superadmin dan manajemen kota

- [x] Buat dashboard nasional berdasarkan agregasi tabel operasional yang relevan; data pengukuran dapat ditambahkan ke ringkasan sumber air melalui view yang disediakan.
- [x] Buat daftar dan form kota menggunakan kolom `name`, `province`, `latitude`, `longitude`, `is_active` (urutan default: kota aktif di atas, lalu kota nonaktif).
- [x] Validasi koordinat sebagai pasangan; boleh keduanya kosong.
- [x] Kota awal Kota Semarang tetap ditampilkan dari data database, bukan hardcode sebagai satu-satunya kota.
- [x] Penambahan kolom `cities.deleted_at TIMESTAMPTZ NULL` pada schema database (file migrasi & panduan migrasi manual).
- [x] Constraint database `chk_cities_deleted_status` untuk mencegah kombinasi `is_active = true AND deleted_at IS NOT NULL`.
- [x] Implementasi Soft Delete kota oleh Superadmin: mengubah status menjadi `is_active = false` dan `deleted_at = now()`, tanpa DELETE fisik.
- [x] Proteksi database dan server: cegah penonaktifan dan Soft Delete kota bila masih ada distribusi berstatus `dijadwalkan`/`proses` dengan pesan error yang jelas.
- [x] Cegah pengeditan kota berstatus terhapus (`deleted_at IS NOT NULL`) sebelum dipulihkan.
- [x] Implementasi pemulihan (*restore*) kota terhapus: mengembalikan `deleted_at = NULL` dan `is_active = false` (masuk ke kategori Nonaktif).
- [x] Filter tab Manajemen Kota: Tab Aktif, Tab Nonaktif, dan Tab Terhapus beserta informasi jumlah per kategori.
- [x] Dialog konfirmasi Soft Delete yang menampilkan nama kota yang akan dihapus secara eksplisit.
- [x] Penyesuaian helper function `public.is_active_user()` dan RLS policy agar memeriksa `cities.deleted_at IS NULL` dan `cities.is_active = true`.
- [x] Penyesuaian dropdown kota pada Manajemen Pengguna (hanya menampilkan kota aktif dan belum terhapus: `is_active = true AND deleted_at IS NULL`).
- [x] Penyesuaian dashboard nasional dan perhitungan KPI (hanya kota aktif `is_active = true AND deleted_at IS NULL` yang dihitung dalam total kota aktif).
- [x] Pengujian kode & build Next.js (lint, typecheck, production build lulus 100%). Menunggu eksekusi migrasi SQL manual di Supabase oleh pengguna.

**Kriteria selesai:** superadmin dapat melihat data nasional, membuat/mengubah kota, melakukan soft delete dan pemulihan kota sesuai aturan integritas database, kota terhapus tidak muncul di dropdown operasional/manajemen pengguna, serta riwayat operasional historis tetap terjaga.

### Tahap 4 — Manajemen pengguna

- [x] Superadmin dapat membuat akun `admin`, `officer`, `driver` untuk kota yang dipilih melalui modal formulir `/superadmin/users`.
- [x] Admin hanya dapat membuat `officer`/`driver` melalui modal formulir `/admin/users`; server menetapkan `city_id` dari profil admin dan mengunci pilihan kota.
- [x] Penambahan kolom `organization_unit` pada tabel `profiles` via migrasi baru `20261122_add_organization_unit_to_profiles.sql` untuk menyimpan unit armada (driver) atau instansi/dinas (admin/officer).
- [x] Pengembalian antarmuka Tambah Pengguna dan Edit Pengguna menjadi **Modal Dialog** (bukan halaman terpisah `/new` dan `/[id]/edit`) pada `/admin/users` dan `/superadmin/users`.
- [x] Input dinamis Unit / Instansi pada modal tambah & edit pengguna:
  - Driver: input "Unit Armada / Penugasan" (misal: "Truk Tangki 01", "Unit Reaksi Cepat").
  - Admin & Officer: input "Nama Instansi / Dinas" (misal: "BPBD Kota Semarang", "Dinas ESDM").
  - Superadmin: input berubah dinamis sesuai role yang dipilih.
- [x] Tampilkan kolom "Unit / Instansi" pada tabel daftar pengguna dan pada modal detail pengguna.
- [x] Buat Auth user di server melalui Supabase Auth Admin API. Setelah itu buat baris `profiles` memakai service role di server.
- [x] Isi `created_by` dari actor server yang tervalidasi; jangan menerima nilai `created_by` dari browser.
- [x] Tangani kegagalan antarproses Auth dan insert profile. Jangan meninggalkan Auth user tanpa profil secara diam-diam; tampilkan error dan lakukan kompensasi aman yang tercatat bila memungkinkan.
- [x] Tampilkan daftar pengguna sesuai batas RLS:
  - Pada Admin: Akun admin yang sedang login diprioritaskan berada di **baris paling atas**, diikuti urutan hierarki role (Admin, Officer, Driver) dan sekunder `created_at DESC`.
  - Pada Superadmin: Diurutkan berdasarkan hierarki role (Admin, Officer, Driver) dan sekunder `created_at DESC`.
- [x] Sesama Admin di kota yang sama dapat saling melihat di daftar pengguna (`/admin/users`).
- [x] Sesama Admin tidak dapat saling mengedit: tombol edit dinonaktifkan (*disabled*) dengan keterangan bahwa sesama Administrator tidak dapat saling mengedit.
- [x] Role akun pengguna dikunci untuk Admin (read-only); hanya Superadmin yang memiliki wewenang mengubah role operasional akun.
- [x] Superadmin disembunyikan dari Admin: Admin tidak mengetahui adanya role di atas Admin (role Superadmin sepenuhnya tidak terlihat oleh Admin).
- [x] Informasi teknis internal disembunyikan dari Admin: `User ID (Auth)` dan `Creator ID / Admin ID` hanya dapat dilihat oleh Superadmin pada modal detail pengguna.
- [x] Tombol refresh manual dihapus; implementasi **auto-refresh** data otomatis saat halaman dimuat (*initial mount*), setelah penambahan pengguna, pengubahan data profil, serta saat pengaktifan/penonaktifan akun.
- [x] Tampilkan kolom "LOGIN TERAKHIR" pada tabel daftar pengguna (menggantikan kolom Terdaftar/Dibuat) dan informasi "Login Terakhir" pada modal detail pengguna dengan memanfaatkan data `last_sign_in_at` dari Supabase Auth tanpa memerlukan migrasi skema tabel database.
- [x] Admin dapat mengubah nama, instansi/unit, telepon, dan status aktif officer/driver di kota sendiri; tidak dapat mengubah role/kota.
- [x] Superadmin dapat mengelola akun operasional lintas kota sesuai aturan trigger; dapat memutasikan kota penugasan pengguna ke kota berstatus aktif dan belum dihapus (`is_active = true AND deleted_at IS NULL`); tidak dapat menonaktifkan superadmin.
- [x] Gunakan nonaktifkan akun; jangan sediakan delete akun.
- [x] Jangan membuat fitur menambah superadmin kedua.

**Kriteria selesai:** user creation via modal, scope, deactivation, profile edit via modal, kolom & input dinamis unit/instansi, penyembunyian hierarki superadmin dan ID teknis, auto-refresh, serta error handling teruji. Uji request dengan city_id/role palsu tidak boleh berhasil.

### Tahap 5 — Modul sumber air (Standarisasi Bak Reservoir & Asal Air Baku)

- [x] Standarisasi seluruh fasilitas pengambilan air bersih truk tangki menjadi **Bak Penampungan / Reservoir Air Bersih** (stasiun hidran/pengisian PDAM).
- [x] Penghapusan kolom `type` dan digantikan kolom `raw_water_source` (`air_permukaan`, `mata_air`, `sumur_bor`, `lainnya`).
- [x] Daftar sumber air dengan filter nama, asal air baku (`raw_water_source`), status kondisi, status verifikasi (cakupan kota untuk admin/officer, cakupan nasional & filter kota untuk superadmin).
- [x] Form tambah: `name`, `raw_water_source`, `capacity_liter` (wajib), address, optional coordinates. Pengukuran awal fokus pada parameter bak: Tinggi Muka Air (`water_level` dalam cm/m) atau Volume (`volume` dalam liter). `city_id` ditentukan server.
- [x] Status awal kondisi sumber: `belum_diketahui` (atau `normal` jika ada input awal). Status verifikasi awal selalu `menunggu_verifikasi`.
- [x] Detail sumber air (`/[id]`) murni **read-only** (identitas bak reservoir, badge asal air baku, kapasitas wadah tampung & volume, peta lokasi Leaflet, ringkasan kondisi ketersediaan, riwayat pembacaan, dan riwayat verifikasi).
- [x] Tombol verifikasi langsung: Penggantian icon ubah status kelayakan lama menjadi tombol aksi "Verifikasi" (`terverifikasi`) dan "Batalkan Verifikasi" (`menunggu_verifikasi`) yang mencatat riwayat perubahan ke `water_source_status_history`.
- [x] Halaman edit sumber air (`/[id]/edit`) memusatkan pengubahan data sumber air sekaligus **konfigurasi parameter pengukuran** dan ambang batas (threshold).
- [x] Halaman baru pencatatan pengukuran manual (`/[id]/measurements/new`) dan penambahan tombol shortcut "Catat Pengukuran" pada tabel daftar sumber air.
- [x] Mekanisme **Soft Delete** sumber air (`deleted_at TIMESTAMPTZ NULL`):
  - Penghapusan fisik dicegah oleh trigger database.
  - Admin dan Superadmin dapat melakukan soft delete dengan konfirmasi yang jelas.
  - Sumber tidak dapat dihapus jika masih terkait distribusi aktif (`dijadwalkan`/`proses`).
  - Hanya Superadmin yang dapat melihat data sumber terhapus (tab khusus) dan melakukan pemulihan (*restore*).
  - Admin/Officer hanya melihat sumber aktif (`deleted_at IS NULL`).

**Kriteria selesai:** penyesuaian skema database (hapus type, tambah raw_water_source), form bak reservoir terpadu, halaman view read-only, tombol verifikasi langsung, konfigurasi terpusat di edit, navigasi pengukuran di tabel & halaman baru, serta soft delete & restore selesai dan terverifikasi.

### Tahap 5A — Konfigurasi parameter dan pengukuran manual sumber air

Tahap ini dikerjakan sebagai unit kerja terintegrasi dengan modul sumber air yang direvisi. Jangan mengerjakan tahap 6 atau tahap lain bersamaan.

**Role dan hak akses:**
- **Superadmin:** melihat dan mengelola konfigurasi parameter seluruh kota; melihat dan memasukkan pengukuran manual lintas kota; verifikasi dan batalkan verifikasi; soft delete dan restore sumber air.
- **Admin:** melihat/mengelola konfigurasi parameter, melihat/memasukkan pengukuran manual, verifikasi status, dan soft delete hanya untuk sumber air di kota profilnya.
- **Officer / Petugas BPBD:** melihat/mengelola konfigurasi parameter, melihat/memasukkan pengukuran manual, serta verifikasi status hanya di kota profilnya. Tidak dapat menghapus sumber air.
- **Driver / Sopir:** tidak memiliki akses ke halaman, data, maupun endpoint konfigurasi/pengukuran/riwayat/sumber air.

Hak di atas harus divalidasi pada server dan RLS. Jangan mengandalkan penyembunyian menu semata.

**Tahap 5A.1 — Konfigurasi parameter (Dipusatkan di Halaman Edit)**
- [x] Gunakan `water_source_measurement_configs`.
- [x] Tampilkan parameter tunggal untuk bak reservoir: `water_level` (TMA dalam cm atau m). Pilihan volume air ditiadakan dari parameter pengukuran. Kompatibel dengan sensor ultrasonik waterproof JSN-SR04T.
- [x] Satuan: water_level `cm` atau `m`.
- [x] Arah threshold: `lower_is_worse` (nilai makin kecil = air makin surut / waspada / kritis).
- [x] Satu sumber memiliki satu parameter aktif TMA. Hormati unique constraint `(water_source_id, parameter)`.
- [x] Pengaktifan kembali parameter nonaktif tanpa membuat duplikasi; validasi pasangan threshold NULL atau finite sesuai arah threshold.
- [x] Diposisikan di dalam halaman edit sumber air (`/[id]/edit`) agar halaman view tetap read-only.

**Tahap 5A.2 — Pencatatan pengukuran manual (Halaman Baru & Navigasi Tabel)**
- [x] Gunakan `water_source_readings`.
- [x] Disediakan halaman khusus baru: `/water-sources/[id]/measurements/new` (juga `/admin/...` dan `/superadmin/...`).
- [x] Tombol shortcut aksi "Catat Pengukuran" di baris tabel daftar sumber air.
- [x] Input: parameter aktif, nilai hasil pengukuran, waktu pengukuran (`measured_at`), catatan opsional. `recorded_by` ditentukan dari sesi pengguna di server.
- [x] Trigger database otomatis menghitung `availability_condition` dan memperbarui status kondisi sumber air.
- [x] Setelah pencatatan pengukuran manual berhasil disimpan oleh petugas/admin, status verifikasi sumber air langsung otomatis menjadi `terverifikasi` (dan dicatat riwayatnya ke `water_source_status_history`). Petugas tetap dapat membatalkan atau memverifikasi ulang melalui tombol aksi langsung di halaman detail bila diperlukan.
- [x] Untuk parameter volume, trigger database memperbarui `water_sources.current_volume_liter`.
- [x] Data pembacaan bersifat immutable (tidak ada UPDATE/DELETE).

**Tahap 5A.3 — Ringkasan kondisi, verifikasi langsung, dan riwayat**
- [x] Gunakan view `water_source_availability_summary` untuk ringkasan per sumber air.
- [x] Tampilkan kondisi ketersediaan: `belum_diketahui`, `normal`, `waspada`, `kritis`, `aman`.
- [x] Tombol verifikasi langsung pada halaman detail: "Verifikasi" (`terverifikasi`) dan "Batalkan Verifikasi" (`menunggu_verifikasi`) menggunakan RPC `toggle_water_source_verification`.
- [x] Riwayat pembacaan dari `water_source_readings` dan riwayat verifikasi/perubahan status dari `water_source_status_history`.
- [x] Halaman detail murni menampilkan data (read-only). Semua perubahan diarahkan ke halaman Edit atau Halaman Catat Pengukuran.

**Kriteria selesai:** role Superadmin/Admin/Officer dapat mengelola konfigurasi dan memasukkan pengukuran sesuai scope; Driver ditolak pada UI dan endpoint; kondisi dihitung database; ringkasan dan riwayat tampil dari data aktual; tidak ada sensor/dummy; lint, typecheck, dan build lulus.

### Tahap 6 — Modul laporan kekeringan / input WhatsApp manual (Disederhanakan untuk Pengujian)

- [x] Buat migrasi SQL `supabase/migrations/20261122_simplify_drought_reports_for_testing.sql`:
  - Menambahkan kolom `water_discharge_condition` (`kecil`, `sedang`, `besar`, NOT NULL default `'sedang'`).
  - Menyelaraskan status menjadi `menunggu_verifikasi`, `terverifikasi`, `ditolak` (default `'menunggu_verifikasi'`).
  - Relaksasi `severity` agar tidak wajib pada form pengujian baru (default `'sedang'`).
- [x] Eksekusi migrasi di Supabase SQL Editor oleh pengguna.
- [x] Form input laporan pengujian:
  - Inputan wajib: Nama (`reporter_name`), Nomor Telepon (`reporter_phone`), Alamat Lengkap (`address`), dan Kondisi Debit Air yang keluar (`water_discharge_condition`: `kecil` | `sedang` | `besar`).
  - Inputan opsional: Deskripsi Laporan (`description`).
  - Hapus input peta koordinat yang rumit pada form input pengujian.
- [x] Alur & Aksi Laporan:
  - Laporan yang dibuat hanya bisa dilihat detailnya melalui modal, kemudian diverifikasi (`terverifikasi`) atau ditolak (`ditolak`).
  - Dilarang menghapus laporan (aksi delete ditiadakan pada UI dan ditolak 403 pada API).
  - Status laporan: `menunggu_verifikasi`, `terverifikasi`, dan `ditolak`.
  - Halaman view digantikan modal dialog langsung pada daftar laporan.
- [x] Daftar Tabel Laporan:
  1. Kontak Pelapor (Nama & Nomor Telepon)
  2. Alamat / Lokasi Aduan
  3. Kondisi Debit (`kecil`, `sedang`, `besar`)
  4. Status Verifikasi (`menunggu_verifikasi`, `terverifikasi`, `ditolak`)
  5. Waktu Dibuat (Format: "Hari ini, [jam] WIB", "Kemarin, [jam] WIB", atau "[tgl] [bln] [thn], [jam] WIB")
  6. Aksi (Hanya tombol Detail [Modal]; aksi Verifikasi dan Tolak berada di dalam Modal View Detail)
- [x] Verifikasi build dan lint bebas error.

**Kriteria selesai:** input pengujian laporan berjalan dengan 4 input wajib + 1 opsional, status alur verifikasi (`menunggu_verifikasi`, `terverifikasi`, `ditolak`) berfungsi, dan kolom tabel laporan sesuai spesifikasi pengujian.

### Tahap 7 — Modul armada dan pemilihan driver (Penyempurnaan Input & Soft Delete)

- [x] Buat file migrasi SQL `supabase/migrations/20261123_fleet_improvements_and_soft_delete.sql`:
  - Menambahkan kolom `owner_institution`, `base_location`, `fuel_capacity_liter`, `current_fuel_liter`, `fuel_consumption_per_km`, dan `deleted_at`.
  - Check constraints untuk kapasitas BBM, BBM tersedia, konsumsi BBM per km, dan batas BBM.
  - Index performa query `deleted_at`.
  - Trigger pencegahan hard delete fisik (`trg_prevent_fleet_physical_delete`).
  - Trigger proteksi soft delete saat ada penugasan distribusi aktif dan pengamanan edit armada terhapus (`trg_protect_fleet_updates`).
  - RPC pemulihan `public.restore_fleet(UUID)` khusus Superadmin.
  - Pembaruan RLS policy `fleets_select` dan `fleets_update`.
- [x] Eksekusi migrasi di Supabase SQL Editor oleh pengguna (`20261123_fleet_improvements_and_soft_delete.sql` berhasil diterapkan).
- [x] Penyesuaian antarmuka form modal tambah dan edit armada:
  - Inputan: "Kode / Nomor Polisi Truk", "Lembaga Pemilik", "Kapasitas Tangki Air", "Lokasi Pangkalan", "Kapasitas BBM", "BBM Tersedia", "Konsumsi BBM" (per km), dan Status Operasional.
  - Hapus inputan jenis kendaraan (otomatis default Truk Tangki).
- [x] Penyesuaian tampilan daftar kartu armada:
  - Hapus header atas dan switcher calon driver (Calon driver dikelola pada modul distribusi Tahap 8).
  - Tampilkan kartu armada: Lembaga Pemilik, Status Operasional, Plat Nomor, Kapasitas Tangki Air (tanpa nama sopir permanen karena dinamis per penugasan), Penugasan Saat Ini, dan Sisa BBM (format: sisa / kapasitas maks BBM beserta persentase).
  - Baris filter status armada (Semua, Siaga, Dalam Rute, Terhapus [Superadmin]) dan tombol Tambah Armada.
  - Input pencarian panjang full satu halaman (`w-full`).
  - Modal View Detail Armada untuk melihat spesifikasi lengkap armada dan BBM.
  - Aksi hapus armada menerapkan soft delete (`deleted_at`), dan pemulihan (*restore*) khusus Superadmin pada tab terhapus.
- [x] Endpoint API `/api/fleets` dan `/api/fleets/[id]` disesuaikan dengan input baru, soft delete, dan RPC restore.
- [x] Verifikasi lint dan build bebas error.

**Kriteria selesai:** penambahan/pengubahan data armada dengan input lengkap (kode/plat nomor, lembaga pemilik, kapasitas air, lokasi pangkalan, kapasitas BBM, BBM tersedia, konsumsi BBM per km) berjalan lancar, soft delete terlindungi dari tugas aktif, dan hanya Superadmin yang dapat melihat serta memulihkan armada terhapus.

### Tahap 8 — Modul distribusi dan tugas driver

- [x] Endpoint API `/api/distributions` (GET & POST) dan `/api/distributions/[id]` (GET & PATCH):
  - Autentikasi dan otorisasi: Superadmin (lintas kota), Admin & Officer (kota penugasan), Driver (khusus penugasan diri sendiri).
  - Status alur distribusi: `menunggu_verifikasi` (status awal draft/permohonan baru), `dijadwalkan`, `proses`, `selesai`, `dibatalkan`.
  - Pembuatan distribusi baru:
    - Status awal otomatis `menunggu_verifikasi`, tanpa input tanggal jadwal (`scheduled_date` bersifat opsional/null).
    - Pada status `menunggu_verifikasi`, armada dan driver yang sama dapat dipilih oleh permohonan lain (tidak dikunci eksklusif). Armada tetap berstatus 'tersedia'.
    - Pengambilan nama lokasi tujuan via dropdown wilayah dari peta prediksi kekeringan (`drought_predictions`) berurutan risiko tertinggi, dengan auto-fill alamat dan koordinat GPS.
    - Pemilihan armada memperbolehkan kapasitas tangki di bawah target volume rencana realisasi (mendukung skenario multi-ritase).
  - Verifikasi dan Penjadwalan (`menunggu_verifikasi → dijadwalkan`):
    - Admin/Officer/Superadmin menentukan tanggal pengiriman (`scheduled_date`).
    - Jika driver atau armada yang dipilih sebelumnya telah terpakai oleh jadwal aktif lain (`dijadwalkan`/`proses`), sistem mewajibkan pemilihan ulang driver dan armada yang sedang siaga.
    - Saat diverifikasi menjadi `dijadwalkan`, status armada otomatis disinkronkan menjadi 'bertugas'.
  - Alur pelaksanaan dan penyelesaian tugas oleh Driver:
    - Driver hanya melihat penugasan yang sudah `dijadwalkan` dan miliknya.
    - Transisi progres pengemudi: `dijadwalkan → proses → selesai`.
    - Form penyelesaian wajib meminta `actual_volume_liter > 0`. Nilai `distributed_at` ditetapkan otomatis oleh database saat status menjadi 'selesai'.
    - Sinkronisasi status armada kembali ke 'tersedia' setelah distribusi berstatus terminal (`selesai` atau `dibatalkan`).
    - Status terminal (`selesai` atau `dibatalkan`) tidak dapat dibuka kembali; record distribusi tidak dapat dihapus fisik.
- [x] Antarmuka Pengelolaan Distribusi untuk Admin, Officer, & Superadmin (`components/distributions/DistributionsManagement.tsx`):
  - Kartu metrik volume di bagian atas: Total Volume Rencana (pengiriman aktif/selesai) dan Total Volume Realisasi.
  - Kartu filter status: Semua, Menunggu Verifikasi, Dijadwalkan, Dalam Proses, Selesai, Dibatalkan.
  - Filter interaktif: pencarian tujuan/alamat/sopir, tanggal penugasan, dan pemilih kota (Superadmin).
  - Tombol "+ Buat Rute / Distribusi Baru" yang mengarah ke formulir `/distributions/new`.
  - Format tabel modern untuk daftar distribusi air dengan aksi baris tunggal (hanya view detail).
  - Modal dialog lihat detail distribusi lengkap dengan relasi entitas, riwayat waktu, aksi "Jadwalkan Distribusi" (untuk status `menunggu_verifikasi`), dan aksi "Batalkan Distribusi".
  - Modal dialog penentuan tanggal jadwal & re-seleksi armada/driver saat memverifikasi jadwal.
  - Modal dialog konfirmasi pembatalan distribusi dengan catatan alasan opsional.
- [x] Halaman Khusus Tambah/Buat Rute Distribusi (`components/distributions/CreateDistributionForm.tsx`):
  - Halaman tersendiri di `/superadmin/distributions/new`, `/admin/distributions/new`, `/officer/distributions/new`, serta `/distributions/new` (redirect role-aware).
  - Input "Nama Lokasi / Warga Tujuan" berbentuk dropdown terintegrasi dengan tabel `drought_predictions` (wilayah berisiko kekeringan paling tinggi di urutan teratas).
  - Pengisian otomatis alamat lengkap, latitude, dan longitude saat wilayah dipilih, dengan opsi penyuntingan manual oleh pengguna.
  - Menghapus isian tanggal jadwal saat pembuatan rute baru (dialihkan ke tahap verifikasi/penjadwalan).
  - Memperbolehkan pemilihan armada dengan kapasitas di bawah target volume rencana.
  - Migrasi `20261123_distribution_verification_status_and_nullable_schedule.sql` untuk check constraint status baru `menunggu_verifikasi` dan nullable `scheduled_date`.
- [x] Antarmuka Khusus Driver Mobile-First (`components/driver/DriverTasksList.tsx`):
  - Menampilkan tugas distribusi milik driver yang sedang login (`driver_id = auth.uid()`).
  - Kartu tugas menampilkan tujuan, alamat lengkap, jadwal, volume rencana, armada, kapasitas tangki, sumber air, dan status.
  - Aksi dinamis sesuai status: Tombol "Mulai Penugasan" untuk `dijadwalkan`, Tombol "Selesaikan Distribusi" untuk `proses`.
  - Modal input penyelesaian tugas dengan validasi volume aktual > 0 dan catatan serah terima opsional.
- [x] Halaman web dan integrasi routing Next.js:
  - `/superadmin/distributions`, `/admin/distributions`, `/officer/distributions`, dan `/distributions` (redirect role-aware).
  - `/superadmin/distributions/new`, `/admin/distributions/new`, `/officer/distributions/new`, `/distributions/new`.
  - `/driver` dan `/driver/tasks` untuk pengemudi armada.
- [x] Verifikasi lint dan build bebas error.

**Kriteria selesai:** satu alur penjadwalan → driver melihat tugas → proses → input volume aktual → selesai; pembatalan admin; tidak ada tugas ganda untuk driver/armada.

### Tahap 9 — Dashboard dan peta prediksi kekeringan

- [x] Dashboard kota (`/admin`, `/officer`, `/dashboard`):
  - Mengagregasi metrik KPI operasional kota:
    - Sumber air: total, per status (aman, waspada, kritis, menunggu_verifikasi), dan kondisi pengukuran dari view `water_source_availability_summary` (normal, waspada, kritis, belum_diketahui).
    - Laporan kekeringan: total, per status (menunggu, diverifikasi, ditangani, selesai), dan per tingkat keparahan / severity (darurat, tinggi, sedang, rendah).
    - Armada tangki: total, per status operasional (tersedia, bertugas, pemeliharaan).
    - Distribusi air: total, per status (dijadwalkan, proses, selesai, dibatalkan), total volume rencana (tanpa dibatalkan), dan total volume aktual tersalurkan.
  - Integrasi Peta Risiko Kekeringan & Operasional di Dashboard:
    - Menampilkan layer prediksi risiko kekeringan kelurahan beserta sebaran sumber air dan pangkalan armada.
    - Pembatasan wilayah ketat sesuai kota operasional admin (`maxBounds`, `minZoom: 11`).
  - Menampilkan panel perhatian operasional: laporan butuh penanganan, sumber air butuh perhatian, dan tugas distribusi aktif.
- [x] Dashboard nasional (`/superadmin`, `/superadmin/dashboard`):
  - Mengelompokkan metrik dengan `city_id` dan ringkasan kondisi pengukuran menggunakan view `water_source_availability_summary`.
  - Peta sebaran spasial nasional dengan filter kota (prediksi kekeringan, sumber air, dan armada).
- [x] Modul Peta Prediksi Risiko Kekeringan (`/map`, `/admin/map`, `/officer/map`, `/superadmin/map`):
  - Menggantikan halaman peta operasional lama dengan **Peta Prediksi Risiko Kekeringan (LightGBM + SHAP Proxy)** untuk horizon 7, 14, dan 21 hari.
  - Selector Horizon Waktu AI: `[7 Hari Ke Depan]`, `[14 Hari Ke Depan]`, `[21 Hari Ke Depan]`, disertai label model: `Model: LightGBM v2.4 (Rule-Based Proxy) • PR-AUC: 0.84`.
  - Filter Interaktif Tingkat Risiko di Header Peta:
    * Tombol pill filter dinamis: `Semua ({count})`, `Darurat (≥85%)`, `Tinggi (70-84%)`, `Sedang (50-69%)`, `Rendah (<50%)` lengkap dengan counter jumlah wilayah secara reaktif sesuai horizon aktif.
    * Menyaring marker peta spasial, daftar kartu kelurahan, dan menyinkronkan panel Explainable AI SHAP.
    * Empty state informatif jika tidak ada wilayah pada kategori risiko yang dipilih beserta tombol reset 1-klik.
  - Panel Wilayah (Kiri): Kartu daftar kelurahan dengan indikator peluang risiko kekeringan, nama kelurahan, jenis profil sumber air, dan HTH aktual. Kartu yang dipilih memiliki *highlight* border aktif dan tombol aksi "Edit Parameter".
  - Panel Explainable AI / SHAP (Kanan):
    * Menampilkan kontribusi faktor pendorong utama mengapa wilayah diprediksi kehabisan air:
      1. Hari Tanpa Hujan (HTH: xx hari) → +xx% (bar merah/coral)
      2. Laporan Warga WA (Debit Kecil: xx laporan) → +xx% (bar oranye)
      3. Ketergantungan Sumur Dangkal (xx% • 100% PDAM jika 0%) → +xx% (bar biru)
      4. Anomali Hujan Satelit CHIRPS (-xx%) → +xx% (bar ungu/indigo)
    * Normalisasi kontribusi faktor SHAP dinamis yang proporsional sesuai horizon aktif (7d, 14d, 21d).
    * Lebar bar visual murni mencerminkan persentase kontribusi (tanpa pengali `* 2` di CSS sehingga tidak mentok 100% secara keliru).
    * Catatan validasi: "Skor ini menggabungkan data satelit CHIRPS (anomali hujan), peringatan 10-harian BMKG, dan laporan debit warga via WhatsApp."
    * Tombol "Edit Parameter" untuk pengubahan cepat data wilayah terpilih.
  - Form Input & Pengelolaan Parameter Prediksi Wilayah:
    * Modal formulir bersih (tanpa isian mock dummy otomatis dan tanpa tombol dummy "Gunakan Titik Tengah Kota").
    * Parameter input: Nama Kelurahan, Kecamatan, Jenis Profil Sumber Air Warga (panduan: isi angka 0 jika 100% PDAM), Koordinat (Latitude, Longitude), HTH, Laporan Warga WA, Anomali Hujan CHIRPS (%), dan Ketergantungan Sumur Dangkal (%).
    * Penanganan nilai `0` yang ketat via `isNaN()` pada API dan form agar angka `0` tidak kembali ke nilai default `50`.
    * Perhitungan otomatis probabilitas kekeringan (7d, 14d, 21d) dan bobot faktor pendorong menggunakan stored trigger `calculate_drought_prediction_scores()` dengan formula ilmiah proyeksi horizon hari kering (HTH +7 hari pada 14d, HTH +14 hari pada 21d).
  - Peta Interaktif Spasial Leaflet:
    * Marker lingkaran risiko interaktif: Darurat (`#e11d48`), Tinggi (`#f59e0b`), Sedang (`#0ea5e9`), Rendah (`#10b981`).
    * Satu kali klik pada titik marker langsung membuka popup deskripsi wilayah dan tombol "Edit Parameter" tanpa memerlukan klik ganda.
    * Struktur layout anti-scroll: Menghapus `min-h-[500px]` pada `LeafletMapInner.tsx` dan menerapkan `shrink-0` pada header sehingga header peta tidak hilang saat peta diklik.
    * Pembatasan peta geografis ketat (`maxBounds` dan `maxBoundsViscosity: 1.0`):
      - Admin / Officer / Driver: Peta dikunci pada wilayah administratif kota operasional (`minZoom: 11`), tidak dapat digeser atau diperkecil keluar kota.
      - Superadmin: Peta dibatasi dalam batas teritorial Indonesia (`INDONESIA_BOUNDS`, `minZoom: 5`), tidak dapat digeser atau diperkecil keluar batas negara Indonesia.
- [x] Integrasi Navigasi dan AppShell:
  - Menu Peta di sidebar mengarah ke Peta Prediksi Risiko Kekeringan.
  - Modul Analitik (`/analytics`) telah dihapus secara menyeluruh atas arahan penyederhanaan operasional antarmuka.
- [x] Verifikasi lint dan build bebas error.

**Kriteria selesai:** migrasi tabel `drought_predictions` berhasil di Supabase, form input parameter dapat menyimpan data, trigger otomatis menghitung peluang dan SHAP breakdown, peta menampilkan titik prediksi sesuai horizon 7/14/21 hari, dan panel Explainable AI menyajikan kontribusi faktor secara interaktif.

### Tahap 10 — Hardening, pengujian, dan deployment

- [ ] Uji akses langsung URL lintas role.
- [ ] Uji city scope lintas kota.
- [ ] Uji akun nonaktif dan kota nonaktif.
- [ ] Uji pembuatan user melalui server dan pencegahan privilege escalation.
- [ ] Uji semua nilai status dan validasi numeric/koordinat.
- [ ] Uji aturan sumber aman, driver/armada aktif, satu tugas aktif, actual volume sebelum selesai, status terminal.
- [ ] Uji layout desktop dan ponsel.
- [ ] Jalankan lint, typecheck, test, dan production build.
- [ ] Siapkan Vercel environment variables; secret hanya server-side.
- [ ] Jangan deploy production sebelum smoke test dengan akun tiap role.

**Kriteria selesai:** checklist pengujian lulus, tidak ada error build/type/lint, dan deployment menggunakan Supabase project yang benar.

## 7. Aturan bisnis yang harus tampak pada UI

- Status sumber air: “Menunggu verifikasi”, “Aman”, “Waspada”, “Kritis”.
- Status laporan: “Menunggu”, “Diverifikasi”, “Ditangani”, “Selesai”. Severity: “Rendah”, “Sedang”, “Tinggi”, “Darurat”.
- Status armada: “Tersedia”, “Bertugas”, “Pemeliharaan”.
- Status distribusi: “Dijadwalkan”, “Proses”, “Selesai”, “Dibatalkan”.
- Koordinat latitude/longitude harus diisi keduanya atau dibiarkan kosong. Tidak boleh menggunakan `0,0` sebagai placeholder.
- Semua kapasitas/volume numerik harus finite dan memenuhi constraint database.
- Database adalah otoritas akhir. Tampilkan pesan penolakan dari constraint/trigger sebagai pesan yang dapat dipahami; jangan mengakalinya.

## 8. Pengujian penerimaan minimum

| ID | Skenario | Hasil yang diharapkan |
|---|---|---|
| AC-01 | Login dengan profil aktif | Pengguna masuk ke area sesuai role. |
| AC-02 | Login akun nonaktif | Akses ditolak dan sesi ditangani aman. |
| AC-03 | User non-superadmin mencoba URL superadmin | Ditolak di server. |
| AC-04 | Admin mengirim city_id kota lain saat membuat pengguna | Server mengabaikan/menolak; kota berasal dari profil admin. |
| AC-05 | Admin mencoba membuat admin/superadmin | Ditolak. |
| AC-06 | User mencoba mengubah role/kota/status sendiri | Ditolak oleh server/database. |
| AC-07 | Sumber air baru dikirim dengan status aman | Database menolak; sumber baru harus menunggu verifikasi. |
| AC-08 | Sumber berstatus bukan aman dipilih untuk distribusi aktif | Database menolak. |
| AC-09 | Driver/armada dari kota lain dipakai untuk distribusi | Database menolak. |
| AC-10 | Driver atau armada memiliki distribusi aktif lain | Partial unique index menolak penugasan ganda. |
| AC-11 | Distribusi diselesaikan tanpa actual volume | Database menolak. |
| AC-12 | Driver membuka tugas driver lain | Tidak ditampilkan dan update ditolak. |
| AC-13 | Distribusi selesai/dibatalkan diubah kembali | Database menolak. |
| AC-14 | Distribusi dihapus | Database menolak. |
| AC-15 | Kota dihapus/dinonaktifkan saat distribusi aktif | Penghapusan/penonaktifan ditolak. |
| AC-16 | Data tanpa koordinat | Ditampilkan tanpa marker; tidak menggunakan 0,0. |
| AC-17 | Driver membuka halaman/API konfigurasi pengukuran | Ditolak di server; tidak ada data yang bocor. |
| AC-18 | Admin/Officer mencoba konfigurasi sumber kota lain | Ditolak oleh server/RLS. |
| AC-19 | Admin/Officer membuat konfigurasi parameter yang tidak sesuai tipe sumber | Ditolak validasi/database. |
| AC-20 | Satu sumber memiliki beberapa parameter aktif | Semua konfigurasi valid dapat disimpan dan ditampilkan. |
| AC-21 | Pengguna memasukkan pembacaan manual | `recorded_by` berasal dari sesi tervalidasi; kondisi dihitung trigger. |
| AC-22 | Pembacaan volume terbaru tersimpan | `current_volume_liter` diperbarui oleh trigger sesuai aturan urutan pembacaan. |
| AC-23 | Pengguna mencoba mengubah/menghapus pembacaan historis | Database menolak; aplikasi tidak menyediakan aksi edit/hapus. |
| AC-24 | Ada beberapa parameter dengan kondisi berbeda | View menampilkan kondisi terburuk dari pembacaan terbaru parameter aktif. |
| AC-25 | Kondisi pembacaan berubah menjadi kritis | Status operasional `water_sources.status` tidak berubah otomatis. |
| AC-26 | Status operasional diubah melalui aplikasi tanpa alasan | RPC menolak perubahan. |
| AC-27 | Status operasional diubah melalui RPC dengan alasan valid | Status berubah dan riwayat `water_source_status_history` tercatat. |
| AC-28 | Klik marker prediksi kekeringan di peta Leaflet | Satu kali klik langsung membuka popup deskripsi wilayah tanpa tertutup kembali. |
| AC-29 | Pengguna mengubah parameter (HTH, Laporan WA, CHIRPS, Sumur Dangkal) | Nilai tersimpan via PUT, trigger Postgres menghitung ulang probabilitas (7d, 14d, 21d) dan kontribusi faktor SHAP, serta UI langsung diperbarui. |
| AC-30 | Pengguna memilih filter tingkat risiko prediksi (Darurat, Tinggi, Sedang, Rendah) | Marker peta Leaflet dan kartu kelurahan tersaring secara reaktif sesuai horizon aktif, menampilkan counter jumlah wilayah dan opsi reset jika kosong. |
| AC-31 | Pengguna menggeser (pan) atau memperkecil (zoom-out) peta Leaflet | Peta tertahan kokoh (viscosity 1.0) dan tidak dapat keluar dari batas wilayah kota untuk non-superadmin atau batas negara Indonesia untuk Superadmin. |
| AC-32 | Pengguna mengklik area atau marker peta Leaflet | Header judul dan bar filter peta tetap terlihat kokoh dan tidak terdorong/hilang akibat scroll container internal. |

## 9. Definisi selesai keseluruhan

Prototipe siap dipresentasikan ketika pengguna dapat login sesuai role, mengelola sembilan tabel aplikasi sesuai kewenangan, mengonfigurasi parameter sumber air, mencatat pengukuran manual, melihat kondisi dan riwayat pengukuran, mencatat laporan WhatsApp secara manual, memverifikasi status sumber air, mengelola armada, menjadwalkan distribusi, memperbarui tugas driver sampai selesai dengan volume aktual, melihat dashboard/peta dari data database, dan seluruh pengujian akses/aturan bisnis di atas lulus.

Tidak boleh ada klaim AI, sensor real-time, WhatsApp otomatis, riwayat status lengkap, GPS, atau optimasi rute pada prototipe ini.
