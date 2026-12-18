# Panduan Instalasi & Replikasi Nasional (v1.0) — ADIL

Panduan teknis instalasi awal dan replikasi **ADIL (Antrean Dinamis & Integrasi Lokasi)** untuk satuan kerja Pengadilan Agama / Mahkamah Syar'iyah di lingkungan Mahkamah Agung Republik Indonesia.

> **Pemisahan Dokumen:** Dokumen ini berfokus pada **instalasi awal dan replikasi satker baru**. Untuk operasional harian, pemulihan darurat, reset 2FA, dan uji lapangan Hari-H, rujuk [RUNBOOK.md](RUNBOOK.md).

---

## 1. Gambaran Umum & Batasan Replikasi v1.0

Sebagian besar konfigurasi inti backend (nama satker, kode perkara, zona waktu, koordinat geofence, kredensial SIPP *read-only*, kunci kriptografi, dan repo pembaruan) sudah ditarik dari `.env`. Namun pada **v1.0**, beberapa teks UI, nomor WhatsApp bantuan, meta HTML, aset gambar, serta label/offset zona waktu `WIB` masih tertulis langsung (*hardcoded*) untuk Pengadilan Agama Sanggau.

### Status Zona Waktu
- **WIB (`Asia/Jakarta`, UTC+7):** Siap direplikasi langsung dengan mengisi `.env`, mengganti aset visual, dan menyesuaikan teks branding v1.0 pada **Bagian 5**.
- **WITA (`Asia/Makassar`, UTC+8) & WIT (`Asia/Jayapura`, UTC+9):** Selain mengisi `APP_TIMEZONE` di `.env`, operator **wajib** menyesuaikan lokasi yang masih terkunci ke `'+07:00'`, `'Asia/Jakarta'`, dan `'WIB'` pada **Bagian 6**, serta menyetel timezone OS, PHP, dan NTP.

### Catatan SOP Sementara Multi-Pihak (`database/sipp_view.sql`)
Pada v1.0, `database/sipp_view.sql` belum memakai kunci deduplikasi per-orang kanonikal SIPP. Jika satu `sipp_jadwal_id` memuat lebih dari satu pihak dengan `pihak_role` sama (mis. **Penggugat I & II** atau **Tergugat I & II**), arahkan pihak ke-2 untuk pendaftaran manual di meja PTSP.

---

## 2. Prasyarat Sistem

- **PHP 8.1+ / 8.2+** (CLI & PHP-FPM) dengan ekstensi:
  - `pdo_sqlite` (uji lokal/SQLite) atau `pdo_mysql` (produksi MySQL/MariaDB & SIPP *read-only*)
  - `mbstring` (pencocokan nama & `mb_strcut`)
  - `curl` & `zip` (`ZipArchive`) — untuk fitur *Pembaruan GitHub* di `/petugas`
  - `json` & `openssl` (enkripsi sesi, HMAC-SHA256 NIK, dan TOTP)
- **Web Server Produksi:**
  - **Apache + PHP-FPM** (direkomendasikan karena `.htaccess` dan `public/.htaccess` langsung aktif; pastikan `mod_rewrite` dan `mod_headers` aktif), **atau**
  - **Nginx / Caddy + PHP-FPM** (wajib menambahkan padanan aturan `.htaccess` secara manual — lihat Langkah 8).
  - **Dilarang** menggunakan `php -S` untuk akses publik.
- **Node.js & npm** (untuk membangun *frontend* React/Vite; opsional di server jika folder `public/` sudah dibangun di mesin lain lalu disalin).
- **`sqlite3` CLI** (untuk backup online aman pada mode `WAL`).
- **`cloudflared`** (Cloudflare Named Tunnel) untuk publikasi HTTPS tanpa membuka port origin ke WAN.
- **Akun DB SIPP 100% Read-Only** yang hanya diberi izin `SELECT` pada view `v_sipp_jadwal_pihak_hari_ini`.

---

## 3. Langkah Instalasi Step-by-Step (Server Baru)

### Langkah 1 — Clone Repo & Atur Izin Folder `storage/`
```bash
git clone https://github.com/riskykasmaja/adilpasanggau.git /var/www/adil
cd /var/www/adil
mkdir -p storage/logs storage/cache storage/updates
chown -R www-data:www-data storage
chmod -R 775 storage
```
Pastikan `DocumentRoot` web server **hanya mengarah ke `/var/www/adil/public`**, bukan root repo.

