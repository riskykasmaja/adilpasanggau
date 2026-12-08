# Panduan Instalasi & Deployment Lengkap — ADIL PA Sanggau (`v0.1.0-beta.1`)

**ADIL — Antrean Dinamis & Integrasi Lokasi**  
Pengadilan Agama Sanggau (Mahkamah Agung Republik Indonesia)  
Hak Cipta © 2026 Pengadilan Agama Sanggau · Pencipta (Hak Moral): **Nisrina Hasna' Husnia & Tim Inovasi Pengadilan Agama Sanggau**

---

## 1. Spesifikasi Minimal Hosting / Server

Aplikasi ini dirancang agar **berjalan penuh di Shared Hosting cPanel standar** maupun VPS/Server Lokal tanpa perlu instalasi Node.js di server produksi (seluruh aset hasil build React/Vite sudah tersedia di folder `public/`).

| Komponen | Kebutuhan Minimal | Rekomendasi Produksi |
| :--- | :--- | :--- |
| **PHP** | **PHP 8.1+** | **PHP 8.2 / 8.3** |
| **Ekstensi PHP** | `pdo`, `pdo_mysql` (atau `pdo_sqlite`), `json`, `openssl`, `curl`, `zip` | Aktifkan `mbstring` & `zip` + `curl` (wajib untuk Auto-Update GitHub) |
| **Basis Data Aplikasi** | MySQL 5.7+ / MariaDB 10.3+ (atau SQLite 3 untuk uji lokal) | MariaDB 10.6+ / MySQL 8.0 |
| **Basis Data SIPP** | MariaDB 5.5+ / MySQL 5.5+ (**100% Read-Only**) | Akun Read-Only via [`database/sipp_least_privilege.sql`](database/sipp_least_privilege.sql) |
| **Web Server & HTTPS** | Apache (`mod_rewrite`, `mod_headers`) atau Nginx + **HTTPS (SSL)** | **Wajib HTTPS** agar browser HP mengizinkan **GPS Geolocation** & **Kamera QR** |

> **Catatan Penting HTTPS:**  
> Fitur **Auto Check-In GPS** dan **Pindai QR Kamera** hanya diizinkan oleh browser modern (Chrome Android / Safari iOS) pada origin **HTTPS** (kecuali `http://127.0.0.1` / `localhost` saat pengujian lokal). Pastikan SSL/AutoSSL aktif pada domain hosting.

---

## 2. Repositori Sumber (Beta Publik vs Arsip Privat)

- **Rilis Beta Publik (sumber Auto-Update Admin):** `https://github.com/riskykasmaja/adilpasanggau`
- **Repositori Privat:** `https://github.com/riskykasmaja/adil`

> File sensitif (`.env`, basis data SQLite `storage/*.sqlite`, log, dan cache) **tidak pernah ada di GitHub**. Seluruh rahasia disiapkan langsung di server melalui berkas `.env`.

---

## 3. Instalasi di Shared Hosting / cPanel (Langkah Demi Langkah)

### Langkah 1 — Unduh & Unggah Kode ke Hosting
Anda dapat mengunggah melalui **Git Version Control cPanel** atau mengunduh ZIP dari GitHub (`https://github.com/riskykasmaja/adilpasanggau/archive/refs/heads/main.zip`), lalu ekstrak ke folder aplikasi (misalnya `/home/user/public_html/` atau subdomain `/home/user/adil.pa-sanggau.go.id/`).

- **Pilihan DocumentRoot (Disarankan):** Arahkan DocumentRoot subdomain di cPanel ke folder **`.../public`**.
- **Jika DocumentRoot Terkunci di Root Folder (`public_html/`):** Tidak masalah — file root [`.htaccess`](.htaccess) sudah otomatis melindungi folder sensitif (`src/`, `config/`, `storage/`, `.env`, `bootstrap/`) dengan HTTP `403` dan meneruskan akses web ke `public/` secara transparan.

### Langkah 2 — Buat Basis Data MySQL di cPanel
1. Buka menu **MySQL® Databases** di cPanel.
2. Buat 1 database aplikasi, misalnya `pa_sanggau_adil`.
3. Buat 1 user database (misalnya `pa_sanggau_app`) dengan kata sandi kuat, lalu beri **ALL PRIVILEGES** ke database `pa_sanggau_adil`.
4. Buka **phpMyAdmin**, pilih database `pa_sanggau_adil`, klik tab **Import**, lalu impor berkas [`database/schema_mysql.sql`](database/schema_mysql.sql).

### Langkah 3 — Siapkan Konfigurasi `.env`
Salin `.env.example` menjadi `.env` di folder root aplikasi (sejajar dengan `public/` dan `src/`):

```bash
cp .env.example .env
```

Jika menggunakan File Manager cPanel, duplikat `.env.example` menjadi `.env`, klik **Permissions** menjadi `0600` (atau `0640`), lalu isi baris-baris kunci berikut:

