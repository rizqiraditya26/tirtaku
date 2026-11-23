# TIRTAKu — `design.md`

**Design brief UI/UX prototipe operasional non-AI**  
**Versi:** 2.2 — 22 November 2026  
**Mengikat bersama:** `Panduan_Pengembangan_Web_TIRTAKu_Versi_2.1.docx` dan `task.md`

---

## 1. Prinsip desain

TIRTAKu adalah aplikasi operasional pemerintahan/layanan publik. Antarmuka harus terasa tepercaya, tenang, informatif, dan cepat dipakai oleh admin serta petugas BPBD. Antarmuka driver harus sangat sederhana dan nyaman digunakan dari ponsel.

1. **Data-first:** tabel, status, lokasi, dan detail operasional lebih penting daripada dekorasi.
2. **Role-aware:** navigasi dan tindakan hanya menampilkan kemampuan role pengguna.
3. **Clear status:** setiap status memakai label teks; warna hanya pelengkap dan tidak menjadi satu-satunya penanda.
4. **Low-friction:** form singkat, label jelas, validasi dekat dengan field.
5. **Responsive:** admin/officer dioptimalkan untuk desktop/laptop, driver mobile-first.
6. **Honest data:** tampilkan kosong bila tidak tersedia. Pengukuran sumber air pada prototipe dicatat manual oleh petugas; jangan menampilkan sensor, data sensor, simulasi sensor, attachment, notifikasi, atau AI.
7. **Safe operations:** aksi kritis memakai konfirmasi dan pesan dampak yang jelas.

## 2. Gaya visual

### 2.1 Arah visual

- Modern civic-tech / public-service dashboard.
- Latar utama abu-abu sangat muda atau putih hangat.
- Warna identitas utama: navy/biru tua untuk navigasi dan struktur.
- Aksen cyan/teal untuk informasi air dan aksi utama.
- Hijau untuk status aman/selesai; amber untuk menunggu/waspada; merah untuk kritis/darurat/dibatalkan; slate untuk netral/nonaktif.
- Gunakan warna status secara konsisten, tetapi selalu sertakan teks status.
- Hindari neon, gradien berlebihan, glassmorphism, shadow berat, ilustrasi generik, dan kartu dekoratif berlebihan.

### 2.2 Token visual awal

| Token | Rekomendasi | Pemakaian |
|---|---|---|
| `brand-900` | `#123047` | Sidebar, heading utama, struktur. |
| `brand-700` | `#1E5A75` | Tombol primer, link aktif. |
| `aqua-500` | `#1E9BB5` | Aksen data air, grafik. |
| `surface` | `#FFFFFF` | Card, tabel, form. |
| `canvas` | `#F4F7F9` | Latar halaman. |
| `text` | `#172B3A` | Teks utama. |
| `muted` | `#667784` | Teks bantuan/metadata. |
| `border` | `#DCE5EA` | Garis dan pemisah. |
| `success` | `#23845B` | Aman, tersedia, selesai. |
| `warning` | `#B7791F` | Menunggu, waspada, proses. |
| `danger` | `#C34545` | Kritis, darurat, dibatalkan. |

Warna dapat disesuaikan dalam implementasi dengan tetap mempertahankan kontras WCAG AA. Jangan membuat badge besar untuk setiap field; status cukup berupa badge kecil dengan label.

### 2.3 Tipografi dan bentuk

- Gunakan font sans-serif sistem yang mudah dibaca (misalnya Inter jika sudah tersedia, fallback sans-serif).
- H1 halaman 24–30 px desktop; H2 18–22 px; body 14–16 px; metadata 12–13 px.
- Radius card 10–14 px; input/button 8–10 px.
- Shadow tipis hanya untuk layer yang perlu dibedakan. Border digunakan untuk tabel dan card.
- Icon: Lucide React; ikon selalu didampingi label untuk aksi penting.

## 3. Struktur layout aplikasi

### 3.1 Desktop admin/officer/superadmin

- Sidebar kiri lebar sekitar 248–264 px, dapat diciutkan.
- Brand TIRTAKu dan nama aplikasi di bagian atas.
- Navigasi dikelompokkan: Ringkasan, Operasional, Pengelolaan, Akun.
- Header konten berisi breadcrumb, nama halaman, city context (kecuali superadmin nasional), dan menu profil.
- Area konten memakai lebar fleksibel, max-width cukup luas, padding 24–32 px.
- Tabel memiliki header jelas, row hover ringan, pagination, filter, dan empty state.

### 3.2 Mobile

- Sidebar berubah menjadi drawer pada perangkat bergerak untuk admin, officer, dan superadmin.
- Driver mendapat layout mobile-first khusus tanpa sidebar dengan tab navigasi di bagian bawah (*Bottom Navigation Bar*) untuk beralih antara "Tugas Distribusi" dan "Profil & Akun".
- Filter tabel dipindah ke panel/dropdown; tabel kompleks dapat menjadi list card.
- Form satu kolom.
- Tombol aksi utama mudah dijangkau, target sentuh minimal sekitar 44 px.

### 3.3 Navigasi per role

Tautan ke halaman **Profil Pengguna** (`/profile`) dan aksi **Keluar** (*Logout*) diakses secara terpusat melalui **dropdown avatar profil di bilah atas (*headbar*)**, sehingga tidak dimasukkan ke dalam daftar menu vertikal sidebar.

Indikator Aktif Sidebar: Untuk item navigasi tingkat atas di sidebar (seperti `/admin/users` atau `/superadmin/users`), status aktif menu (*active highlight*) tetap dipertahankan saat pengguna berpindah ke sub-halaman terkait (misalnya `/users/new` dan `/users/[id]/edit`). Sementara itu, root dashboard (`/admin`, `/superadmin`) menggunakan pencocokan persis (*exact match*) agar tidak terus menyala di sub-halaman lain.

**Superadmin (Sidebar):**
- Dashboard Nasional (`/superadmin`)
- Kota (`/superadmin/cities`)
- Pengguna (`/superadmin/users`, sub-halaman: `/superadmin/users/new`, `/superadmin/users/[id]/edit`)
- Sumber Air & Pengukuran (nasional)
- Laporan (nasional)
- Armada (nasional)
- Distribusi (nasional)
- Peta

**Admin (Sidebar):**
- Dashboard (`/admin`)
- Pengguna (`/admin/users`, sub-halaman: `/admin/users/new`, `/admin/users/[id]/edit`)
- Sumber Air & Pengukuran
- Laporan
- Armada
- Distribusi
- Peta