### Langkah 2 — Salin & Isi `.env`
```bash
cp .env.example .env
chmod 600 .env
```
Hasilkan kunci kriptografi acak (jalankan sekali untuk masing-masing variabel):
```bash
php -r "echo bin2hex(random_bytes(32)) . PHP_EOL;"
```

Ringkasan variabel di `.env.example`:

| Kelompok | Variabel | Catatan Produksi |
| :--- | :--- | :--- |
| Identitas | `APP_NAME`, `APP_SATKER`, `APP_SATKER_CODE`, `APP_ENV`, `APP_TIMEZONE`, `APP_URL` | Set `APP_ENV=production` (*fail-closed*), `APP_URL=https://<DOMAIN_SATKER>` tanpa *trailing slash*. |
| Kriptografi | `APP_KEY`, `QR_SECRET` | Isi 2 nilai hex 64 karakter acak yang berbeda (`<ACAK_64_HEX>`). |
| DB Aplikasi | `DB_DRIVER`, `DB_SQLITE_PATH`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_CHARSET` | SQLite aktif dengan `WAL` + `busy_timeout = 5000`; produksi cPanel dapat memakai `mysql`. |
| DB SIPP (RO) | `SIPP_ACCESS_MODE`, `SIPP_DB_HOST`, `SIPP_DB_PORT`, `SIPP_DB_NAME`, `SIPP_DB_USER`, `SIPP_DB_PASS`, `SIPP_DB_CHARSET` | Wajib `SIPP_ACCESS_MODE=view` di produksi (jangan gunakan `mock`). |
| Geofence & Jam | `COURT_LAT`, `COURT_LNG`, `COURT_RADIUS_METERS`, `GPS_MAX_ACCURACY_METERS`, `QUEUE_OPEN_TIME`, `QUEUE_CLOSE_TIME`, `QR_STEP_SECONDS`, `IDENTITY_MIN_SCORE` | Sesuaikan lintang/bujur kantor satker, radius meter, dan jam layanan `HH:mm`. |
| Seed Admin | `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Kata sandi minimal 12 karakter kuat; hapus *plaintext* setelah seed berhasil. |
| GitHub Updater | `GITHUB_UPDATE_REPO`, `GITHUB_UPDATE_BRANCH`, `GITHUB_UPDATE_TOKEN` | **Baca peringatan krusial di bawah ini!** |
| Proxy & Tunnel | `TRUSTED_PROXY_CIDRS`, `TRUST_CLOUDFLARE_HEADER` | Untuk `cloudflared` lokal: `TRUSTED_PROXY_CIDRS=127.0.0.1/32,::1/128` dan `TRUST_CLOUDFLARE_HEADER=1`. |
| Layar Kios TV | `DISPLAY_KIOSK_TOKEN`, `DISPLAY_ALLOWED_CIDRS` | Isi token acak panjang agar `qr.code` tidak terbuka untuk pengunjung anonim. |
| 2FA Petugas | `STAFF_2FA_SECRET` | Opsional; isi `<BASE32_SECRET>` (RFC 6238, SHA-1, 6 digit, 30 detik). Bersifat **global** untuk akun petugas di `src/Services/StaffAuthService.php`. |
| Turnstile | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES` | Isi sesuai domain produksi Cloudflare Turnstile. |

> **⚠️ PERINGATAN: Jangan aktifkan `ANTRIAN_TEST_MODE`** di server produksi (variabel ini hanya dipakai otomatis oleh `tests/run.php`).

> **⚠️ PERINGATAN KRUSIAL — `GITHUB_UPDATE_REPO`:**
> Nilai *fallback* default di `config/config.php:95` masih menunjuk ke **`'riskykasmaja/adilpasanggau'`**. Jika satker replikasi lupa mengisi atau mengosongkan `GITHUB_UPDATE_REPO` di `.env`, fitur *Pembaruan GitHub* di `/petugas` berisiko menarik kode dari repo PA Sanggau dan menimpa penyesuaian lokal satker.
>
> **Opsi aman untuk satker replikasi:**
> 1. Arahkan `GITHUB_UPDATE_REPO` ke *fork*/repositori milik satker sendiri (mis. `nama-org/adil-pa-contoh`), **atau**
> 2. Jangan gunakan fitur *Pembaruan GitHub* di `/petugas` apabila pembaruan dikelola manual melalui Git/SSH.

### Langkah 3 — Ganti Aset Visual Satker (Sebelum Build)
Ganti aset berikut di dalam `frontend/public/` dengan foto dan logo resmi satker:
- `frontend/public/hero-atrium.webp` — lebar `1280px`, WebP `q=78` (agar tetap tajam sebagai latar *ambient* TV `/display` 1080p).
- `frontend/public/hero-func-arrival.webp`, `hero-func-qr.webp`, `hero-slide-3.webp` — lebar `960px`, WebP `q=78`.
- `frontend/public/brand/og-banner-1200x630.jpg` — pertahankan format **JPG** (`1200×630`) untuk konsistensi pratinjau WhatsApp/Telegram.
- `frontend/public/brand/adil-mark-icon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `favicon-*` — bila ingin memakai ikon instansi sendiri.