```dotenv
APP_NAME="ADIL — Antrean Dinamis & Integrasi Lokasi"
APP_SATKER="Pengadilan Agama Sanggau"
APP_SATKER_CODE="PA.Sgu"
APP_ENV=production
APP_TIMEZONE=Asia/Jakarta
APP_URL=https://adil.pa-sanggau.go.id

# WAJIB diisi masing-masing 64 karakter hex acak (contoh: hasil `openssl rand -hex 32`)
APP_KEY=isi_64_karakter_hex_acak_unik_disini
QR_SECRET=isi_64_karakter_hex_acak_unik_lainnya_disini

# Database Aplikasi ADIL (MySQL)
DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=pa_sanggau_adil
DB_USER=pa_sanggau_app
DB_PASS=kata_sandi_db_adil
DB_CHARSET=utf8mb4

# Konfigurasi Awal Admin (wajib minimal 12 karakter kuat!)
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=GantiDenganSandiKuatMin12Karakter!
SEED_ADMIN_NAME="Admin Kepaniteraan PA Sanggau"

# Sumber Auto-Update GitHub (Admin Only di /petugas)
GITHUB_UPDATE_REPO=riskykasmaja/adilpasanggau
GITHUB_UPDATE_BRANCH=main
GITHUB_UPDATE_TOKEN=
```

> **Membuat Kunci Acak 64 Karakter Hex:**
> - Melalui Terminal/SSH: jalankan `openssl rand -hex 32` dua kali (satu untuk `APP_KEY`, satu untuk `QR_SECRET`).
> - Melalui PHP CLI: `php -r 'echo bin2hex(random_bytes(32))."\n";'`

### Langkah 4 — Hubungkan Basis Data SIPP (**100% Read-Only**)
ADIL mendukung 3 mode pada `.env` melalui `SIPP_ACCESS_MODE`:

1. **`SIPP_ACCESS_MODE=view` (Direkomendasikan jika database ADIL & SIPP berada di 1 server MariaDB/MySQL):**
   - Buat SQL View `v_sipp_jadwal_pihak_hari_ini` di database ADIL (melihat langsung ke database `sipp`). Template SQL tersedia di [`database/sipp_view.sql`](database/sipp_view.sql) atau pasang otomatis via:
     ```bash
     php scripts/install_sipp_view.php
     ```
2. **`SIPP_ACCESS_MODE=direct` (Jika server SIPP berada di host/IP LAN terpisah dari hosting web):**
   - Buat user Read-Only khusus di server SIPP memakai skrip [`database/sipp_least_privilege.sql`](database/sipp_least_privilege.sql) yang hanya membuka hak `SELECT` pada 5 tabel/kolom jadwal & identitas pihak (`perkara_jadwal_sidang`, `perkara`, `perkara_pihak1`, `perkara_pihak2`, `pihak`) tanpa akses tabel keuangan/putusan/BAS.
   - Isi konfigurasi `SIPP_DB_HOST`, `SIPP_DB_PORT`, `SIPP_DB_NAME`, `SIPP_DB_USER`, dan `SIPP_DB_PASS` di `.env`.
3. **`SIPP_ACCESS_MODE=mock` (Hanya untuk uji coba / demo tanpa SIPP live):**
   - Menggunakan jadwal simulasi bawaan agar antarmuka bisa diuji langsung.

### Langkah 5 — Inisialisasi Akun Admin Petugas
Jalankan sekali via Terminal cPanel atau SSH:

```bash
php scripts/seed_staff.php
```

> **Catatan Tanpa SSH:** Jika akun admin belum pernah ada (`staff_users` masih kosong) dan `SEED_ADMIN_PASSWORD` pada `.env` sudah diisi minimal 12 karakter kuat (bukan teks contoh), mengunjungi `/petugas` akan otomatis memanggil `ensureBootstrapAdmin()` pada permintaan pertama. Segera ganti/hapus nilai `SEED_ADMIN_PASSWORD` di `.env` setelah login pertama berhasil bila diinginkan, dan ubah/tambah akun petugas melalui database.

### Langkah 6 — Jadwalkan Auto-Purge GPS Harian (Wajib UU PDP No. 27/2022)
Buka menu **Cron Jobs** di cPanel, tambahkan cron berjalan setiap pukul **00:05 WIB**:

```cron
5 0 * * * /usr/local/bin/php /home/USER_CPANEL/path_adil/scripts/purge_gps_harian.php >/dev/null 2>&1
```

Skrip ini menghapus otomatis koordinat GPS harian (`last_lat`, `last_lng`, dan data lokasi sementara) agar tidak ada data lokasi mentah yang tertinggal di server.

---

## 4. Verifikasi Pasca-Instalasi

Buka 3 jalur utama aplikasi di browser:

1. **`https://domain-anda/`** — Portal Pihak Berperkara (POV Pengguna murni tanpa tautan petugas).
2. **`https://domain-anda/petugas`** — Panel Login Petugas Sidang & Admin.
   - Masuk memakai akun admin yang baru dibuat.
   - Buka tab **Pengaturan & Update GitHub**.
   - Pastikan panel **Kesiapan Hosting cPanel** menampilkan `ZipArchive: OK` dan `Izin Tulis: OK`.
   - Atur koordinat **Latitude / Longitude** titik halaman depan Pengadilan Agama Sanggau, **Radius Geofence** (bawaan `150` meter), dan **Jam Buka / Jam Tutup** (`06:00`–`14:00` WIB).
3. **`https://domain-anda/display`** — Layar TV Ruang Tunggu (QR Dinamis berotasi tiap 45 detik + panggilan suara).

---

## 5. Cara Update Aplikasi Langsung dari GitHub (Admin Only)

Tidak perlu membuka cPanel File Manager atau mengunggah ZIP manual setiap kali ada pembaruan:

1. Login ke **`/petugas`** memakai akun dengan peran **`admin`** (`petugas` biasa tidak dapat melihat atau memanggil endpoint update).
2. Buka tab **Pengaturan & Update GitHub**.
3. Klik **`Cek Update GitHub`** untuk membandingkan commit terbaru dari repo yang dikonfigurasi di `.env` (`GITHUB_UPDATE_REPO=riskykasmaja/adilpasanggau`).
4. Bila tersedia commit baru, klik **`Pasang Update Sekarang`** lalu konfirmasi **`Ya, Pasang Sekarang`**.
5. Sistem otomatis:
   - Mengunduh arsip ZIP via HTTPS (`cURL` / stream PHP — **tanpa `exec()` atau `git` CLI**).
   - Memvalidasi arsip terhadap serangan *Zip-Slip* dan batas ukuran aman (30 MB).
   - Menyalin berkas pembaruan (`public/`, `src/`, `bootstrap/`, `config/`, `database/`, `scripts/`, `VERSION`, `.htaccess`) sambil **melindungi mutlak berkas `.env` serta folder `storage/` agar tidak pernah tertimpa**.
   - Membersihkan chunk hash frontend lama dan mencatat aksi ke **`audit_logs`**.

> Jika ingin menarik pembaruan dari repo **privat** (`riskykasmaja/adil`), buat *Fine-grained Personal Access Token (PAT)* read-only (`Contents: Read`) di GitHub, lalu isi `GITHUB_UPDATE_REPO=riskykasmaja/adil` dan `GITHUB_UPDATE_TOKEN=github_pat_...` di `.env` server.

---

## 6. Instalasi Lokal / Pengembang (Linux + PHP + Node.js)

Untuk menjalankan pengembangan lokal beserta build frontend:

```bash
# 1. Salin konfigurasi lokal (mode SQLite + SIPP mock)
cp .env.example .env
# Isi APP_KEY & QR_SECRET (masing-masing 64 hex acak) dan SEED_ADMIN_PASSWORD

# 2. Seed admin lokal
php scripts/seed_staff.php

# 3. Install & build frontend React/Vite lalu sinkronkan ke public/
cd frontend
npm install
npm run build
cd ..
bash scripts/sync_frontend.sh

# 4. Jalankan pengujian lengkap
php scripts/periksa_sintaks.php
php tests/run.php
cd frontend && npx tsc -b && npx eslint . && npx knip --no-progress && cd ..

# 5. Jalankan server lokal
php -S 127.0.0.1:8095 -t public public/router.php
```

---

## 7. Troubleshooting Cepat

| Masalah | Penyebab & Solusi |
| :--- | :--- |
| **HTTP 500 saat baru dipasang** | Periksa `.env`: `APP_KEY` dan `QR_SECRET` wajib minimal 32 karakter (disarankan 64 hex) dan bukan teks contoh (`ganti_dengan_...`). Cek log error PHP hosting. |
| **GPS / Kamera QR gagal di HP** | Domain masih berjalan di HTTP biasa (bukan HTTPS). Aktifkan SSL di cPanel. |
| **`ZipArchive: OFF` di Update GitHub** | Masuk cPanel → **Select PHP Version** → centang ekstensi `zip` (dan `curl` bila nonaktif). |
| **`Izin Tulis: NO` di Update GitHub** | Pastikan folder aplikasi root dan `public/` dapat ditulis oleh user PHP (umumnya permission folder `755`). |
| **Halaman `/petugas` atau `/display` 404** | Pastikan `mod_rewrite` aktif dan berkas `public/.htaccess` ikut terunggah (di File Manager cPanel, aktifkan *Show Hidden Files / dotfiles*). |
| **Koneksi SIPP gagal (`TRANSACTION` error)** | Sudah ditangani otomatis untuk **MariaDB 5.5** melalui deteksi versi di `Database::enforceReadOnlySession()`. Pastikan IP server web diizinkan mengakses port MySQL SIPP (3306) dan user SIPP memiliki hak `SELECT` minimal. |