**Officer (Sidebar):**
- Dashboard
- Sumber Air & Pengukuran
- Laporan
- Armada
- Distribusi
- Peta

**Driver (Bottom Navigation Bar):**
- Tugas Distribusi (`/driver`)
- Profil & Akun (`/profile`)

Jangan tampilkan menu Regions, Distribution Requests, Notifications, Audit Logs, atau WhatsApp Integration pada versi ini. Fitur konfigurasi parameter, pencatatan pengukuran manual, dan riwayat pengukuran menjadi bagian dari modul Sumber Air, bukan modul navigasi terpisah.

## 4. Pola komponen bersama

### 4.1 Page header

Setiap halaman operasional memiliki judul, deskripsi satu kalimat, breadcrumb bila diperlukan, dan satu tombol aksi utama di sisi kanan jika role berhak.

### 4.2 Summary card

Gunakan untuk angka ringkas yang memang bisa dihitung dari database:
- Sumber air: total dan jumlah per status.
- Laporan: total dan jumlah per status/severity.
- Armada: tersedia, bertugas, pemeliharaan.
- Distribusi: dijadwalkan, proses, selesai, dibatalkan.
- Volume: total rencana dan total aktual yang telah tercatat.

Jangan membuat card untuk pembacaan sensor, notifikasi belum dibaca, permintaan, jumlah foto, histori verifikasi, atau posisi GPS.

### 4.3 Table pattern

- Toolbar di atas tabel: pencarian, filter status, tombol tambah (jika role berhak).
- Kolom pertama berisi identitas utama; kolom terakhir berisi menu aksi sesuai role.
- Status ditampilkan dalam badge kecil + teks.
- Tanggal gunakan format lokal Indonesia dan konsisten.
- Loading, error, dan empty state harus dibedakan.
- Hapus item memakai dialog konfirmasi dengan dampak relasi bila relevan.

### 4.4 Form pattern

- Label di atas input, helper text singkat, validasi inline.
- Angka menggunakan unit eksplisit: liter, latitude, longitude.
- Latitude dan longitude harus diisi bersama atau keduanya kosong.
- Field `city_id` tidak ditampilkan untuk admin/officer/driver; server menentukan city scope.
- Field role hanya muncul pada form manajemen pengguna yang berwenang.
- `created_at`, `updated_at`, `created_by`, `distributed_at`, UUID tidak dapat diedit melalui form.

### 4.5 Feedback

- Toast untuk sukses/gagal ringan.
- Inline alert untuk kesalahan validasi bisnis (misal armada sudah punya tugas aktif).
- Dialog untuk aksi berisiko (hapus sumber/laporan/armada; nonaktifkan kota; batalkan distribusi).
- Pesan backend/database disederhanakan tanpa membocorkan stack trace, SQL, secret, atau detail internal.

## 5. Spesifikasi layar

### 5.1 Login — `/login`

- Form email dan password.
- Tombol tampil/sembunyikan password.
- Link lupa password.
- Pesan error generik yang aman.
- Redirect berdasarkan role setelah profil aktif diverifikasi di server.
- Tidak ada pendaftaran publik.

### 5.2 Dashboard nasional — `/superadmin/dashboard`

- Header “Dashboard Nasional”.
- Filter kota opsional (hanya menampilkan kota aktif dan belum terhapus untuk filter data aktif; data historis tetap menampilkan nama kota).
- KPI: jumlah kota aktif (`is_active = true AND deleted_at IS NULL`), jumlah profil aktif per role, jumlah sumber air per status, laporan per severity/status, armada per status, distribusi per status, volume rencana dan aktual tersalurkan.
- Peta sebaran titik operasional (OpenStreetMap & Leaflet).
- Tabel ringkas kota dengan status aktif/nonaktif dan ringkasan distribusi.
- Jangan mengklaim analitik risiko/prediksi.

### 5.3 Kota — `/superadmin/cities`

Tabel: nama kota, provinsi, status wilayah (badge Aktif/Nonaktif/Terhapus), koordinat geografis, jumlah data operasional (agregasi admin, tim, sumber air, armada, kekeringan, distribusi), terakhir diperbarui. Urutan default: status aktif di atas (`is_active DESC`), lalu nama kota A-Z (`name ASC`).  
Tab filter:
- **Aktif**: Menampilkan kota dengan `is_active = true AND deleted_at IS NULL`.
- **Nonaktif**: Menampilkan kota dengan `is_active = false AND deleted_at IS NULL`.
- **Terhapus**: Menampilkan kota yang telah di-soft delete (`is_active = false AND deleted_at IS NOT NULL`).
Badge jumlah item tampil pada setiap tab.  
Form: nama (wajib), provinsi (wajib), latitude opsional, longitude opsional, status.  
Aksi:
- **Edit**: Mengubah nama, provinsi, koordinat, dan status. Hanya berlaku untuk kota Aktif atau Nonaktif. Kota Terhapus tidak dapat diedit sebelum dipulihkan.
- **Aktifkan/Nonaktifkan**: Toggle switch status aktif kota. Menonaktifkan kota ditolak jika kota masih memiliki distribusi aktif berstatus `dijadwalkan` atau `proses`.
- **Hapus (Soft Delete)**: Menandai kota sebagai terhapus (`is_active = false`, `deleted_at = now()`). Tidak ada penghapusan fisik (`DELETE`). Memunculkan dialog konfirmasi dengan nama kota secara eksplisit. Soft delete ditolak oleh database jika kota masih memiliki distribusi aktif.
- **Pulihkan (*Restore*)**: Mengembalikan kota terhapus menjadi `deleted_at = NULL` dan `is_active = false` (masuk ke kategori Nonaktif; Superadmin harus mengaktifkannya kembali secara terpisah).
Integritas data historis: Profil pengguna, sumber air, laporan kekeringan, armada, dan distribusi pada kota terhapus tetap tersimpan utuh dan tidak terhapus.

### 5.4 Pengguna — `/superadmin/users` dan `/admin/users`

Ringkasan Statistik (4 Card):
- **Akun Terdaftar**: Jumlah total akun pengguna operasional.
- **Akun Aktif**: Jumlah pengguna dengan status akun aktif.
- **Akun Nonaktif**: Jumlah pengguna dengan status akun ditangguhkan/nonaktif.
- **Jumlah Role**: Menampilkan "3 Role" operasional beserta rincian sebaran peran (`Admin`, `Petugas`, `Pengemudi`). Superadmin dikecualikan sepenuhnya dari seluruh perhitungan statistik ini.

