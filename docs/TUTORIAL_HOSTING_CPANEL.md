# Tutorial Lengkap Instalasi ADIL di Hosting cPanel & Update via GitHub

Panduan langkah demi langkah memasang **ADIL (Antrean Dinamis & Integrasi Lokasi)** di **shared hosting / cPanel** tanpa memerlukan SSH, Node.js, maupun `git` CLI — termasuk cara **memperbarui aplikasi cukup dengan 1 tombol dari menu Pengaturan (`/petugas`)**.

> **Ringkasan Singkat:** Karena aset frontend hasil build (`public/assets/*`, `public/index.html`, `public/hero-*.webp`) sudah tersedia langsung di repositori GitHub, hosting cPanel **tidak perlu menjalankan `npm run build`**.

---

## 1. Prasyarat Hosting cPanel

1. **PHP 8.1 / 8.2 / 8.3** (atur di menu **MultiPHP Manager** atau **Select PHP Version**).
2. **Aktifkan ekstensi PHP berikut** di **Select PHP Version → Extensions**:
   - `pdo_mysql` (wajib untuk DB aplikasi MySQL/MariaDB & koneksi SIPP Read-Only)
   - `pdo_sqlite` (opsional, bila memakai SQLite)
   - `mbstring` (wajib untuk pencocokan nama & `mb_strcut`)
   - `openssl` (wajib untuk sesi, HMAC NIK, & TOTP 2FA)
   - `json` (wajib)
   - **`curl`** *(wajib untuk cek & unduh update GitHub cepat)*
   - **`zip`** (`ZipArchive`) *(wajib untuk mengekstrak paket update dari tombol Update di Pengaturan)*
