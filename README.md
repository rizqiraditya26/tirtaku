# TIRTAKu 💧

**TIRTAKu** adalah platform sistem informasi kesiapsiagaan darurat kekeringan dan manajemen logistik distribusi air bersih berbasis wilayah untuk BPBD (Badan Penanggulangan Bencana Daerah).

---

## 🚀 Prasyarat Sistem

Pastikan perangkat Anda telah terpasang:
- **Node.js** versi 20.x atau lebih baru
- **npm**, **pnpm**, atau **yarn**
- Proyek **Supabase** (PostgreSQL + Supabase Auth)

---

## 🛠️ Langkah Menjalankan Web

### 1. Kloning Repositori & Masuk Direktori
```bash
git clone <url-repository>
cd tirtaku
```

### 2. Instal Dependensi
```bash
npm install
```

### 3. Konfigurasi Environment Variables
Salin berkas `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```
Buka `.env.local` dan lengkapi kredensial proyek Supabase Anda:
```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=eyJh......
SUPABASE_SERVICE_ROLE_KEY=eyJh......
```

### 4. Setup Database & Migrasi SQL
Jalankan berkas migrasi SQL yang tersedia di direktori `supabase/migrations/` secara berurutan pada menu **SQL Editor** di dashboard Supabase Anda:
1. `20261120_superadmin_and_national_schema.sql` (Skema inti & seed data)
2. `20261121_superadmin_city_soft_delete.sql`
3. `20261122_add_organization_unit_to_profiles.sql`
4. `20261122_water_source_manual_measurements_v3.sql`
5. `20261122_water_source_measurement_improvements.sql`
6. `20261122_water_source_revisions_v4.sql`
7. `20261122_simplify_drought_reports_for_testing.sql`
8. `20261123_fleet_improvements_and_soft_delete.sql`
9. `20261123_allow_normal_water_sources_for_distribution.sql`
10. `20261123_drought_predictions_rule_based.sql`
11. `20261123_fix_drought_prediction_scores_and_zero_values.sql`
12. `20261123_distribution_verification_status_and_nullable_schedule.sql`
13. `20261123_drop_fleet_vehicle_type.sql`
14. `20261123_replace_water_source_type_with_raw_water_source.sql`
15. `20261124_add_drought_prediction_verification.sql`

### 5. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka peramban (browser) dan akses:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 👥 Peran Pengguna & Rute Halaman

Sistem secara otomatis mengarahkan pengguna ke antarmuka dashboard sesuai hak akses perannya (*Role-Based Access Control*):

| Peran (*Role*) | Cakupan Wilayah | Rute Halaman Utama |
| :--- | :--- | :--- |
| **Superadmin** | Seluruh Indonesia (Nasional) | `/superadmin` |
| **Admin** | Wilayah Kota Penugasan | `/admin` |
| **Officer** (Petugas) | Wilayah Kota Penugasan | `/officer` |
| **Driver** (Pengemudi) | Tugas Armada Mandiri | `/driver` |

---

## 📜 Skrip Perintah (NPM Scripts)

- `npm run dev` : Menjalankan server pengembangan lokal (Next.js Turbopack).
- `npm run build` : Mengompilasi dan mengoptimasi aplikasi untuk *production*.
- `npm run start` : Menjalankan server *production* hasil kompilasi.
- `npm run lint` : Menjalankan ESLint untuk memeriksa kualitas kode.

---

## 📖 Panduan Penggunaan Lengkap
Untuk panduan operasional langkah demi langkah bagi setiap peran pengguna (Superadmin, Admin Kota, Petugas Lapangan, dan Sopir Truk Tangki), dokumentasi telah disediakan dalam beberapa format:
- 📄 **Markdown**: [PANDUAN_PENGGUNAAN.md](file:///Users/rizqiraditya/Sites/tirtaku/PANDUAN_PENGGUNAAN.md)
- 📑 **PDF**: [Panduan_Penggunaan_TIRTAKu.pdf](file:///Users/rizqiraditya/Sites/tirtaku/Panduan_Penggunaan_TIRTAKu.pdf) *(Siap cetak & distribusi digital)*
- 📝 **Microsoft Word (.docx)**: [Panduan_Penggunaan_TIRTAKu.docx](file:///Users/rizqiraditya/Sites/tirtaku/Panduan_Penggunaan_TIRTAKu.docx) *(Bisa diedit/disesuaikan kebutuhan instansi)*

---

## 🔒 Kebijakan & Batasan
- Aplikasi operasional pemerintahan, antarmuka dirancang konsisten dalam mode terang (*light mode*).
- Riwayat penghapusan data master (Kota, Armada) menggunakan mekanisme *Soft Delete* agar jejak audit dan riwayat distribusi tetap utuh.