Tabel: nama pengguna & email, unit / instansi, nomor telepon, role sistem, wilayah kota (pada Superadmin), status akun, login terakhir (kolom "LOGIN TERAKHIR", diambil langsung dari `last_sign_in_at` Supabase Auth; berformat ramah pengguna: "Hari ini, [jam] WIB", "Kemarin, [jam] WIB", atau tanggal lengkap "[tgl] [bln] [thn], [jam] WIB", serta status "Belum pernah login" jika belum pernah masuk), aksi.  
Urutan default baris:
- **Admin**: Akun Administrator yang sedang login selalu diprioritaskan berada di baris paling atas (`currentAdminId` urutan pertama), disusul hierarki role (**Admin &rarr; Officer &rarr; Driver**), dan urutan sekunder tanggal dibuat `created_at DESC`.
- **Superadmin**: Diurutkan berdasarkan hierarki role (**Admin &rarr; Officer &rarr; Driver**) dan urutan sekunder `created_at DESC`.

Filter & Pencarian:
- **Admin**: Pencarian nama/email/instansi, filter role (Semua/Admin/Petugas/Driver), status akun (Semua/Aktif/Nonaktif).
- **Superadmin**: Pencarian nama/email/instansi, filter wilayah kota (Semua Kota/per kota aktif), filter role (Semua/Admin/Petugas/Driver), status akun (Semua/Aktif/Nonaktif).

Formulir Berbasis Modal (Modal Dialog Architecture):
- **Tambah Pengguna (Modal)**: Dibuka langsung melalui tombol dialog "Tambah Pengguna" di halaman `/admin/users` dan `/superadmin/users` tanpa perlu berpindah halaman:
  - Admin: Hanya dapat mendaftarkan akun `officer` atau `driver`. Wilayah operasional otomatis terkunci pada kota Admin dengan badge status informatif.
  - Superadmin: Dapat mendaftarkan akun `admin`, `officer`, atau `driver`. Dropdown wilayah penugasan hanya menampilkan kota yang aktif dan belum dihapus (`is_active = true AND deleted_at IS NULL`).
  - Password awal ditetapkan melalui Supabase Auth Admin API di server (tidak pernah disimpan di tabel `profiles`).
- **Edit Pengguna (Modal)**: Dibuka langsung melalui tombol aksi "Edit" pada baris tabel pengguna tanpa berpindah halaman:
  - Admin: Mengubah nama, unit/instansi, email, dan nomor telepon akun lapangan atau profilnya sendiri. Role dan wilayah kota berstatus *read-only* (terkunci). Sesama Admin tidak dapat saling mengedit (tombol edit di tabel berstatus *disabled* dengan tooltip peringatan).
  - Superadmin: Mengubah nama, unit/instansi, email, nomor telepon, role penugasan operasional, serta melakukan mutasi penugasan ke kota lain yang berstatus aktif dan belum dihapus (`is_active = true AND deleted_at IS NULL`).

Input Dinamis Unit / Instansi (`organization_unit` pada tabel `profiles`):
- Kolom baru `organization_unit TEXT NULL` pada tabel `profiles` untuk merepresentasikan unit penugasan atau lembaga asal pengguna:
  - **Pengemudi (Driver)**: Label dinamis **"Unit Armada / Penugasan"** (placeholder: `misal: Truk Tangki 01 / Unit Reaksi Cepat`).
  - **Petugas (Officer) & Administrator (Admin)**: Label dinamis **"Nama Instansi / Dinas"** (placeholder: `misal: BPBD Kota Semarang`, `Dinas ESDM`).
  - **Superadmin**: Menyesuaikan secara reaktif saat memilih role pada formulir tambah/edit akun.

Modal Tersedia:
- **Modal Tambah Pengguna**: Formulir cepat pendaftaran akun operasional baru langsung di atas tabel data.
- **Modal Edit Pengguna**: Formulir pembaruan data pengguna tanpa keluar dari konteks tabel.
- **Modal Detail Pengguna**: Ringkasan data akun lengkap termasuk Unit / Instansi. Pada Superadmin, menampilkan detail audit teknis internal `User ID (Auth)` dan `Dibuat Oleh (Creator ID)`. Pada Admin, informasi ID teknis ini disembunyikan untuk menjaga privasi sistem.
- **Modal Konfirmasi Status**: Konfirmasi pengaktifan atau penonaktifan akun (`is_active`). Tidak tersedia tombol hapus fisik (`DELETE`). Akun berstatus Admin atau akun yang sedang digunakan login tidak dapat dinonaktifkan oleh Admin.

Keamanan & Privasi Role:
- Role `superadmin` disembunyikan sepenuhnya dari Admin. Admin tidak mengetahui keberadaan role di atas Administrator.
- Sesama Admin dalam satu kota dapat saling melihat profil satu sama lain di tabel `/admin/users`, namun tidak dapat saling mengedit atau menonaktifkan akun.

Pembaruan Data Otomatis (*Auto-Refresh*):
- Tombol refresh manual ditiadakan. Sistem melakukan *auto-refresh* data secara reaktif saat halaman dimuat pertama kali (*initial mount*), setelah penambahan pengguna baru, setelah pembaruan data profil, serta setelah perubahan status aktif/nonaktif akun.

### 5.5 Dashboard kota — `/dashboard`

KPI: sumber air, laporan, armada, distribusi, volume rencana/aktual.  
Konten tambahan: daftar laporan terbaru, sumber air berstatus menunggu verifikasi/waspada/kritis, distribusi yang masih dijadwalkan/proses.  
Tidak ada panel sensor real-time atau notifikasi otomatis.

### 5.6 Sumber air — `/water-sources` (Bak Penampungan / Reservoir Air Bersih)

Akses: superadmin (cakupan nasional), admin, officer. Superadmin memilih kota aktif untuk filter atau membuat data; admin/officer otomatis memakai kota profilnya.

Standardisasi Fasilitas:
Seluruh titik pengambilan pasokan air truk tangki bantuan diseragamkan sebagai fasilitas **Bak Penampungan / Reservoir Air Bersih** (stasiun pengisian / hidran PDAM). Kolom `type` lama dihapus dan digantikan oleh kolom `raw_water_source` (Asal Air Baku olahan: Air Permukaan IPA, Mata Air Alami, Air Tanah Dalam / Sumur Artetis, atau Lainnya).

Kolom tabel: nama reservoir, asal air baku (badge), wilayah kota (pada Superadmin), kapasitas wadah tampung & sisa volume air, kondisi ketersediaan, status verifikasi petugas, tanggal diperbarui, aksi (lihat detail, edit, catat pengukuran, hapus/pulihkan).
Filter: asal air baku (`raw_water_source`), kondisi ketersediaan, status verifikasi, dan pencarian nama/alamat. Pada Superadmin tersedia filter status penghapusan (Aktif / Terhapus).

