# Isian Form Pengajuan Izin Aplikasi — SINOVA Badilag (ADIL PA Sanggau)

Panduan isian siap salin untuk modal **Ajukan izin aplikasi** pada portal `app.badilag.net/sinova/inovasi/izin`.

---

## 1. Nama aplikasi *

```text
ADIL (Antrean Dinamis & Integrasi Lokasi)
```

---

## 2. Tujuan & masalah yang diselesaikan *

```text
Tujuan:
Menghadirkan sistem antrean sidang berbasis lokasi (geofence GPS) dan validasi QR dinamis yang terintegrasi secara aman (100% Read-Only) dengan jadwal sidang SIPP, guna mewujudkan pelayanan persidangan yang tertib, adil, transparan, dan terukur sebagai eviden Pembangunan Zona Integritas (WBK/WBBM) pada Pengadilan Agama Sanggau serta siap direplikasi secara nasional di lingkungan Peradilan Agama.

Masalah yang diselesaikan:
1. Antrean sidang konvensional bersifat statis sehingga memicu penumpukan pihak di ruang tunggu sejak pagi dan ketidakadilan apabila pihak yang mendaftar lebih awal belum hadir secara fisik di pengadilan.
2. Potensi antrean fiktif atau manipulasi kehadiran jarak jauh (Fake GPS) yang tidak dapat dideteksi pada sistem pendaftaran antrean biasa.
3. Beban verifikasi manual petugas terhadap kecocokan identitas pihak dengan jadwal sidang SIPP harian serta keterbatasan pelacakan status kedatangan pihak (sedang dalam perjalanan vs sudah hadir sah di ruang tunggu).
4. Risiko paparan data pribadi (nama lengkap dan NIK) pada papan informasi publik yang perlu diselaraskan dengan UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan SK KMA Nomor 2-144/KMA/SK/VIII/2022.
5. Belum tersedianya perekaman otomatis statistik waktu tunggu, tingkat kehadiran, adopsi layanan digital (PWA), dan survei kepuasan masyarakat (bintang 1–5) yang siap ekspor untuk eviden Zona Integritas.

Catatan Non-Duplikasi:
ADIL tidak menduplikasi fungsi pencatatan perkara SIPP, pendaftaran perkara e-Court, maupun pelaporan kinerja Kinsatker/APS Badilag. ADIL melengkapi celah operasional manajemen kehadiran ruang sidang (last-mile) melalui akses SQL View SIPP 100% Read-Only dengan hak akses kolom minimal (Least-Privilege).
```

---

## 3. Rencana teknologi

```text
PHP 8.2+ Native (PDO, tanpa framework berat), MySQL 8 / MariaDB 10.11 (dengan dukungan SQLite untuk uji lokal), SQL View SIPP 100% Read-Only (Least-Privilege), React 19 + TypeScript + Vite 6 + Tailwind CSS v4 (PWA statis), Geofence Haversine + Dynamic QR TOTP HMAC-SHA256 (45 detik), Leaflet (peta OTW petugas), kompatibel Shared Hosting cPanel standar.
```

---

## 4. Lampiran Dokumen PDF (Maksimal 10 MB per berkas)

1. **Dokumen analisa (PDF) \*:** `docs/sinova/01_Dokumen_Analisa_ADIL_PA_Sanggau.pdf`
2. **Dokumen blueprint (PDF) \*:** `docs/sinova/02_Dokumen_Blueprint_ADIL_PA_Sanggau.pdf`