### Langkah 4 — Sesuaikan File Hardcode v1.0
Terapkan penggantian teks satker, nomor WhatsApp, meta HTML (Bagian 5), serta penyesuaian zona waktu bila satker berada di **WITA/WIT** (Bagian 6).

### Langkah 5 — Build Frontend & Sinkronisasi ke `public/`
```bash
cd /var/www/adil/frontend
npm ci
npm run build
cd /var/www/adil
bash scripts/sync_frontend.sh
```
Skrip `sync_frontend.sh` menyalin hasil build `frontend/dist/` ke `public/` tanpa menghapus endpoint API maupun `.htaccess`.

### Langkah 6 — Inisialisasi Database, View SIPP Read-Only, & Akun Admin
1. Pastikan **tidak membawa** `storage/antrian.sqlite` lokal berisi data `(simulasi)`.
2. Sesuaikan `database/sipp_view.sql` dengan skema SIPP satker setempat (khususnya kolom nama/NIK/ruang sidang), lalu pasang view *read-only*:
   ```bash
   php scripts/install_sipp_view.php
   ```
3. Pastikan `SEED_ADMIN_*` sudah diisi di `.env`, lalu buat akun admin awal:
   ```bash
   php scripts/seed_staff.php
   ```
4. Setelah login `/petugas` terverifikasi, hapus kata sandi *plaintext* dari `SEED_ADMIN_PASSWORD` di `.env`.

### Langkah 7 — Konfigurasi Web Server & Zona Waktu
- **Apache + PHP-FPM:** Arahkan `DocumentRoot` ke `/var/www/adil/public`, aktifkan `AllowOverride All`, `mod_rewrite`, dan `mod_headers`.
- **Nginx / Caddy + PHP-FPM:** Karena `.htaccess` tidak dibaca, pastikan konfigurasi virtual host memuat padanan berikut:
  - Blokir akses ke dotfiles (`.*`), `*.sqlite*`, `*.db`, `*.sql`, `*.log`, `*.bak`, `*.md`, `*.sh`, serta folder `bootstrap`, `config`, `database`, `frontend`, `scripts`, `src`, `storage`, `tests`, `vendor`.
  - Set `X-Robots-Tag: noindex, nofollow` pada `/petugas`, `/display`, dan `/api/`.
  - Set `Cache-Control: public, max-age=31536000, immutable` **hanya** untuk `/assets/`.
  - Arahkan fallback SPA (`/petugas`, `/display`, `/`) ke `/index.html`.
- **Zona Waktu & NTP:** Samakan `date.timezone` di `php.ini`, timezone OS (`timedatectl set-timezone <ZONA>`), dan pastikan NTP aktif agar rotasi QR 45 detik dan TOTP 2FA akurat.

### Langkah 8 — Hubungkan `cloudflared` (Named Tunnel)
Ikat web server lokal hanya ke `127.0.0.1:8095` (bukan `0.0.0.0`). Buat *Named Tunnel* melalui `systemd` menuju `http://127.0.0.1:8095`, aktifkan SSL/TLS **Full (Strict)**, dan buat **Cache Rule → Bypass** untuk `/api/*`, `/petugas*`, `/display*`, dan `/index.html`. Rincian hardening edge & Cloudflare Access tersedia di [RUNBOOK.md](RUNBOOK.md).

### Langkah 9 — Cron Harian UU PDP & Backup Online SQLite (`WAL`)
Tambahkan ke crontab server (`crontab -e`):
```cron
# Pembersihan harian koordinat GPS & masking data lampau (UU PDP)
5 0 * * * /usr/bin/php /var/www/adil/scripts/purge_gps_harian.php >> /var/www/adil/storage/logs/purge.log 2>&1

# Backup online SQLite aman untuk mode WAL (JANGAN gunakan cp saat DB aktif!)
15 0 * * * /usr/bin/sqlite3 /var/www/adil/storage/antrian.sqlite ".backup '/var/backups/adil/antrian_$(date +\%F).sqlite'"
```
Untuk prosedur uji *restore* dan `PRAGMA integrity_check;`, lihat [RUNBOOK.md](RUNBOOK.md).