Tombol tambah untuk superadmin/admin/officer. Penghapusan menggunakan **Soft Delete** (`deleted_at`), dapat dilakukan oleh admin/superadmin. Pemulihan (*restore*) sumber air terhapus **hanya dapat dilakukan oleh Superadmin**.

Kondisi Ketersediaan Terpadu (menggabungkan status operasional dan kondisi pengukuran):
- `belum_diketahui` (abu-abu)
- `normal` (hijau)
- `waspada` (kuning/amber)
- `kritis` (merah/rose)

Status Verifikasi Petugas (`verification_status`):
- `menunggu_verifikasi` (kuning) — sumber baru didaftarkan atau kondisi ketersediaan fisik baru saja berubah dan memerlukan verifikasi ulang oleh petugas.
- `terverifikasi` (hijau) — petugas telah memverifikasi keabsahan kondisi fisik di lapangan.

Aksi Verifikasi Kelayakan (Tanpa Modal Status Lama):
- Menggantikan tombol modal ubah status dengan tombol aksi toggle langsung:
  - Jika berstatus `menunggu_verifikasi`: tampilkan tombol **"Verifikasi"** (mengubah status verifikasi ke `terverifikasi`).
  - Jika berstatus `terverifikasi`: tampilkan tombol **"Batalkan Verifikasi"** (mengembalikan status ke `menunggu_verifikasi`).
- Ketika kondisi ketersediaan sumber air berubah (misal hasil pembacaan baru merubah kondisi dari normal ke waspada/kritis), database otomatis mereset status verifikasi menjadi `menunggu_verifikasi`.
- Tugas distribusi air bersih hanya dapat menggunakan sumber air yang berstatus `terverifikasi` dan berkondisi `normal` (aman) serta belum dihapus (`deleted_at IS NULL`).

Detail sumber menampilkan semua data secara murni hanya-baca (*read-only*): identitas fasilitas bak reservoir, badge asal air baku, kapasitas total & volume air, grafik/progress bar keterisian bak, peta mini (jika koordinat ada), ringkasan kondisi ketersediaan terpadu, status verifikasi, kartu parameter aktif, tabel riwayat pengukuran fisik, dan tabel riwayat audit verifikasi. Semua perubahan data dan pengelolaan konfigurasi parameter dipusatkan di halaman **Edit**.

Form Tambah Sumber Air (`/water-sources/new`):
- Nama Fasilitas Reservoir (contoh: "Reservoir PDAM Kudu", "Hidran Moedal").
- Asal Air Baku (`raw_water_source`):
  1. `air_permukaan`: Air Permukaan (Sungai Kaligarang/Klambu olahan IPA PDAM)
  2. `mata_air`: Mata Air Alami Pegunungan (Moedal, Ancar, Kalidoh, Seleses)
  3. `sumur_bor`: Air Tanah Dalam (Sumur Artetis PDAM)
  4. `lainnya`: Sumber Lainnya / Campuran
- Kapasitas Wadah Tampung / Reservoir (`capacity_liter`): Wajib diisi (liter, > 0).
- Alamat & Koordinat Latitude/Longitude (opsional).
- Parameter Pengukuran Awal:
  - Parameter pengukuran tunggal: Ketinggian Muka Air Bak (`water_level` dalam `cm`/`m`). Tidak ada opsi pilihan volume air untuk pengukuran.
  - Kompatibel langsung dengan sensor ultrasonik tahan air (JSN-SR04T) yang dipasang di mulut/tutup bak reservoir.
- Saat disimpan, sistem otomatis mengonfigurasi parameter yang sesuai dan mencatat data saat ini sebagai pembacaan awal di `water_source_readings`. Status awal otomatis `menunggu_verifikasi`.

Form Edit Sumber Air & Konfigurasi Parameter (`/water-sources/[id]/edit`):
- Memusatkan seluruh perubahan data: informasi umum sumber air (nama, asal air baku, kapasitas, koordinat) serta panel konfigurasi parameter (TMA `water_level`, atur satuan `cm`/`m`, ubah ambang batas waspada/kritis, dan aktif/nonaktifkan parameter).

Halaman Baru Pencatatan Pengukuran (`/water-sources/[id]/measurements/new`):
- Halaman formulir khusus untuk mencatat hasil pemeriksaan fisik lapangan berkala (pembacaan TMA bak dengan JSN-SR04T atau manual).
- Navigasi tombol pintas "Catat Pengukuran" disematkan langsung pada kolom aksi tabel daftar sumber air dan bilah atas halaman detail sumber air.

### 5.6.1 Konfigurasi parameter pengukuran

Akses:
- **Superadmin:** melihat dan mengelola konfigurasi seluruh kota, termasuk kota nonaktif/terhapus sesuai akses nasional. Saat membuat konfigurasi, pilih sumber air yang valid; jangan membuat konfigurasi untuk sumber air yang tidak dapat diakses.
- **Admin:** melihat dan mengelola konfigurasi sumber air di kota sendiri.
- **Officer / Petugas BPBD:** melihat dan mengelola konfigurasi sumber air di kota sendiri.
- **Driver / Sopir:** tidak memiliki akses ke halaman, data, maupun endpoint pengelolaan konfigurasi.

Hak akses konfigurasi untuk Superadmin, Admin, dan Officer meliputi melihat, membuat, mengubah, mengaktifkan, dan menonaktifkan konfigurasi. Hak akses tetap divalidasi di server dan RLS. City scope Admin/Officer ditentukan dari profil server, bukan dari `city_id` yang dikirim browser.

Gunakan tabel `water_source_measurement_configs`. Satu sumber air dapat memiliki beberapa parameter aktif, tetapi satu parameter hanya boleh memiliki satu konfigurasi per sumber air sesuai unique constraint `(water_source_id, parameter)`.

Pemetaan parameter untuk Bak Reservoir:
| Fasilitas Sumber Air | Parameter yang diizinkan | Satuan | Arah Threshold |
|---|---|---|---|
| `Bak Penampungan / Reservoir` | `water_level` (Tinggi Muka Air - TMA) | `cm` atau `m` | `lower_is_worse` |
| `Bak Penampungan / Reservoir` | `volume` (Volume Air Tersedia) | `liter` | `lower_is_worse` |

Arah ambang batas:
- `lower_is_worse`: nilai yang lebih rendah menunjukkan air surut/kondisi lebih buruk (berlaku untuk seluruh parameter bak reservoir).