3. **SSL/HTTPS Aktif** (AutoSSL / Let's Encrypt atau Cloudflare SSL Full Strict). Kamera HP (scan QR) & GPS browser **tidak berjalan tanpa HTTPS**.
4. **Akses Database SIPP 100% Read-Only** (akun MySQL khusus `SELECT` pada view `v_sipp_jadwal_pihak_hari_ini`).

---

## 2. Pasang Kode Awal ke Hosting (Tanpa SSH)

1. Buka repositori GitHub:
   - Publik (PA Sanggau / replikasi): `https://github.com/riskykasmaja/adilpasanggau`
   - Privat (internal Anda): `https://github.com/riskykasmaja/adil` *(atau fork milik satker)*
2. Klik tombol hijau **`<> Code` → `Download ZIP`**.
3. Login ke **cPanel → File Manager**, masuk ke folder target (misalnya `/home/<user>/adil/` atau langsung folder subdomain Anda).
4. **Upload** file ZIP tersebut, lalu klik kanan → **Extract**.
5. Pindahkan isi folder hasil ekstrak (`adilpasanggau-main/*`) ke root folder aplikasi (sejajar dengan `public/`, `src/`, `config/`, `.env.example`, `.htaccess`).
6. Pastikan folder `storage/logs`, `storage/cache`, dan `storage/updates` ada dan dapat ditulis oleh PHP (permission `755` atau `775`).

---

## 3. Atur Document Root Subdomain

1. Buka **cPanel → Domains** (atau **Subdomains**).
2. Buat/edit subdomain layanan, misalnya `adil.pa-contoh.go.id`.
3. **Pilihan terbaik (paling aman):** arahkan **Document Root** ke subfolder **`public/`**, contoh:
   ```
   /home/<user>/adil/public
   ```
4. Jika hosting Anda tidak mengizinkan mengubah Document Root ke subfolder `public/`, root repo tetap aman karena berkas `.htaccess` utama sudah otomatis memblokir `src/`, `config/`, `database/`, `storage/`, `*.env`, `*.sqlite`, `*.md`, dan meneruskan trafik ke `public/`.

---

## 4. Siapkan Basis Data MySQL & View SIPP Read-Only

### A. Basis Data Aplikasi Antrean
1. Buka **cPanel → MySQL Databases**:
   - Buat database baru (mis. `user_adil`).
   - Buat user baru dengan password kuat, lalu hubungkan (**Add User To Database → ALL PRIVILEGES**).
2. Buka **phpMyAdmin**, pilih database `user_adil`, tab **Import**, lalu impor file **`database/schema_mysql.sql`**.

### B. Akses View SIPP (100% Read-Only)
1. Pada server database SIPP, pastikan view `v_sipp_jadwal_pihak_hari_ini` sudah dipasang dari `database/sipp_view.sql` (sesuaikan nama kolom bila versi SIPP berbeda).
2. Buat user database SIPP **khusus baca saja** (`SELECT` hanya pada view `v_sipp_jadwal_pihak_hari_ini`), **bukan** user read-write SIPP.

---

## 5. Buat & Isi File `.env`

1. Di **File Manager**, klik **Settings** (kanan atas) → centang **Show Hidden Files (dotfiles)**.
2. Duplikat `.env.example` menjadi **`.env`**.
3. Klik kanan `.env` → **Permissions** → ubah ke **`0600`** (hanya pemilik akun hosting yang bisa membaca).
4. Klik kanan `.env` → **Edit**, lalu isi bagian wajib berikut:

```env
APP_NAME="ADIL — Antrean Dinamis & Integrasi Lokasi"
APP_SATKER="Pengadilan Agama Contoh"
APP_SATKER_CODE="PA.Cth"
APP_ENV=production
APP_TIMEZONE=Asia/Jakarta
APP_URL=https://adil.pa-contoh.go.id

# Buat 2 nilai acak 64 karakter hex berbeda (bisa lewat generator hex 32 byte / php bin2hex)
APP_KEY=<ACAK_64_HEX_1>
QR_SECRET=<ACAK_64_HEX_2>

# Database Aplikasi (MySQL cPanel)
DB_DRIVER=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=user_adil
DB_USER=user_adiladmin
DB_PASS=<PASSWORD_DB_APLIKASI>
DB_CHARSET=utf8mb4

# Database SIPP (100% Read-Only)
SIPP_ACCESS_MODE=view
SIPP_DB_HOST=<HOST_DB_SIPP>
SIPP_DB_PORT=3306
SIPP_DB_NAME=<NAMA_DB_SIPP>
SIPP_DB_USER=<USER_SIPP_READONLY>
SIPP_DB_PASS=<PASSWORD_SIPP_READONLY>
SIPP_DB_CHARSET=utf8mb4

# Lokasi & Jam Layanan Satker
COURT_LAT=0.130680
COURT_LNG=110.587740
COURT_RADIUS_METERS=150
GPS_MAX_ACCURACY_METERS=120
QUEUE_OPEN_TIME=06:00
QUEUE_CLOSE_TIME=14:00
QR_STEP_SECONDS=45
IDENTITY_MIN_SCORE=0.80

# Akun Admin Awal (hapus password plaintext setelah berhasil login!)
SEED_ADMIN_USERNAME=admin
SEED_ADMIN_PASSWORD=<PASSWORD_MIN_12_KARAKTER>
SEED_ADMIN_NAME="Admin Kepaniteraan"

# Pembaruan Otomatis dari GitHub (Tombol Update di /petugas -> Pengaturan)
# Repo PUBLIK: kosongkan GITHUB_UPDATE_TOKEN.
# Repo PRIVAT: isi GitHub Fine-Grained PAT (Contents: Read-only).
GITHUB_UPDATE_REPO=riskykasmaja/adilpasanggau
GITHUB_UPDATE_BRANCH=main
GITHUB_UPDATE_TOKEN=

# Proteksi Layar TV /display (isi token acak panjang)
DISPLAY_KIOSK_TOKEN=<ACAK_64_HEX_3>

# Opsional: 2FA Authenticator (Base32 RFC 6238, SHA-1, 6 digit, 30 dtk)
STAFF_2FA_SECRET=

# Cloudflare (isi bila melewati proxy/tunnel Cloudflare)
TRUSTED_PROXY_CIDRS=
TRUST_CLOUDFLARE_HEADER=0

# Cloudflare Turnstile (disarankan aktif di produksi)
TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
TURNSTILE_HOSTNAMES=adil.pa-contoh.go.id
```

> **Penting untuk Satker Replikasi:** Ganti `GITHUB_UPDATE_REPO` ke fork/repo Anda sendiri jika Anda mengubah logo, teks, atau nomor WhatsApp lokal — agar tombol Update tidak menimpa kustomisasi Anda dengan versi PA Sanggau.

---

## 6. Buat Akun Admin Awal

Buka **cPanel → Terminal** (atau SSH), masuk ke folder aplikasi, lalu jalankan:
```bash
cd /home/<user>/adil
php scripts/seed_staff.php
```
Jika berhasil, segera **hapus/kosongkan nilai `SEED_ADMIN_PASSWORD`** di `.env`.

*(Tidak punya Terminal/SSH di cPanel? Anda dapat membuat hash password bcrypt menggunakan `password_hash('PasswordKuat123!', PASSWORD_BCRYPT)` dari skrip PHP sementara lalu memasukkannya ke tabel `staff_users` via phpMyAdmin — segera hapus skrip sementara setelah selesai.)*

---

## 7. Pasang Cron Job Harian (UU PDP)

Buka **cPanel → Cron Jobs**, tambahkan jadwal harian pukul **00:05**:
- **Minute:** `5`, **Hour:** `0`, **Day/Month/Weekday:** `*`
- **Command:**
  ```bash
  /usr/local/bin/php /home/<user>/adil/scripts/purge_gps_harian.php >> /home/<user>/adil/storage/logs/purge.log 2>&1
  ```
*(Sesuaikan path `/usr/local/bin/php` dengan path PHP CLI di cPanel Anda.)*

Tugas ini membersihkan koordinat GPS mentah dan menyamarkan data pihak hari-hari sebelumnya sesuai UU PDP No. 27/2022.

---

## 8. Cara Update Aplikasi Cukup dari GitHub (1 Tombol di Pengaturan)

Sistem ADIL sudah dilengkapi **`GithubUpdaterService`** murni PHP (`cURL` + `ZipArchive`), **sama seperti konsep update di ASTIPA** — tanpa perlu SSH, `git` CLI, `exec()`, atau `npm run build` di hosting.

### Persiapan Sekali Saja
1. Di `.env`, pastikan:
   - `GITHUB_UPDATE_REPO=pemilik/nama-repo` (sesuai repo Anda, mis. `riskykasmaja/adilpasanggau` atau `riskykasmaja/adil`).
   - `GITHUB_UPDATE_BRANCH=main`
   - **Untuk repo PUBLIK:** biarkan `GITHUB_UPDATE_TOKEN=` kosong.
   - **Untuk repo PRIVAT:** buat **GitHub Fine-Grained Personal Access Token** (`Repository access: Only select repositories` → pilih repo Anda → `Permissions: Contents: Read-only`), lalu tempelkan ke `GITHUB_UPDATE_TOKEN`.
2. Di **Select PHP Version**, pastikan **`curl`** dan **`zip`** aktif.

### Langkah Update (Lakukan di Luar Jam Sidang `06:00–14:00 WIB`)
1. Login ke **`https://adil.pa-contoh.go.id/petugas`** sebagai **Admin**.
2. Buka menu **Pengaturan & Audit Sistem → Koneksi & Kesehatan**, klik **Uji Semua Koneksi** untuk memastikan indikator `cURL`, `ZipArchive`, dan `Koneksi GitHub Updater` hijau / siap.
3. Pindah ke tab **Pembaruan GitHub**:
   - Klik **`Cek Update GitHub`**.
   - Jika ada commit baru di branch `main`, tombol **`Pasang Pembaruan`** akan muncul beserta ringkasan commit terbaru (`short_sha`).
   - Klik **`Pasang Pembaruan`** lalu konfirmasi.
4. Sistem secara otomatis akan:
   - Mengunduh ZIP terbaru dari GitHub (batas aman 30 MB).
   - Memvalidasi arsip (anti Zip-Slip) dan membuat backup sementara.
   - Menyinkronkan **hanya** folder runtime yang diizinkan (`public`, `src`, `bootstrap`, `config`, `database`, `scripts`, `VERSION`, `INSTALL.md`, `LICENSE`, `SECURITY.md`, `README.md`, `.htaccess`).
   - **TIDAK PERNAH menimpa `.env` maupun isi folder `storage/`** (database & log Anda 100% aman).
   - Melakukan **rollback otomatis** bila terjadi kegagalan di tengah penyalinan.
   - Memanggil `opcache_reset()` agar perubahan PHP langsung aktif.
5. Setelah selesai, lakukan verifikasi cepat dengan membuka:
   ```
   https://adil.pa-contoh.go.id/api/v1/health.php
   ```
   Pastikan muncul `{"ok":true,...}`.

---

## 9. Verifikasi Akhir & Checklist Uji Lapangan

- [ ] Buka `https://adil.pa-contoh.go.id/` di HP (tampilan welcome muncul cepat, tombol `Ambil Nomor Antrean` siap).
- [ ] Buka `https://adil.pa-contoh.go.id/display?kiosk=<DISPLAY_KIOSK_TOKEN>` di TV ruang tunggu (parameter `?kiosk=` hilang otomatis dari URL dan QR dinamis 45 detik berputar).
- [ ] Uji scan QR dari jarak **1,5–2 m** memakai kamera Android & iOS.
- [ ] Cek `https://adil.pa-contoh.go.id/.env` dan `https://adil.pa-contoh.go.id/storage/` wajib mengembalikan **`403` / `404`**.
- [ ] Cek cetak PDF A4 dan ekspor CSV pada tab **Eviden ZI**.

---

## 10. Troubleshooting Singkat cPanel

| Gejala | Penyebab & Solusi |
| :--- | :--- |
| `ZipArchive: OFF` di tab Pembaruan GitHub | Aktifkan ekstensi **`zip`** di **cPanel → Select PHP Version → Extensions**. |
| `cURL: Fallback` / gagal konek GitHub | Aktifkan ekstensi **`curl`** di **Select PHP Version**, atau pastikan hosting mengizinkan koneksi HTTPS keluar ke `api.github.com`. |
| Update repo privat mengembalikan `404` / `401` | Cek `GITHUB_UPDATE_TOKEN` di `.env` — pastikan token belum kedaluwarsa dan memiliki izin `Contents: Read-only`. |
| Login `/petugas` error `403 ORIGIN_FORBIDDEN` | Pastikan `APP_URL` di `.env` sama persis dengan domain `https://` yang diakses (tanpa *trailing slash*). |
| `HTTPS: Non-HTTPS` pada Cek Kesehatan | Aktifkan AutoSSL di cPanel dan pastikan seluruh akses menggunakan `https://`. |
| Halaman `/petugas` atau `/display` `404` | Pastikan file `public/.htaccess` ikut ter-ekstrak (aktif di *Show Hidden Files*) dan `mod_rewrite` aktif. |

---

> Untuk penyesuaian teks/nomor WA/zona waktu `WITA`/`WIT` saat replikasi satker baru, rujuk [INSTALL.md](../INSTALL.md). Untuk prosedur operasional harian, backup, dan reset darurat 2FA, rujuk [RUNBOOK.md](../RUNBOOK.md).
