# PANDUAN PENGGUNAAN APLIKASI WEB TIRTAKu 💧

Selamat datang di **Panduan Penggunaan Aplikasi TIRTAKu**. Dokumen ini disusun untuk memandu seluruh pengguna—mulai dari **Superadmin**, **Admin Kota**, **Petugas Lapangan (*Officer*)**, hingga **Pengemudi Armada (*Driver*)**—dalam mengoperasikan seluruh modul sistem kesiapsiagaan darurat kekeringan dan distribusi air bersih.

---

## 📑 Daftar Isi
1. [Prinsip Desain & Peran Pengguna (*Role*)](#1-prinsip-desain--peran-pengguna-role)
2. [Akses Masuk & Manajemen Akun](#2-akses-masuk--manajemen-akun)
3. [Dashboard Kesiapsiagaan Operasional](#3-dashboard-kesiapsiagaan-operasional)
4. [Modul Prediksi Risiko Kekeringan & Verifikasi Wilayah](#4-modul-prediksi-risiko-kekeringan--verifikasi-wilayah)
5. [Modul Sumber Air Isi Ulang (*Bak Reservoir*)](#5-modul-sumber-air-isi-ulang-bak-reservoir)
6. [Modul Armada Tangki Air Bersih](#6-modul-armada-tangki-air-bersih)
7. [Modul Laporan Kekeringan Warga](#7-modul-laporan-kekeringan-warga)
8. [Modul Distribusi Air Bersih (SOP & Alur Lapangan)](#8-modul-distribusi-air-bersih-sop--alur-lapangan)
9. [Panduan Khusus Pengemudi Armada (*Driver Mobile App*)](#9-panduan-khusus-pengemudi-armada-driver-mobile-app)
10. [Modul Khusus Superadmin (Komando Nasional)](#10-modul-khusus-superadmin-komando-nasional)
11. [Tanya Jawab & Penanganan Masalah Lapangan (*Troubleshooting*)](#11-tanya-jawab--penanganan-masalah-lapangan-troubleshooting)

---

## 1. Prinsip Desain & Peran Pengguna (*Role*)

TIRTAKu menggunakan sistem otorisasi berbasis peran (*Role-Based Access Control* / RBAC). Pengguna hanya dapat melihat menu dan melakukan tindakan sesuai wewenang akunnya:

| Peran (*Role*) | Cakupan Akses | Wewenang Utama |
| :--- | :--- | :--- |
| **Superadmin** | Nasional (Seluruh Indonesia) | Mengelola master kota, memulihkan data (*restore*), mengelola pengguna semua level, monitoring spasial nasional, verifikasi prediksi kekeringan nasional. |
| **Admin Kota** | Kota Operasional | Mengelola pengguna kota (Petugas & Driver), armada tangki, konfigurasi batas kritis sumber air, verifikasi jadwal distribusi, verifikasi prediksi kekeringan. |
| **Officer (Petugas)** | Kota Operasional | Melakukan pengukuran fisik sumber air (TMA), mencatat laporan warga, membuat usulan jadwal distribusi, verifikasi prediksi kekeringan. |
| **Driver (Sopir)** | Penugasan Armada Mandiri | Antarmuka mobile-first khusus: menerima tugas, navigasi ke lokasi, menginput volume aktual air yang dituang, dan menyelesaikan tugas. |

> [!NOTE]
> Aplikasi ini dirancang secara ketat untuk kebutuhan operasional pemerintahan dan darurat lapangan, sehingga berjalan konsisten dalam **mode terang (*light mode*)** demi keterbacaan optimal di bawah terik matahari.

---

## 2. Akses Masuk & Manajemen Akun

### 2.1 Masuk ke Sistem (*Login*)
1. Akses alamat web TIRTAKu melalui peramban: `http://localhost:3000/login` (atau tautan domain resmi).
2. Masukkan **Alamat Email** dan **Kata Sandi**.
3. Klik tombol **Masuk ke TIRTAKu**.
4. Sistem akan otomatis mengarahkan Anda ke rute dashboard sesuai peran akun Anda:
   - Superadmin → `/superadmin`
   - Admin Kota → `/admin`
   - Officer → `/officer`
   - Driver → `/driver`

### 2.2 Lupa atau Ubah Kata Sandi
- **Jika Lupa Password:** Pada halaman login, klik tautan *Lupa kata sandi?*. Masukkan email terdaftar untuk menerima tautan pemulihan.
- **Mengubah Password Mandiri:** Klik kartu profil pengguna di bilah atas (*top bar*) → pilih **Pengaturan Akun / Profil** → masukkan kata sandi baru.

---

## 3. Dashboard Kesiapsiagaan Operasional

Dashboard adalah pusat kendali situasi (*situational awareness*) yang menampilkan indikator kritis dan peta interaktif:

```
┌───────────────────┬───────────────────┬───────────────────┬───────────────────┐
│ Desa Kritis (<7H) │   Laporan Warga   │   Armada Siaga    │ Sumber Air Aktif  │
│      13 Desa      │    27 +3 baru     │     5/10 Truk     │      21 Aktif     │
└───────────────────┴───────────────────┴───────────────────┴───────────────────┘
```

### 3.1 Indikator 4 Kartu KPI Utama
1. **Desa Kritis (< 7 Hari):** Jumlah desa/kelurahan yang diprediksi kehabisan pasokan air dalam waktu kurang dari 7 hari (hanya data yang telah **Terverifikasi**).
2. **Laporan Warga:** Total aduan kekeringan masyarakat via kanal resmi/WhatsApp, disertai penanda badge jumlah laporan baru yang menunggu penanganan.
3. **Armada Siaga:** Rasio jumlah truk tangki yang siap beroperasi (*tersedia*) dibandingkan total armada kota.
4. **Sumber Air Isi Ulang:** Jumlah bak reservoir dan instalasi pengisian air baku yang berstatus normal/aman untuk diambil tangki.

### 3.2 Peta Spasial Wilayah Operasional
- **Pembatasan Wilayah:** Peta dibatasi secara otomatis pada koordinat kota tugas Anda.
- **Lapisan Titik (*Layer Markers*):**
  - 🔵 **Sumber Air:** Titik bak penampungan air bersih untuk pengisian truk tangki.
  - 🚛 **Pangkalan Armada:** Lokasi pool atau pos siaga truk tangki BPBD/PDAM/PMI.
  - 🔴/🟠 **Prediksi Risiko Kekeringan:** Lokasi desa yang memiliki risiko Tinggi (🟠) atau Darurat/Kritis (🔴).
- **Interaktivitas:**
  - Klik sembarang titik marker: peta akan melakukan *smooth zoom* dan memunculkan panel rincian di bawah peta.
  - Gunakan kolom **Pencarian** dan **Filter Tipe Titik** untuk menyaring data tertentu.

---

## 4. Modul Prediksi Risiko Kekeringan & Verifikasi Wilayah

Menu: **Peta Prediksi** (`/admin/map`, `/officer/map`, atau `/superadmin/map`)

Modul ini memanfaatkan model prakiraan risiko berbasis proxy aturan (*Rule-Based Proxy* LightGBM + SHAP) untuk memproyeksikan peluang kekeringan pada horizon **7 Hari**, **14 Hari**, dan **21 Hari**.

### 4.1 Menambahkan Data Parameter Wilayah Baru
1. Klik tombol **`+ Input Parameter Wilayah`**.
2. Pilih Kota (khusus Superadmin), masukkan **Nama Kelurahan/Desa**, **Kecamatan**, dan **Ketergantungan Sumber Air Utama** (misal: *Sumur Gali & Mata Air*).
3. Masukkan koordinat **Latitude** dan **Longitude** (dapat *copy-paste* langsung format `-6.9932, 110.4203`).
4. Lengkapi 4 parameter lingkungan:
   - **Hari Tanpa Hujan (HTH):** Jumlah hari berturut-turut tanpa curah hujan signifikan.
   - **Laporan Warga WA:** Jumlah aduan debit sumur mengecil di wilayah tersebut.
   - **Anomali Hujan Satelit CHIRPS (%):** Nilai deviasi curah hujan terhadap rata-rata historis (contoh: `-42%`).
   - **Ketergantungan Sumur Dangkal (%):** Persentase penduduk yang mengandalkan sumur gali dangkal.
5. Klik **Simpan Data**.

### 4.2 Alur Verifikasi Prediksi (Penting!)
> [!IMPORTANT]
> Setiap data prediksi baru yang ditambahkan **wajib diverifikasi terlebih dahulu** oleh Superadmin, Admin, atau Officer.
> - **Sebelum diverifikasi:** Data **tetap tampil di peta spasial** dengan label `⏳ Menunggu Verifikasi`, namun **TIDAK dihitung** ke dalam angka KPI Desa Kritis dan tidak dapat dipilih sebagai sasaran pengiriman air.
> - **Setelah diverifikasi:** Data berstatus `✓ Terverifikasi`, langsung dihitung ke dalam angka Desa Kritis, dan dapat dijadwalkan pengiriman air tangki.

**Cara Melakukan Verifikasi:**
1. Klik kartu kelurahan yang ingin diverifikasi pada daftar kiri atau klik titiknya di peta.
2. Pada panel kanan **Explainable AI (SHAP)**, perhatikan kotak **Status Verifikasi**.
3. Klik tombol:
   - **`Verifikasi Sekarang`** (Hijau): Menyetujui keabsahan laporan.
   - **`Tolak`** (Merah): Menolak data tidak valid/duplikat.
   - **`Batalkan Verifikasi`**: Mengembalikan status ke antrean verifikasi jika perlu ditinjau ulang.

---

## 5. Modul Sumber Air Isi Ulang (*Bak Reservoir*)

Menu: **Sumber Air** (`/admin/water-sources` atau `/officer/water-sources`)

Digunakan untuk mendata titik pengisian air bagi truk tangki, kondisi fisik bak, dan pencatatan Tinggi Muka Air (TMA).

### 5.1 Menambah Sumber Air
1. Klik **`+ Tambah Sumber Air`**.
2. Masukkan nama fasilitas (misal: *Reservoir Siranda BPBD*), jenis sumber (Air Permukaan, Mata Air, Sumur Bor), kapasitas total (liter), debit rata-rata (liter/detik), alamat, dan koordinat GPS.
3. Status operasional awal: `Aman`, `Waspada`, atau `Kritis`.

### 5.2 Konfigurasi Parameter Kritis (TMA)
1. Buka detail sumber air → klik tab **Konfigurasi Pengukuran**.
2. Tentukan nilai ambang batas (*threshold*):
   - **Ambang Waspada (*Warning Threshold*):** Ketinggian muka air minimum sebelum waspada (misal: 150 cm).
   - **Ambang Kritis (*Critical Threshold*):** Batas ketinggian darurat di mana truk dilarang menyedot air (misal: 60 cm).
3. Simpan konfigurasi.

### 5.3 Mencatat Pengukuran Harian Petugas
1. Buka detail sumber air → klik **`+ Catat Pengukuran Baru`**.
2. Masukkan hasil pengukuran fisik aktual (misal Ketinggian Air: `185 cm`).
3. Sistem secara otomatis mengevaluasi kondisi sumber air (`Normal`, `Waspada`, atau `Kritis`) berdasarkan konfigurasi ambang batas.

---

## 6. Modul Armada Tangki Air Bersih

Menu: **Armada Tangki** (`/admin/fleets` atau `/officer/fleets`)

Mencatat data kendaraan truk tangki pengangkut air darurat.

### 6.1 Mendaftarkan Truk Baru
1. Klik **`+ Tambah Armada`**.
2. Masukkan **Nomor Polisi / Plat Nomor** (contoh: `H 9541 ZA`).
3. Masukkan **Lembaga Pemilik** (contoh: *BPBD Kota Semarang*, *PMI*, *PDAM Tirta Moedal*).
4. Masukkan **Kapasitas Tangki Air** (misal: `5000` Liter).
5. Masukkan **Kapasitas Tangki BBM**, **Sisa BBM Saat Ini**, dan **Konsumsi BBM per Km**.
6. Masukkan **Lokasi Pangkalan/Pool Siaga** (contoh: *Posko Induk BPBD Rowosari*).
7. Simpan data.

### 6.2 Status Siklus Hidup Armada
- **`Tersedia`:** Truk sedang berada di pangkalan dan siap ditugaskan.
- **`Bertugas`:** Truk sedang dalam jadwal distribusi aktif (`dijadwalkan` atau `proses`). Status ini diubah otomatis oleh sistem saat jadwal disetujui.
- **`Pemeliharaan`:** Truk dalam perbaikan/servis di bengkel dan tidak dapat dipilih dalam form distribusi.

---

## 7. Modul Laporan Kekeringan Warga

Menu: **Laporan Warga** (`/admin/reports` atau `/officer/reports`)

Mencatat laporan permohonan bantuan air bersih yang masuk dari warga melalui WhatsApp BPBD, RT/RW, atau kanal aduan pemerintah.

1. Klik **`+ Tambah Laporan`**.
2. Masukkan nama kontak pelapor, nomor telepon WhatsApp, alamat lengkap tandon warga, dan koordinat.
3. Pilih tingkat keparahan (*Severity*):
   - `Rendah`: Debit mengecil, masih ada sumber cadangan.
   - `Sedang`: Sumur warga kering bergantian.
   - `Tinggi`: Seluruh sumur warga kering, jarak sumber air terdekat > 1 km.
   - `Darurat`: Tidak ada air bersih sama sekali untuk minum & sanitasi.
4. Simpan laporan. Laporan ini dapat langsung dijadikan dasar pembuatan rute distribusi air.

---

## 8. Modul Distribusi Air Bersih (SOP & Alur Lapangan)

Menu: **Distribusi Air** (`/admin/distributions` atau `/officer/distributions`)

Alur distribusi air bersih terdiri dari 3 tahapan utama:

```
[Tahap 1: Usulan Baru] ──────> [Tahap 2: Penjadwalan] ──────> [Tahap 3: Pelaksanaan]
 Status: menunggu_verifikasi     Status: dijadwalkan            Status: proses → selesai
 (Dibuat oleh Officer/Admin)    (Diverifikasi Admin Kota)      (Dilaksanakan oleh Driver)
```

### Tahap 1: Membuat Rute Distribusi Baru
1. Buka menu **Distribusi** → klik **`+ Buat Rute / Distribusi Baru`**.
2. Pilih **Nama Lokasi / Warga Sasaran**: Dropdown terintegrasi langsung dengan data peta prediksi kekeringan yang berisiko tinggi (alamat dan koordinat GPS terisi otomatis).
3. Masukkan **Target Volume Rencana** (misal: `5000` Liter).
4. Pilih **Sumber Air Pengisian** (hanya sumber air berstatus aman/normal yang muncul).
5. Pilih **Armada** dan **Driver**.
   > [!TIP]
   > Sistem mendukung operasi **Multi-Ritase**: Anda boleh memilih truk berkapasitas 5.000 liter meskipun target kebutuhan desa mencapai 10.000 liter.
6. Klik **Simpan Permohonan**. Status awal tersimpan sebagai `menunggu_verifikasi`.

### Tahap 2: Verifikasi & Penjadwalan Tugas (Admin Kota)
1. Buka tabel Distribusi → cari data berstatus `Menunggu Verifikasi` → klik **Detail**.
2. Klik tombol **Jadwalkan Distribusi**.
3. Tentukan **Tanggal Pengiriman (*Scheduled Date*)**.
4. Sistem memeriksa ketersediaan driver dan armada. Jika armada sedang bertugas di jadwal lain, sistem mewajibkan pemilihan armada pengganti yang sedang siaga.
5. Konfirmasi verifikasi: status penugasan berubah menjadi **`Dijadwalkan`** dan status armada otomatis menjadi **`Bertugas`**.

---

## 9. Panduan Khusus Pengemudi Armada (*Driver Mobile App*)

Halaman khusus untuk pengemudi dapat diakses melalui ponsel pintar di: `/driver` atau `/driver/tasks`.

```
┌──────────────────────────────────────────┐
│ 🚛 TUGAS DISTRIBUSI HARI INI             │
│ Kelurahan Rowosari (Tandon Komunal RW 03)│
│ Volume Target: 5.000 Liter               │
│ Sumber Air: Reservoir Siranda BPBD       │
│ Status: DIJADWALKAN                      │
│                                          │
│   [▶ MULAI PENUGASAN]                    │
└──────────────────────────────────────────┘
```

### Langkah Kerja Driver:
1. **Menerima Tugas:** Masuk dengan akun driver. Dashboard akan menampilkan kartu tugas yang ditugaskan kepada Anda hari ini.
2. **Berangkat Menuju Sumber Air & Lokasi:**
   - Klik tombol **`Mulai Penugasan`** saat truk mulai bergerak. Status tugas berubah menjadi **`Dalam Proses`**.
   - Isi tangki di sumber air yang telah ditentukan.
   - Buka navigasi peta menuju alamat tandon sasaran.
3. **Penyaluran Air & Penyelesaian Tugas:**
   - Sambungkan selang tangki dan alirkan air ke penampungan warga.
   - Klik tombol **`Selesaikan Distribusi`**.
   - **Wajib Masukkan Volume Aktual (*Actual Volume Liter*):** Isikan angka liter air riil yang berhasil disalurkan (misal: `5000`).
   - Masukkan catatan serah terima (misal: *"Diterima oleh Pak RT 03, kondisi tandon penuh"*).
   - Klik **Konfirmasi Selesai**.
4. **Hasil Akhir:** Status tugas berubah menjadi **`Selesai`**, dan status armada Anda otomatis kembali menjadi **`Tersedia`** untuk tugas berikutnya.

---

## 10. Modul Khusus Superadmin (Komando Nasional)

Khusus akun dengan peran **Superadmin** (`/superadmin`):

1. **Dashboard Nasional:** Menampilkan agregat data seluruh provinsi dan kota di Indonesia, total volume terdistribusi nasional, serta peta sebaran seluruh pangkalan armada dan titik kekeringan se-Indonesia.
2. **Manajemen Kota (`/superadmin/cities`):**
   - Menambah wilayah operasional BPBD kota/kabupaten baru.
   - **Soft Delete Kota:** Menonaktifkan kota yang sudah tidak aktif tanpa menghapus riwayat audit pembukuan masa lalu.
   - **Pemulihan (*Restore*):** Mengaktifkan kembali kota yang sempat dinonaktifkan.
3. **Filter Kota Global:** Superadmin dapat berpindah (*switch*) melihat data spesifik kota tertentu atau melihat seluruh kota (Nasional) pada setiap menu aplikasi.

---

## 11. Tanya Jawab & Penanganan Masalah Lapangan (*Troubleshooting*)

### Q1: Suatu desa butuh 10.000 liter, tapi truk tangki hanya berkapasitas 5.000 liter. Bagaimana caranya?
> **Jawaban:** Gunakan skenario **Multi-Ritase** atau **Multi-Armada**:
> - **Multi-Ritase (1 Truk, 2 Putaran):** Buat tugas Rit 1 (5.000 L). Setelah driver selesai dan mengisi ulang tangki, buat tugas Rit 2 (5.000 L) untuk lokasi yang sama.
> - **Multi-Armada (2 Truk Bersamaan):** Jadwalkan Truk A (5.000 L) dan Truk B (5.000 L) pada tanggal yang sama menuju lokasi tersebut.

### Q2: Truk bawa 5.000 liter, tapi tandon warga cuma muat 3.000 liter. Sisa 2.000 liter mau dialihkan ke desa sebelah, bagaimana inputnya?
> **Jawaban:** 
> 1. Pada tugas desa pertama, driver menginput volume aktual: `3000` Liter, dan menulis catatan: *"Tandon penuh di 3.000 L, sisa 2.000 L dialihkan ke Kelurahan B"*. Selesaikan tugas desa pertama.
> 2. Admin membuatkan jadwal tugas kedua ke Kelurahan B dengan volume `2000` Liter menggunakan truk dan driver yang sama (tanpa perlu mampir isi ulang ke sumber air).
> 3. Driver menyalurkan sisa 2.000 liter di Kelurahan B dan menyelesaikan tugas dengan volume aktual `2000` Liter. Pembukuan volume air tercatat presisi 5.000 L tanpa ada data fiktif.

### Q3: Kenapa data desa kritis di dashboard tidak bertambah setelah saya memasukkan data prediksi baru?
> **Jawaban:** Periksa status verifikasi data kelurahan tersebut di menu **Peta Prediksi**. Sesuai aturan sistem, data baru berstatus `Menunggu Verifikasi`. Angka pada kartu dashboard baru akan bertambah setelah data tersebut diverifikasi oleh Admin/Petugas melalui tombol hijau **`Verifikasi Sekarang`**.

### Q4: Driver tidak bisa menemukan tombol penugasan di aplikasinya?
> **Jawaban:** Pastikan status tugas distribusi tersebut sudah diverifikasi menjadi **`Dijadwalkan`** oleh Admin Kota. Tugas yang masih berstatus `Menunggu Verifikasi` belum diteruskan ke gawai pengemudi.

---

*Dokumen ini diperbarui secara berkala mengikuti versi rilis terbaru TIRTAKu. Untuk kendala teknis sistem atau infrastruktur database, hubungi Tim Pengembang TIRTAKu.*
