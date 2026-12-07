---
name: cek-keamanan
description: Audit keamanan berlapis, kepatuhan UU PDP No. 27/2022, isolasi SIPP Read-Only, anti-Fake GPS, dan header HTTP pada Antrean Sidang PA Sanggau.
---

# Cek Keamanan & Kepatuhan UU PDP — Antrean Sidang PA Sanggau

Wajib dijalankan setiap kali mengubah otentikasi petugas, pencocokan SIPP, validasi GPS/QR, atau header HTTP:

1. **Isolasi SIPP 100% Read-Only:**
   - Pastikan `Database::pdoSipp()` mengeksekusi `SET SESSION TRANSACTION READ ONLY`.
   - Pastikan tidak ada kueri `INSERT`/`UPDATE`/`DELETE`/`DROP`/`ALTER` ke koneksi SIPP.
   - Pastikan endpoint publik tidak pernah mengekspos daftar perkara/nama mentah dari SIPP.
2. **Pelindungan Data Pribadi (UU PDP No. 27/2022 & SK KMA 2-144/2022):**
   - Pastikan NIK hanya disimpan sebagai HMAC-SHA256 (`nik_hash`) + 4 digit tersamar, bukan plaintext.
   - Pastikan koordinat GPS mentah tidak dikembalikan pada respons `/api/v1/display.php` maupun daftar antrean publik.
   - Pastikan mekanisme auto-purge GPS harian (`scripts/purge_gps_harian.php` & lazy cleanup) berjalan tanpa menghapus agregat eviden Zona Integritas.
3. **Anti-Fake GPS & Anti-Abuse:**
   - Pastikan pengesahan `ARRIVED_VERIFIED` mandiri mewajibkan Geofence + akurasi + QR Dinamis TOTP yang valid.
   - Pastikan rate limiting aktif pada pendaftaran antrean dan login petugas.
   - Pastikan seluruh aksi petugas memverifikasi sesi terotentikasi, token CSRF, dan menulis `audit_logs`.
4. **HTTP Headers & Rahasia:**
   - Verifikasi tidak ada kredensial/kunci rahasia hard-coded di `src/`, `public/`, maupun `frontend/src/`.
   - Verifikasi header keamanan (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) aktif pada `HttpResponse.php` dan `public/.htaccess`.