Ambang batas waspada dan kritis dapat dikonfigurasi sesuai tinggi atau kapasitas bak. `warning_threshold > critical_threshold`.

Jika parameter sudah memiliki pembacaan, perubahan `parameter`, `unit`, atau `threshold_direction` dapat dibatasi oleh database. UI harus menampilkan pesan yang mudah dipahami dan tidak mencoba mengakali constraint. Perubahan nilai threshold tetap mengikuti aturan validasi database. Konfigurasi nonaktif tidak dipakai dalam ringkasan kondisi keseluruhan.

### 5.6.2 Pencatatan pengukuran manual

Akses: Superadmin, Admin, dan Officer sesuai cakupan kota masing-masing. Driver tidak boleh melihat atau memasukkan pengukuran.

Gunakan tabel `water_source_readings`. Pengukuran dimasukkan manual oleh petugas; tidak ada integrasi sensor, perangkat IoT, MQTT, ESP32, maupun simulasi sensor pada prototipe ini.

Form pengukuran menampilkan sumber air dan parameter aktif yang sesuai, nilai pengukuran, waktu pengukuran, serta catatan opsional. `recorded_by` diisi dari pengguna yang terautentikasi di server; jangan menerima identitas petugas dari browser. `availability_condition` dihitung oleh trigger database ketika pembacaan disimpan; jangan dihitung atau dipercaya hanya dari input frontend.

Untuk parameter `volume`, database memperbarui `water_sources.current_volume_liter` berdasarkan pembacaan volume terbaru yang sah. Jangan memperbarui volume secara terpisah dari aplikasi. Pengukuran lama tidak boleh menimpa volume yang lebih baru.

Riwayat pembacaan bersifat immutable: aplikasi hanya membuat pembacaan baru; tidak menyediakan edit atau hapus pembacaan yang sudah tersimpan. Jika ada kesalahan, masukkan pembacaan koreksi baru dengan catatan yang jelas.

### 5.6.3 Ringkasan kondisi dan riwayat

Gunakan view `water_source_availability_summary` untuk menampilkan kondisi keseluruhan setiap sumber air berdasarkan pembacaan terbaru dari setiap konfigurasi parameter aktif.

Aturan agregasi:
- Jika tidak ada pembacaan untuk seluruh parameter aktif: `belum_diketahui`.
- Jika ada minimal satu parameter `kritis`: kondisi keseluruhan `kritis`.
- Jika tidak ada `kritis`, tetapi ada minimal satu `waspada`: kondisi keseluruhan `waspada`.
- Jika seluruh pembacaan parameter terbaru yang tersedia `normal`: kondisi keseluruhan `normal`.
- Tampilkan `active_parameter_count`, `measured_parameter_count`, dan `latest_measured_at` bila diperlukan agar kekurangan pembacaan tidak tersembunyi.

Kondisi hasil pengukuran **bukan** status operasional `water_sources.status`. Sistem tidak boleh otomatis mengubah status operasional berdasarkan pembacaan. Petugas yang berwenang tetap menentukan status operasional melalui alur perubahan status yang mewajibkan alasan.

Gunakan `water_source_status_history` untuk menampilkan riwayat perubahan status operasional. Riwayat pembacaan berasal dari `water_source_readings`. Jangan menyamakan kedua jenis riwayat tersebut.

### 5.7 Laporan — `/reports` (Disederhanakan untuk Pengujian)

Akses: superadmin (cakupan nasional), admin, officer. Superadmin memilih kota untuk filter/tulis; admin/officer memakai kota profil.

Nama UI: “Laporan Masuk / Aduan Kekeringan”; nama tabel tetap `drought_reports`.  
Kolom tabel list:
1. **Kontak Pelapor**: Nama pelapor dan nomor telepon.
2. **Alamat / Lokasi Aduan**: Alamat lengkap lokasi aduan (+ nama kota untuk superadmin).
3. **Kondisi Debit**: Debit air yang keluar (`kecil`, `sedang`, `besar`).
4. **Status Verifikasi**: Status verifikasi saat ini (`menunggu_verifikasi`, `terverifikasi`, `ditolak`).
5. **Waktu Dibuat**: Tanggal dan jam pembuatan dengan format ramah pengguna ("Hari ini, [jam] WIB", "Kemarin, [jam] WIB", atau "[tgl] [bln] [thn], [jam] WIB").
6. **Aksi**: Tombol untuk melihat detail laporan via modal serta tombol cepat verifikasi / tolak.

Status laporan:
- `menunggu_verifikasi` (default saat laporan baru dibuat)
- `terverifikasi`
- `ditolak`

Form input laporan pengujian:
- **Nama Pelapor** (`reporter_name`): Wajib.
- **Nomor Telepon** (`reporter_phone`): Wajib.
- **Alamat Lengkap** (`address`): Wajib.
- **Kondisi Debit Air** (`water_discharge_condition`): Pilihan `kecil`, `sedang`, `besar` (Wajib).
- **Deskripsi Laporan** (`description`): Catatan detail/keluhan tambahan (Opsional).
- *Catatan:* Input koordinat peta ditiadakan pada mode pengujian ini. `severity` otomatis terisi `'sedang'` secara bawaan di database.

Detail & Alur Aksi:
- Laporan yang dibuat hanya bisa dilihat detailnya melalui **Modal Dialog** kemudian diverifikasi (mengubah status menjadi `terverifikasi`) atau ditolak (mengubah status menjadi `ditolak`).
- Laporan **dilarang dihapus** (tidak ada aksi hapus laporan).
- Tidak ada form edit rumit pada versi pengujian ini.
- Tidak ada upload lampiran, timeline riwayat, kategori, kanal, atau prioritas pada versi ini.

### 5.8 Armada — `/fleets`

Akses: superadmin (cakupan nasional), admin, officer. Superadmin dan admin dapat menambah/menghapus (soft delete) armada sesuai RLS; officer membaca/mengubah.

