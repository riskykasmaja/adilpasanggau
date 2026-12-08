# Isian Form Pengajuan Izin Aplikasi — SINOVA Badilag (ADIL PA Sanggau)

Panduan isian siap salin untuk modal **Ajukan izin aplikasi** pada portal `app.badilag.net/sinova/inovasi/izin` (sudut pandang pengajuan izin sebelum pembangunan aplikasi).

---

## 1. Nama aplikasi *

```text
ADIL (Antrean Dinamis & Integrasi Lokasi)
```

---

## 2. Tujuan & masalah yang diselesaikan *

```text
Tujuan:
Membangun sistem antrean sidang berbasis lokasi (geofence GPS) dan validasi QR dinamis yang akan diintegrasikan secara aman (100% Read-Only) dengan jadwal sidang SIPP, guna mewujudkan pelayanan persidangan yang tertib, adil, transparan, dan terukur sebagai pendukung Pembangunan Zona Integritas (WBK/WBBM) pada Pengadilan Agama Sanggau serta disiapkan agar mudah direplikasi di lingkungan Peradilan Agama.

Masalah yang ingin diselesaikan:
1. Antrean sidang konvensional masih bersifat statis sehingga memicu penumpukan pihak di ruang tunggu sejak pagi dan menimbulkan ketidakadilan apabila pihak yang mendaftar lebih awal belum hadir secara fisik di gedung pengadilan.
2. Pendaftaran antrean daring biasa tanpa validasi kehadiran fisik berpotensi menimbulkan antrean fiktif atau manipulasi lokasi jarak jauh (Fake GPS).
3. Verifikasi manual kecocokan identitas pihak terhadap jadwal sidang SIPP harian masih membebani petugas sidang serta belum memberikan visibilitas status kedatangan pihak (sedang dalam perjalanan dibandingkan sudah hadir sah di ruang tunggu).
4. Penayangan nama lengkap pihak pada papan informasi ruang tunggu berisiko membuka data pribadi, sehingga diperlukan rancangan yang sejak awal patuh terhadap UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan SK KMA Nomor 2-144/KMA/SK/VIII/2022.
5. Pengukuran waktu tunggu aktual, tingkat kehadiran sah, dan kepuasan masyarakat pasca-layanan persidangan belum terekam secara sistematis untuk mendukung eviden Zona Integritas.

Catatan Non-Duplikasi:
Aplikasi yang akan dibangun ini tidak menduplikasi fungsi pencatatan perkara SIPP, pendaftaran perkara e-Court, maupun pelaporan kinerja Kinsatker/APS Badilag. ADIL dirancang untuk melengkapi celah operasional manajemen kehadiran ruang sidang tatap muka (last-mile) melalui akses SQL View SIPP 100% Read-Only dengan hak akses kolom minimal (Least-Privilege).
```

---

## 3. Rencana teknologi

```text
PHP 8.2+ Native (PDO), MySQL 8 / MariaDB 10.11, integrasi SQL View SIPP 100% Read-Only (Least-Privilege), React 19 + TypeScript + Vite + Tailwind CSS (Progressive Web App statis), Geofence Haversine + Dynamic QR TOTP HMAC-SHA256 (rotasi 45 detik), Leaflet (peta pantau petugas), ramah Shared Hosting cPanel standar.
```

---

## 4. Lampiran Dokumen PDF (Maksimal 10 MB per berkas)

1. **Dokumen analisa (PDF) \*:** `docs/sinova/01_Dokumen_Analisa_ADIL_PA_Sanggau.pdf`
2. **Dokumen blueprint (PDF) \*:** `docs/sinova/02_Dokumen_Blueprint_ADIL_PA_Sanggau.pdf`