---

## 4. Checklist Verifikasi Pasca-Instalasi

- **CLI:** Jalankan `php scripts/periksa_sintaks.php` dan `php tests/run.php` (pastikan 0 error / 0 gagal).
- **Endpoint & Header Publik (`https://<DOMAIN_SATKER>`):**
  - `GET /api/v1/health.php` → `200`, `Cache-Control: no-store`.
  - `GET /api/v1/display.php` (anonim) → `200`, `Cache-Control: no-store`, **tanpa** `qr.code`, dan **tanpa** `Set-Cookie: ANTRIAN_STAFF_SESS`.
  - `GET /.env`, `/composer.json`, `/storage/antrian.sqlite` → wajib `403` atau `404`.
  - `GET /robots.txt` → `200`; respons `/petugas` dan `/display` memuat `X-Robots-Tag: noindex, nofollow`.
- **Uji Alur Nyata:**
  - 1× `POST` nyata lewat domain `https://` publik (mis. login `/petugas`) — pastikan tidak gagal `403 ORIGIN_FORBIDDEN`.
  - Buka `/display?kiosk=<DISPLAY_KIOSK_TOKEN>` di TV ruang tunggu (parameter `?kiosk=` hilang otomatis dari URL dan ditukar ke cookie `HttpOnly`).
  - Uji scan QR jarak **1,5–2 m** (Android & iOS), GPS di bawah atap beton lobi + fallback `ACC Petugas`, tombol WhatsApp, cetak PDF A4 `Eviden ZI`, dan buka ekspor `CSV` di Excel Windows.

---

## 5. Daftar File & Baris yang Perlu Diubah untuk Replikasi v1.0

Seluruh nomor baris di bawah telah diverifikasi terhadap kondisi *working tree* terbaru pasca-commit `4831f93`:

### Wajib Diubah (Branding, WhatsApp, Meta HTML)

| File | Baris | Nilai Saat Ini | Tindakan Replikasi |
| :--- | :--- | :--- | :--- |
| `frontend/src/features/litigant/litigant-portal.tsx` | `:5, 502, 567, 571` | `PA_SANGGAU_WA_URL` (`628115660040`) & `aria-label` WA | Ganti dengan nomor WhatsApp PTSP satker |
| `frontend/src/features/litigant/litigant-portal.tsx` | `:10, 15, 20, 25` | Teks `alt` slide hero (`Pengadilan Agama Sanggau` / `PA Sanggau`) | Ganti nama satker |
| `frontend/src/features/litigant/litigant-portal.tsx` | `:464, 559` | Label header `'PA Sanggau'` | Ganti nama pendek satker |
| `frontend/index.html` | `:13, 16, 19, 36` | `<title>`, `description`, `og:title`, `og:description` | Ganti nama satker; ubah `og:image`, `twitter:image`, dan tambah `og:url` ke URL absolut HTTPS satker (`public/index.html` ikut terperbarui saat `sync_frontend.sh`) |
| `frontend/src/features/display/display-board.tsx` | `:202, 293, 402` | Fallback `'Pengadilan Agama Sanggau'`, `aria-label`, footer `'Sistem Aktif · PA Sanggau'` | Ganti nama satker |
| `frontend/src/features/staff/staff-dashboard.tsx` | `:243, 415` | `'Pengadilan Agama Sanggau'` & `'PA Sanggau'` | Ganti nama satker |
| `frontend/src/features/staff/otw-map.tsx` | `:78` | `geoTitle.textContent = 'Pengadilan Agama Sanggau'` | Ganti nama satker |
| `frontend/src/features/staff/settings-and-audit-panel.tsx` | `:186, 204, 219` | Teks keterangan `'PA Sanggau'` | Ganti nama satker |
| `frontend/src/features/staff/zi-evidence-panel.tsx` | `:179, 351` | `'...km dari PA Sanggau'` | Ganti nama satker |
| `src/Services/ZiMetricsService.php` | `:119` | `'...pelayanan PA Sanggau.'` | Ganti nama satker |

### Fallback Default Backend (Aman bila `.env` Sudah Diisi)

| File | Baris | Nilai Default | Catatan |
| :--- | :--- | :--- | :--- |
| `config/config.php` | `:57-58, 60` | `'Pengadilan Agama Sanggau'`, `'PA.Sgu'`, `'Asia/Jakarta'` | Di-*override* oleh `APP_SATKER`, `APP_SATKER_CODE`, `APP_TIMEZONE` |
| `config/config.php` | `:85-86` | `0.130680`, `110.587740` | Di-*override* oleh `COURT_LAT`, `COURT_LNG` |
| `config/config.php` | `:95` | `'riskykasmaja/adilpasanggau'` | **Krusial:** wajib di-*override* oleh `GITHUB_UPDATE_REPO` (lihat Peringatan Langkah 2) |