Tampilan antarmuka daftar armada:
- **Baris Filter & Aksi**: Pill filter status armada (`Semua Armada`, `Siaga`, `Dalam Rute`, `Terhapus [khusus Superadmin]`), dropdown filter kota (khusus Superadmin), dan tombol `+ Tambah Armada Tangki`.
- **Pencarian Full Width (`w-full`)**: Input pencarian plat nomor, lembaga pemilik, atau lokasi pangkalan membentang satu baris penuh halaman.
- **Kartu Armada**:
  - Lembaga Pemilik (badge) & Status Operasional (`Siaga`, `Dalam Rute`, `Pemeliharaan`, `Terhapus`).
  - Judul Kode/Nomor Polisi Truk (`plate_number`).
  - Subtitle kapasitas air bersih (`Kapasitas: X.XXX L`, tanpa nama sopir karena pengemudi ditetapkan dinamis pada jadwal distribusi).
  - Penugasan Saat Ini (tujuan distribusi aktif atau lokasi pangkalan standby).
  - Sisa BBM: Menampilkan jumlah sisa BBM dan kapasitas maksimal BBM (contoh: `75 L / 100 L (75%)`) beserta bar persentase visual.
  - Aksi: Lihat Detail Armada (membuka Modal View), Ubah Data (Modal Edit), Hapus (Soft Delete), dan Pulihkan (Restore khusus Superadmin).
- **Modal View Detail Armada**: Menampilkan rincian lengkap kendaraan meliputi plat nomor, lembaga pemilik, kapasitas air, pangkalan, informasi BBM (kapasitas, sisa, konsumsi/km), status penugasan saat ini, serta waktu dibuat & diperbarui.

Status operasional:
- Tersedia, Bertugas, Pemeliharaan. Armada baru hanya boleh dimulai sebagai Tersedia atau Pemeliharaan; Bertugas memerlukan distribusi aktif.

Form tambah & edit armada:
- **Kode / Nomor Polisi Truk** (wajib).
- **Lembaga Pemilik** (inputan teks, contoh: BPBD, PDAM, PMI).
- **Kapasitas Tangki Air** (liter, wajib angka positif > 0).
- **Lokasi Pangkalan** (inputan teks lokasi pos/pangkalan).
- **Kapasitas BBM** (liter, wajib diisi, angka positif > 0).
- **BBM Tersedia / Sisa BBM** (liter, wajib diisi, angka non-negatif >= 0 dan kapasitas BBM > sisa BBM).
- **Konsumsi BBM** (per km, misal: liter/km, wajib diisi, angka positif > 0).
- **Status Operasional**: Pilihan Tersedia atau Pemeliharaan (status Bertugas diatur otomatis oleh sistem penugasan distribusi).
*(Catatan: Input jenis kendaraan ditiadakan dan ditetapkan default sebagai Truk Tangki).*

Soft Delete & Pemulihan (Restorasi):
- Operasi hapus armada menerapkan **soft delete** dengan mengisi kolom `deleted_at`.
- Penghapusan fisik (*hard delete*) ditolak langsung oleh trigger database `trg_prevent_fleet_physical_delete`.
- Soft delete otomatis ditolak bila armada masih memiliki penugasan distribusi aktif (`dijadwalkan` atau `proses`).
- Hanya **Superadmin** yang berwenang melihat armada yang telah terhapus dan melakukan pemulihan (*restore*) melalui fungsi RPC `public.restore_fleet(UUID)`.
- Pengemudi tidak ditampilkan di kartu armada karena penugasan bersifat fleksibel per jadwal distribusi air (Tahap 8).

### 5.9 Distribusi — `/distributions`

Akses: superadmin (cakupan nasional), admin, officer. Superadmin memilih kota aktif saat membuat distribusi; admin/officer memakai kota profil.

Kolom tabel: kode/ID ringkas, tujuan, driver, armada, sumber air, tanggal jadwal, volume rencana, volume aktual, status, dan aksi (hanya view detail). Aksi penjadwalan (untuk status menunggu verifikasi) dan pembatalan distribusi hanya dapat diakses melalui dialog modal view detail.  
Filter: status (`Semua`, `Menunggu Verifikasi`, `Dijadwalkan`, `Dalam Proses`, `Selesai`, `Dibatalkan`), tanggal, driver, kota (superadmin).  
Detail menampilkan seluruh field distribusi dan tautan ke sumber/laporan/armada/driver bila relasi masih ada.  
Fleksibilitas Kapasitas Armada: Diperbolehkan memilih armada dengan kapasitas tangki di bawah target volume realisasi (mendukung operasi bertahap / multi-ritase).

Form buat rute baru (`/distributions/new`):
- Nama Lokasi / Warga Tujuan: Dropdown wilayah yang mengambil data dari peta prediksi risiko kekeringan (`drought_predictions`), diurutkan berdasarkan peluang kekeringan tertinggi di urutan teratas.
- Pengisian otomatis alamat lengkap, latitude, dan longitude berdasarkan wilayah yang dipilih (dapat disunting manual oleh pengguna).
- Volume rencana (liter).
- Driver aktif satu kota (dapat dipilih bersamaan di beberapa draf menunggu verifikasi).
- Armada tersedia satu kota (dapat dipilih bersamaan di beberapa draf menunggu verifikasi).
- Sumber air aman atau normal satu kota.
- Laporan terkait (opsional).
- Catatan operasional.
(Catatan: Inputan Tanggal Jadwal dihapus saat pembuatan rute baru; tanggal ditentukan saat tahap verifikasi/penjadwalan).

Status awal: “Menunggu Verifikasi” (`menunggu_verifikasi`).
- Pada status ini, armada tetap berstatus 'tersedia' dan pengemudi belum dikunci eksklusif sehingga dapat dipilih pada jadwal draft lain.
- Pada tahap verifikasi: Admin/Officer/Superadmin melihat data, lalu dapat memilih "Jadwalkan Distribusi" atau "Batalkan".
- Saat menjadwalkan: Pengguna menentukan tanggal jadwal (`scheduled_date`), dan memilih/mengganti driver atau armada apabila driver/armada yang sebelumnya dipilih sudah digunakan oleh jadwal lain yang berstatus `dijadwalkan` atau `proses`.
- Setelah dijadwalkan, status berubah menjadi `dijadwalkan`, armada disinkronkan menjadi `bertugas`, dan tugas muncul di menu tugas driver terkait.

### 5.10 Tugas driver — `/driver/tasks`

- Tampilan mobile-first dengan bilah navigasi bawah (*Bottom Navigation Bar*) untuk akses jempol yang ergonomis antara "Tugas Distribusi" dan "Profil & Akun".
- Tampilkan tugas milik driver yang sedang login saja.
- Kartu tugas menampilkan tujuan, alamat, jadwal, volume rencana, sumber, armada, status.
- Tampilkan tombol mulai/proses hanya untuk status dijadwalkan; tombol selesaikan hanya saat proses.
- Form selesai meminta volume aktual > 0 dan catatan opsional.
- Tidak ada tombol pembatalan bagi driver.
- Setelah selesai, distribusi menjadi terminal dan armada dapat dikembalikan tersedia sesuai aturan database.
- Tidak ada GPS/live map, upload bukti, tahapan perjalanan tambahan, atau riwayat log.

