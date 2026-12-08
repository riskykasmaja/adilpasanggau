# ADIL — Antrean Dinamis & Integrasi Lokasi

**Pengadilan Agama Sanggau (Mahkamah Agung Republik Indonesia)**  
Hak Cipta © 2026 Pengadilan Agama Sanggau • Pencipta (Hak Moral): **Nisrina Hasna' Husnia & Tim Inovasi Pengadilan Agama Sanggau**.

---

## Ringkasan Inovasi

**ADIL** adalah aplikasi Progressive Web App (PWA — dapat dipasang langsung di Android & iOS) untuk pengelolaan antrean sidang dinamis berbasis lokasi GPS tanpa mewajibkan pihak membuat akun:

1. **Identifikasi Tanpa Akun & Isolasi SIPP Read-Only:** Pihak memasukkan Nama + NIK dan izin lokasi GPS; pencocokan dilakukan penuh di server terhadap jadwal sidang hari berjalan (`v_sipp_jadwal_pihak_hari_ini`, 100% *Read-Only*) dengan ambang kecocokan **≥ 80%**. Daftar pihak SIPP tidak pernah diekspos ke klien publik.
2. **Validasi Kehadiran Hybrid (Anti-Fake GPS):** Menggabungkan **Geofence radius Pengadilan + akurasi GPS + pemindaian QR Dinamis ruang tunggu (TOTP 45 detik)** serta tombol verifikasi manual **Petugas Sidang** ber-audit log.
3. **Antrean Dinamis Mutlak:** Pihak yang tiba dan terverifikasi sah di pengadilan (`ARRIVED_VERIFIED`) **mutlak bergeser ke urutan terdepan** di atas pihak yang masih dalam perjalanan (`PRE_QUEUE`), diurutkan berdasarkan waktu sah tiba.
4. **Layar TV Ruang Tunggu (`/display`):** Papan antrean per ruang sidang dengan masking nama sesuai UU PDP & SK KMA 2-144/2022, QR Dinamis 45 detik, serta panggilan suara Bahasa Indonesia.
5. **Dasbor Petugas, Eviden Zona Integritas, & Survei Kepuasan (`/petugas`):** Kontrol panggilan sidang, peta sebaran OTW (Leaflet + OSM), rekap statistik pemanfaatan & adopsi PWA, **Survei Kepuasan Layanan bintang 1–5**, ekspor CSV bebas PII, dan laporan siap cetak untuk eviden WBK/WBBM.

---

## Arsitektur & Teknologi

- **Backend:** PHP 8.3+ modular (`strict_types=1`, PDO) — siap jalan di shared hosting **cPanel** maupun VPS/lokal.
- **Frontend:** React 19 + TypeScript Strict + Vite + Tailwind CSS + `vite-plugin-pwa` (dibuild ke aset statis `public/`).
- **Basis Data Terpisah:**
  - `antrian_db` (MySQL/MariaDB di produksi, SQLite untuk uji lokal).
  - `sipp_db` (**100% Read-Only** melalui SQL View lintas-skema `v_sipp_jadwal_pihak_hari_ini` atau mode `direct`/`mock`).

---

## Instalasi Ringkas

1. Salin berkas konfigurasi dan isi seluruh nilai rahasia:
   ```bash
   cp .env.example .env
   ```
   Pastikan `APP_KEY` dan `QR_SECRET` diisi masing-masing minimal **64 karakter hex acak** (contoh: `openssl rand -hex 32`), serta isi `SEED_ADMIN_PASSWORD` minimal 12 karakter kuat.
2. Untuk produksi MySQL/MariaDB cPanel, pasang skema dan SQL View baca-saja SIPP:
   ```bash
   php scripts/install_sipp_view.php
   ```
3. Inisialisasi akun admin awal:
   ```bash
   php scripts/seed_staff.php
   ```
4. Jadwalkan cron harian untuk penghapusan otomatis koordinat GPS (UU PDP No. 27/2022):
   ```cron
   5 0 * * * php /path/ke/adil/scripts/purge_gps_harian.php
   ```
5. Jalankan verifikasi kode dan pengujian:
   ```bash
   php scripts/periksa_sintaks.php
   php tests/run.php
   cd frontend && npx tsc -b && npx eslint . && npx knip --no-progress && npm run build
   ```

---

## Kepatuhan Keamanan & Hak Cipta

- Panduan instalasi & hosting cPanel lengkap: [INSTALL.md](INSTALL.md)
- Rujukan keamanan & UU PDP: [SECURITY.md](SECURITY.md)
- Standar penulisan kode: [CODING_STANDARDS.md](CODING_STANDARDS.md)
- Hak Cipta & izin replikasi satker MA RI: [LICENSE](LICENSE)
- Lisensi pustaka pihak ketiga: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
