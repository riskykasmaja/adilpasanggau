# RUNBOOK Operasional Produksi — ADIL PA Sanggau

Panduan singkat operasional untuk deployment, pemeliharaan harian, backup, pemulihan darurat, dan uji lapangan **ADIL (Antrean Dinamis & Integrasi Lokasi) Pengadilan Agama Sanggau**.

---

## 1. Topologi Produksi & `cloudflared`

- **Web Server Wajib:** Gunakan **Apache** (sesuai `.htaccess` & `public/.htaccess`), atau **Nginx / Caddy + PHP-FPM**. **Dilarang menjalankan `php -S` di lingkungan publik** karena PHP built-in server tidak memproses `.htaccess`.
- **Origin Binding Lokal:** Ikat web server hanya ke `127.0.0.1:8095` (jangan buka port ke `0.0.0.0` / WAN).
- **Cloudflare Named Tunnel:** Gunakan *Named Tunnel* (`cloudflared tunnel create`) yang dikelola oleh `systemd`, **bukan** *quick tunnel* `trycloudflare.com`.
- **Trust Proxy `.env`:**
  ```env
  TRUSTED_PROXY_CIDRS=127.0.0.1/32,::1/128
  TRUST_CLOUDFLARE_HEADER=1
  ```
- **Pengaturan Dashboard Cloudflare:**
  - **SSL/TLS:** Mode `Full (Strict)` + aktifkan `Always Use HTTPS` dan `HSTS`.
  - **Cache Rules:** *Bypass Cache* untuk `/api/*`, `/petugas*`, `/display*`, dan `/index.html`.
  - **Cloudflare Access / WAF (Disarankan):** Lapisi `/petugas*`, `/api/v1/staff.php*`, dan `/display*` (bila tanpa kiosk token) dengan Cloudflare Access atau IP Allowlist kantor PA Sanggau.
- **Padanan `.htaccess` untuk Nginx / Caddy (bila tidak memakai Apache):**
  - Tambahkan header `X-Robots-Tag: noindex, nofollow` untuk `/petugas`, `/display`, dan `/api/`.
  - Blokir akses langsung ke `.env`, `storage/`, `config/`, `database/`, `src/`, `scripts/`, `*.sqlite*`, `*.sql`, `composer.json`, `package.json`.
  - Set `Cache-Control: public, max-age=31536000, immutable` **hanya** untuk `/assets/`.

---

## 2. Checklist `.env` Wajib Produksi

Pastikan seluruh variabel berikut terisi dengan nilai kuat sebelum dibuka ke publik:

| Variabel | Nilai Produksi Wajib |
|---|---|
| `APP_ENV` | `production` |
| `APP_URL` | `https://<DOMAIN_PRODUKSI>` (tanpa trailing slash) |
| `APP_KEY` & `QR_SECRET` | Random minimal 32 byte hex/base64 (berbeda satu sama lain) |
| `SIPP_ACCESS_MODE` | `view` (wajib SQL View Read-Only `v_sipp_jadwal_pihak_hari_ini`) |
| `SIPP_DB_USER` & `SIPP_DB_PASS` | Akun MySQL/MariaDB SIPP khusus `SELECT` pada view (bukan akun RW!) |
| `DISPLAY_KIOSK_TOKEN` | Token acak panjang untuk membuka QR TV `/display?kiosk=<TOKEN>` |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAMES` | Aktifkan Cloudflare Turnstile sesuai domain produksi |
| `STAFF_2FA_SECRET` | Rahasia Base32 RFC 6238 (SHA-1, 6 digit, 30s) untuk 2FA login petugas |
| `TRUSTED_PROXY_CIDRS` | `127.0.0.1/32,::1/128` |
| `TRUST_CLOUDFLARE_HEADER` | `1` (hanya bila seluruh trafik lewat Cloudflare Tunnel) |

Setelah domain produksi final, perbarui `og:image`, `twitter:image`, dan tambahkan `<meta property="og:url" content="https://<DOMAIN_PRODUKSI>/">` di `frontend/index.html` lalu build & sync ulang.

---

## 3. Bootstrap, Pembersihan Data Simulasi, & Reset Admin / 2FA

1. **Pembersihan data `(simulasi)` sebelum live:** Hapus seluruh entri uji dari `storage/antrian.sqlite` (atau gunakan DB produksi baru yang bersih) sebelum hari-H.
2. **Buat akun Admin/Petugas produksi:**
   ```bash
   php scripts/seed_staff.php
   ```
   Pastikan kata sandi minimal 12 karakter kuat dan tidak memakai kredensial default `admin/admin`.
3. **Reset Password / Nonaktifkan Sesi Darurat:**
   - Ubah `password_hash` atau set `is_active = 0` di tabel `staff_users`. Sesi aktif lama otomatis gugur pada request berikutnya karena `StaffAuthService::currentStaff()` memverifikasi ulang `is_active` dan `pw_sig` di DB.
4. **Reset Anti-Replay 2FA TOTP (bila jam server sempat melompat):**
   ```sql
   DELETE FROM app_settings WHERE setting_key LIKE 'staff_totp_last_counter_%';
   ```

---

## 4. Cron Harian UU PDP & Backup Online SQLite (`WAL`)

- **Auto-Purge Koordinat GPS & Masking Nama Lampau (Harian 00:05 WIB):**
  ```cron
  5 0 * * * /usr/bin/php /path/to/adil/scripts/purge_gps_harian.php >> /path/to/adil/storage/logs/purge.log 2>&1
  ```
- **Backup Online SQLite Aman untuk Mode `WAL` (Dilarang `cp` saat aktif!):**
  ```bash
  sqlite3 storage/antrian.sqlite ".backup '/path/backup/antrian_$(date +%F).sqlite'"
  ```
- **Uji Restore & Integritas Berkala:**
  ```bash
  sqlite3 /path/backup/antrian_YYYY-MM-DD.sqlite "PRAGMA integrity_check;"
  ```
  Pastikan output mengembalikan tepat `ok`.

---

## 5. SOP Sementara Multi-Pihak (`sipp_view.sql`)

Pada versi v1.0, `database/sipp_view.sql` menggabungkan `perkara_pihak1` / `perkara_pihak2` tanpa `LIMIT 1`, sedangkan deduplikasi antrean memakai `(sidang_date, sipp_jadwal_id, pihak_role)`.
- **SOP Operasional:** Jika satu perkara memiliki lebih dari satu pihak dengan peran sama (mis. **Penggugat I & II** atau **Tergugat I & II**) pada satu jadwal sidang, **arahkan pihak ke-2 untuk mendaftar manual melalui meja PTSP / Petugas Sidang**.
- **Rencana v1.1:** Kunci deduplikasi akan ditingkatkan ke `sipp_pihak_id` / `nik_hash` kanonikal SIPP.

---

## 6. Prosedur Update & Rollback (`GithubUpdaterService`)

- Jalankan fitur **Pembaruan GitHub** di `/petugas` (Admin Only) **di luar jam layanan `06:00–14:00 WIB`**.
- Pastikan ekstensi PHP `curl` dan `zip` (`ZipArchive`) aktif.
- Jika penyalinan gagal di tengah proses, `GithubUpdaterService` otomatis melakukan rollback dari folder backup sementara dan menjalankan `opcache_reset()`.
- Setelah update selesai, selalu verifikasi:
  ```bash
  curl -sS https://<DOMAIN_PRODUKSI>/api/v1/health.php
  ```
  Pastikan respons `{"ok":true,"service":"adil-pa-sanggau"}`.

---

## 7. Checklist Uji Lapangan Hari-H

- [ ] Buka `/display?kiosk=<DISPLAY_KIOSK_TOKEN>` di TV ruang tunggu (parameter `?kiosk=` otomatis hilang dari URL dan tersimpan sebagai cookie `HttpOnly`).
- [ ] Uji pindai QR dari jarak **1,5–2 meter** dengan kamera **Android & iOS** (pastikan fokus cepat pada petak `#f6f4ee` berlogo ADIL).
- [ ] Uji pendaftaran HP di lobi dengan GPS aktif (`Sah Tiba` hanya aktif setelah scan QR atau ACC petugas).
- [ ] Uji skenario tolak GPS / akurasi >120 m dan pastikan tombol bantuan / `ACC Petugas` berjalan lancar.
- [ ] Pastikan nomor WhatsApp bantuan PTSP (`628115660040`) aktif dan dipantau petugas.
- [ ] Uji cetak **PDF A4** pada tab `Eviden ZI` (pastikan latar putih, teks gelap, kop periode tercetak, dan warna grafik tampil).
- [ ] Uji buka file ekspor **CSV** `Eviden ZI` di **Microsoft Excel Windows** (kolom terpisah rapi dengan UTF-8 BOM).