### 5.11 Peta Prediksi Risiko Kekeringan (LightGBM + SHAP Proxy)

Halaman ini menggantikan peta operasional sebelumnya di rute `/map`, `/admin/map`, `/officer/map`, dan `/superadmin/map`, serta diintegrasikan ke dalam Dashboard:

#### A. Header, Pengatur Horizon Waktu, dan Filter Tingkat Risiko
- **Judul Utama**: `Peta Prediksi Risiko Kekeringan (LightGBM + SHAP)`
- **Subjudul**: `Prakiraan peluang kehabisan air bersih per desa untuk horizon 7, 14, dan 21 hari`
- **Horizon Selector Bar**:
  - Tombol pilihan horizon: `[ 7 Hari Ke Depan ]`, `[ 14 Hari Ke Depan ]`, `[ 21 Hari Ke Depan ]`.
  - State aktif: background biru primer `#0284c7`, teks putih, font semi-bold.
  - State tidak aktif: background abu-abu terang `#f1f5f9`, border halus, hover interaktif.
  - Label model: `Model: LightGBM v2.4 (Rule-Based Proxy) • PR-AUC: 0.84`.
- **Aksi Tambah/Perbarui Parameter**: Tombol untuk membuka form modal input data parameter per kelurahan/desa.
- **Filter Interaktif Tingkat Risiko (Pada Header Peta)**:
  - Tombol filter reaktif berbentuk pill: `Semua ({count})`, `Darurat (≥85%)` (merah), `Tinggi (70-84%)` (oranye), `Sedang (50-69%)` (biru), `Rendah (<50%)` (hijau).
  - Setiap pill memiliki counter dinamis yang mencerminkan jumlah wilayah pada horizon waktu yang sedang aktif.
  - Mengklik tombol filter langsung menyaring titik marker di peta Leaflet dan kartu kelurahan di panel kiri secara reaktif.

#### B. Panel Daftar Wilayah Berisiko (Kiri)
- **Judul Bagian**: `Klik Wilayah untuk Melihat Penjelasan Faktor Risiko (SHAP)`
- **Indikator Jumlah**: Menampilkan status dinamis (misal: `4 kelurahan terdaftar` atau `1 dari 4 kelurahan` saat filter aktif).
- **Daftar Kartu Kelurahan**:
  - Kartu menampilkan:
    * Badge Peluang: warna sesuai tingkat risiko (`Peluang 92%` merah/rose, `Peluang 88%` merah muda, `Peluang 79%` amber, `Peluang 64%` biru muda).
    * Label Horizon di pojok kanan kartu (misal: `7 Hari`, `14 Hari`, `21 Hari`).
    * Nama Wilayah: font bold (misal: `Kel. Pongangan, Gunungpati`).
    * Profil Sumber Air: teks muted (misal: `Sumur Gali & Mata Air (68%)` atau `Air PDAM`).
    * HTH aktual wilayah (misal: `HTH: 4 hari`).
    * Tombol pintas aksi `Edit Parameter` pada setiap kartu.
  - Interaksi: Klik pada kartu akan memilih kelurahan tersebut, menyorot batas kartu dengan border biru aksen (`border-2 border-sky-500`), mengarahkan peta ke koordinat kelurahan, dan memperbarui rincian faktor pendorong di Panel Kanan.
  - Empty State: Menampilkan pesan informatif jika tidak ada wilayah yang cocok dengan kategori filter risiko pada horizon aktif, disertai tombol reset filter 1-klik.

#### C. Panel Explainable AI (SHAP Breakdown) (Kanan)
- **Tag Subjudul**: `EXPLAINABLE AI (SHAP)` berwarna aksen teal/cyan.
- **Badge Status Peluang**: di kanan atas panel (misal: `Peluang 17% (21 Hari)`).
- **Nama Wilayah Terpilih**: Heading 3 bold beserta tombol pintas `Edit Parameter` dan `Hapus`.
- **Deskripsi Ringkas**: `Kontribusi faktor pendorong utama mengapa wilayah ini diprediksi kehabisan air:`.
- **Bar Kontribusi Faktor Risiko (SHAP Contributions)**:
  1. `Hari Tanpa Hujan (HTH: xx hari)` $\rightarrow$ Bar warna Coral/Rose (`#f43f5e`), nilai persentase `+xx%`.
  2. `Laporan Warga WA (Debit Kecil: xx laporan)` $\rightarrow$ Bar warna Oranye (`#f97316`), nilai persentase `+xx%`.
  3. `Ketergantungan Sumur Dangkal (xx% • 100% PDAM jika 0%)` $\rightarrow$ Bar warna Biru (`#0ea5e9`), nilai persentase `+xx%`.
  4. `Anomali Hujan CHIRPS (-xx%)` $\rightarrow$ Bar warna Indigo/Ungu (`#6366f1`), nilai persentase `+xx%`.
  * Normalisasi kontribusi faktor SHAP dinamis yang proporsional sesuai horizon aktif (7d, 14d, 21d).
  * Lebar bar visual murni mencerminkan persentase kontribusi (tanpa pengali `* 2` di CSS), sehingga wilayah aman tidak mengalami saturasi visual (mentok 100%).
- **Tombol Ubah Parameter**: Tombol aksi lebar penuh di bawah daftar bar untuk membuka modal edit parameter.
- **Kotak Catatan Validasi**:
  - Latar abu-abu sangat muda/putih bergaris tepi halus.
  - Teks penjelasan: `Catatan Validasi: Skor ini menggabungkan data satelit CHIRPS (anomali hujan), peringatan 10-harian BMKG, dan laporan debit warga via WhatsApp.`

#### D. Peta Spasial Risiko Kekeringan
- **Visualisasi Marker Wilayah**:
  - Marker lingkaran interaktif dengan warna sesuai peluang risiko:
    * Merah (`#e11d48`): Peluang $\ge 85\%$ (Darurat)
    * Oranye (`#f59e0b`): Peluang $70\% - 84\%$ (Tinggi)
    * Biru/Kuning (`#0ea5e9`): Peluang $50\% - 69\%$ (Sedang)
    * Hijau (`#10b981`): Peluang $< 50\%$ (Rendah)
  - Satu kali klik pada titik marker langsung membuka popup deskripsi wilayah beserta tombol `✏️ Edit Parameter` tanpa memerlukan klik ganda.