### Opsional / Khusus Mesin Kios

| File | Baris | Nilai Saat Ini | Catatan |
| :--- | :--- | :--- | :--- |
| `public/api/v1/health.php` | `:13` | `'service' => 'adil-pa-sanggau'` | Boleh dibiarkan atau diganti nama satker |
| `src/Services/GithubUpdaterService.php` | `:407` | `User-Agent: ADIL-PA-Sanggau-Updater/1.0` | Opsional |
| `scripts/launch_adil_app.sh` | `:2, 10-30` | `adil-pa-sanggau.service` / `--class="adil-pa-sanggau"` | Khusus peluncur desktop kios PA Sanggau |

---

## 6. Catatan Khusus Zona Waktu (`WIB` / `WITA` / `WIT`)

Selain mengisi `APP_TIMEZONE` di `.env` (`Asia/Jakarta`, `Asia/Makassar`, atau `Asia/Jayapura`), satker **WITA (`+08:00`)** dan **WIT (`+09:00`)** wajib menyesuaikan baris berikut pada v1.0:

| File | Baris | Nilai Saat Ini | Pengganti WITA / WIT |
| :--- | :--- | :--- | :--- |
| `frontend/src/features/display/display-board.tsx` | `:75, 98, 144-146` | `'--:--:-- WIB'`, `'+07:00'`, `timeZone: 'Asia/Jakarta'`, `'WIB'` | `WITA` / `+08:00` / `Asia/Makassar` atau `WIT` / `+09:00` / `Asia/Jayapura` |
| `public/api/v1/queue.php` | `:98` | `'...pukul %s – %s WIB.'` | Ganti `'WIB'` → `'WITA'` / `'WIT'` |
| `frontend/src/features/litigant/litigant-portal.tsx` | `:498` | `WIB` | Ganti `'WIB'` → `'WITA'` / `'WIT'` |
| `frontend/src/features/litigant/registration-sheet.tsx` | `:101` | `{meta.operating.close_time} WIB.` | Ganti `'WIB'` → `'WITA'` / `'WIT'` |
| `frontend/src/features/staff/staff-dashboard.tsx` | `:671` | `Minta ACC (... WIB)` | Ganti `'WIB'` → `'WITA'` / `'WIT'` |
| `frontend/src/features/staff/settings-and-audit-panel.tsx` | `:270, 279, 292, 298` | Label & `aria-label` `(HH:mm WIB)` | Ganti `'WIB'` → `'WITA'` / `'WIT'` |
| `config/config.php` | `:60` | `antrian_env('APP_TIMEZONE', 'Asia/Jakarta')` | Sudah mengikuti `.env` |

Pastikan `date.timezone` di `php.ini`, timezone OS, dan layanan NTP selalu seragam agar jadwal sidang, penghitungan batas jam layanan, dan rotasi QR 45 detik tidak melenceng.

---

## 7. Bagian yang Wajib Dipertahankan (Hak Moral, Data Uji, & Atribusi Peta)

- **Kredit Pencipta Asli (Hak Moral — wajib utuh sesuai `LICENSE`):**
  Satker replikasi **dilarang menghapus** identitas pencipta asli pada lokasi berikut (boleh menambahkan nama satker pengguna tanpa menghapus kredit awal):
  - `LICENSE`, `THIRD_PARTY_NOTICES.md`, `README.md`
  - `frontend/src/App.tsx:129-130` (footer `/petugas`)
  - `frontend/src/features/legal/legal-modal.tsx:43, 64-65`
  - `frontend/src/features/litigant/litigant-portal.tsx:515-516, 720`
- **Data Uji / Mock:** `src/Services/SippScheduleRepository.php:179-264` (`123/Pdt.G/2026/PA.Sgu`) hanya aktif saat `SIPP_ACCESS_MODE=mock` (non-produksi). Folder `tests/` berisi fixture pengujian dan aman dibiarkan utuh.
- **Atribusi Peta Wajib:** Komponen peta di `frontend/src/features/staff/otw-map.tsx` menggunakan **Leaflet (`BSD-2-Clause`)** dan **Esri World Imagery**. Atribusi `Leaflet` serta `&copy; Esri World Imagery` **wajib tetap ditampilkan** pada antarmuka `/petugas`.