- **Stabilitas Layout & Anti-Scroll**:
  - Kontainer Leaflet menggunakan tinggi pas 100% (`w-full h-full z-10`) tanpa `min-h-[500px]`, dan pembungkus peta memiliki `overflow-hidden`.
  - Header judul dan bar filter peta diberi `shrink-0` sehingga tidak akan hilang atau terdorong ke atas saat peta atau marker diklik.
- **Pembatasan Geografis Ketat (`maxBounds` & `maxBoundsViscosity: 1.0`)**:
  - Admin & Officer terkunci hanya pada wilayah kota administrasinya (`maxBounds` radius kota ~25-30 km, `minZoom: 11`). Pengguna tidak dapat menggeser peta atau memperkecil (zoom-out) keluar dari kota kerjanya.
  - Superadmin mencakup batas teritorial Indonesia (`INDONESIA_BOUNDS`, `minZoom: 5`). Pengguna tidak dapat menggeser peta atau zoom-out ke luar wilayah negara Indonesia.

#### E. Form Input / Edit Parameter Prediksi Kelurahan
- **Modal Input & Edit**:
  - Bersih dari data mock dummy awal (semua input kosong saat form baru dibuka).
  - Tombol dummy "Gunakan Titik Tengah Kota" ditiadakan.
  - Bidang input:
    * Nama Kelurahan/Desa & Kecamatan
    * Koordinat Latitude & Longitude (otomatis mengenali paste format `lat, lng`)
    * Jenis / Profil Sumber Air Warga (contoh: Air PDAM, Sumur Gali, Mata Air)
    * Hari Tanpa Hujan (HTH dalam satuan hari, >= 0)
    * Jumlah Laporan Warga via WhatsApp (satuan laporan, >= 0)
    * Anomali Hujan Satelit CHIRPS / BMKG (satuan persentase, misal `-30%`)
    * Ketergantungan Sumur Dangkal (angka 0 - 100%, panduan: isi 0 jika warga 100% menggunakan PDAM)
  - Penanganan nilai 0 ketat: nilai 0 tidak kembali ke default 50.
  - Perhitungan probabilitas horizon 14 hari dan 21 hari menggunakan proyeksi hari kering ilmiah (HTH +7 hari pada 14d, HTH +14 hari pada 21d), bukan lompatan gap flat, sehingga wilayah aman berpipa PDAM tetap berada pada kategori aman/waspada rendah.
  - Tiga titik akses pengubahan: tombol pada kartu kelurahan, tombol pada panel Explainable AI SHAP, dan tombol pada popup marker peta.

#### F. Integrasi Dashboard
- Dashboard utama menampilkan ringkasan peta prediksi risiko kekeringan berdampingan dengan indikator kesiapan sumber air dan armada tangki.

### 5.12 Profil — `/profile`

- Nama lengkap, nomor telepon, email login (read-only bila diambil dari Auth).
- Edit nama/telepon.
- Ubah password melalui Supabase Auth.
- Role, kota, status aktif, pembuat akun, UUID dan timestamp read-only.

## 6. Interaksi dan state

- Semua tabel perlu loading, error, empty, dan populated states.
- Form perlu disabled state selama submit dan mencegah double submit.
- Setelah mutation berhasil, refresh data sumber dan ringkasan terkait.
- Tampilkan konfirmasi bila perubahan mengubah status operasional.
- Jika database menolak constraint, tampilkan alasan yang dapat dipahami (misal sumber bukan aman, driver sudah memiliki tugas aktif, kapasitas tidak valid, volume aktual belum diisi).
- Jangan optimistically menampilkan perubahan sebagai sukses sebelum server menerima hasil.

## 7. Responsivitas dan aksesibilitas

- Target desktop minimum 1280 px untuk layout penuh; tablet 768 px; mobile 360 px.
- Tidak boleh ada horizontal overflow global. Tabel dapat memakai scroll container lokal pada layar sempit.
- Form harus satu kolom di mobile.
- Setiap input memiliki label; status punya teks; ikon aksi memiliki accessible label.
- Focus ring terlihat dan urutan keyboard logis.
- Kontras teks utama terhadap latar minimal WCAG AA.
- Dialog dapat ditutup dengan Escape dan fokus kembali ke pemicu.

## 8. Data, format, dan istilah

- Format tanggal: Bahasa Indonesia, misalnya `21 Nov 2026` atau format tanggal penuh sesuai konteks.
- Format waktu menggunakan zona waktu aplikasi yang konsisten; simpan timestamptz dari database.
- Format volume: pemisah ribuan dan satuan `L`/`liter`.
- Istilah role untuk UI: Superadmin, Admin, Petugas BPBD, Sopir.
- Istilah status menggunakan terjemahan UI di atas, tetapi nilai yang dikirim ke database harus persis sesuai check constraint.
- Jangan tampilkan UUID penuh kecuali pada layar diagnostik admin.

## 9. Komponen yang disarankan

- `AppShell`, `Sidebar`, `MobileNav`, `Topbar`, `PageHeader`, `Breadcrumbs`.
- `RoleGate` untuk pengalaman UI; tidak menggantikan server guard.
- `StatusBadge`, `MetricCard`, `DataTable`, `FilterBar`, `EmptyState`, `ErrorState`, `LoadingSkeleton`.
- `ConfirmDialog`, `FormField`, `CoordinateFields`, `NumericInput`, `DateInput`.
- `SourceStatusPanel`, `MeasurementConditionBadge`, `MeasurementConfigForm`, `ManualReadingForm`, `ReadingHistoryTable`, `ReportSeverityBadge`, `FleetStatusBadge`, `DistributionStatusStepper` (stepper hanya dua status proses aktif dan final; jangan berpura-pura ada tahapan yang tidak disimpan).
- `MapView` dan marker hanya dari koordinat yang tersedia.

## 10. Larangan visual/fungsional

Jangan tampilkan:
- Grafik atau data sensor/level air yang diklaim berasal dari sensor.
- Integrasi sensor, simulasi sensor, MQTT, ESP32, atau pembacaan otomatis.
- Riwayat verifikasi yang tidak didukung data.
- Riwayat progres detail atau log perjalanan.
- Bukti foto/attachment.
- Kategori/channel/priority laporan yang tidak tersimpan.
- Wilayah bertingkat kecamatan/kelurahan/RW.
- Permintaan distribusi terpisah.
- Posisi armada/GPS.
- Notifikasi, audit-log, AI, prediksi, rekomendasi rute otomatis.

Jika ada kebutuhan fitur di atas, tandai sebagai backlog perubahan schema dan minta persetujuan sebelum implementasi.
