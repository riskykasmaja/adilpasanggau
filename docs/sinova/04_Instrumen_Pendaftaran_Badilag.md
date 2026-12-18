# Paket Instrumen Pendaftaran Inovasi Badilag (SINOVA) — ADIL PA Sanggau

Dokumen ini menghimpun seluruh instrumen administratif dan teknis yang dibutuhkan untuk pengajuan izin & pendaftaran aplikasi **ADIL (Antrean Dinamis & Integrasi Lokasi)** pada portal **SINOVA Direktorat Jenderal Badan Peradilan Agama Mahkamah Agung RI**.

---

## 1. Checklist Kelengkapan Berkas SINOVA / Badilag

| No | Instrumen / Berkas | File Tersedia | Status |
| :- | :--- | :--- | :--- |
| 1 | Isian Formulir Pengajuan Izin SINOVA (Copy-Paste) | `docs/sinova/ISIAN_FORM_SINOVA.md` | Siap |
| 2 | Dokumen Analisa Kebutuhan (PDF A4, 4 halaman) | `docs/sinova/01_Dokumen_Analisa_ADIL_PA_Sanggau.pdf` | Siap |
| 3 | Dokumen Blueprint Arsitektur (PDF A4, 4 halaman) | `docs/sinova/02_Dokumen_Blueprint_ADIL_PA_Sanggau.pdf` | Siap |
| 4 | Buku Manual Penggunaan & Instalasi (PDF A4) | `docs/sinova/03_Buku_Manual_ADIL_PA_Sanggau.pdf` | Siap |
| 5 | Paket Instrumen Surat Pernyataan, Pakta Integritas, & UAT (PDF A4) | `docs/sinova/04_Instrumen_Pendaftaran_Badilag.pdf` | Siap |
| 6 | Video Promosi & Demo Aplikasi (16:9 & 9:16 via Google Colab) | `docs/promosi/ADIL_Video_Promo_Colab.ipynb` | Siap |
| 7 | Repositori Kode Sumber Terbuka Replikasi Satker | `https://github.com/riskykasmaja/adilpasanggau` | Siap |

---

## 2. Surat Pernyataan Keaslian Karya & Kesediaan Replikasi

**SURAT PERNYATAAN KEASLIAN INOVASI & KESEDIAAN REPLIKASI**

Yang bertanda tangan di bawah ini, atas nama **Tim Inovasi Pengadilan Agama Sanggau**:
- **Nama Aplikasi:** ADIL (Antrean Dinamis & Integrasi Lokasi)
- **Satuan Kerja Pengusul:** Pengadilan Agama Sanggau
- **Pencipta (Hak Moral):** Risky Kasmaja & Tim Inovasi Pengadilan Agama Sanggau
- **Repositori Kode Sumber:** `https://github.com/riskykasmaja/adilpasanggau`

Menyatakan dengan sesungguhnya bahwa:
1. Aplikasi **ADIL** merupakan karya inovasi orisinal yang dirancang untuk menyelesaikan masalah penumpukan antrean fisik di ruang tunggu sidang pengadilan agama tanpa mengubah atau menulis data ke basis data SIPP.
2. Aplikasi ini **tidak memungut biaya** dan terbuka bebas untuk direplikasi oleh seluruh satuan kerja di lingkungan Badan Peradilan Agama Mahkamah Agung RI (konfigurasi satker cukup melalui berkas `.env`).
3. Apabila di kemudian hari ditemukan ketidaksesuaian dengan kebijakan Direktorat Jenderal Badan Peradilan Agama, kami bersedia melakukan penyesuaian atau penarikan sesuai ketentuan yang berlaku.

Sanggau, ____ Desember 2026  
Mengetahui,  
**Ketua Pengadilan Agama Sanggau** &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; **Ketua Tim Inovasi PA Sanggau**

*(Materai & Tanda Tangan)*

---

## 3. Pakta Integritas Keamanan Data & Isolasi SIPP

**PAKTA INTEGRITAS PELINDUNGAN DATA PRIBADI & ISOLASI SIPP**

Tim Inovasi Pengadilan Agama Sanggau menjamin bahwa seluruh alur data pada aplikasi **ADIL** mematuhi **UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi** dan **SK KMA No. 2-144/KMA/SK/VIII/2022** melalui mekanisme berikut:
1. **Isolasi SIPP 100% Read-Only:** Seluruh akses ke basis data SIPP berjalan di bawah transaksi `SET SESSION TRANSACTION READ ONLY` melalui SQL View `v_sipp_jadwal_pihak_hari_ini`. Tidak ada perintah `INSERT`, `UPDATE`, `DELETE`, `ALTER`, maupun `DROP` terhadap SIPP.
2. **Nol Penyimpanan NIK Plaintext:** NIK pihak hanya dicocokkan di memori untuk verifikasi identitas (ambang ≥ 80%) dan disimpan sebagai `HMAC-SHA256` hash + 4 digit tersamar.
3. **Nol Paparan Data Pribadi di Layar Publik:** Papan layar TV `/display` hanya menampilkan QR dinamis TOTP 45 detik dan menyamarkan nama pihak; koordinat GPS pihak tidak pernah dipublikasikan dan dihapus otomatis harian melalui `scripts/purge_gps_harian.php`.
4. **Anti-Fake GPS & Anti-Bot:** Pengesahan kehadiran di gedung pengadilan (`ARRIVED_VERIFIED`) mewajibkan geofence GPS akurat + scan QR TOTP 45 detik atau ACC Petugas ber-audit log, serta dilindungi Cloudflare Turnstile, rate limiting, dan header keamanan HTTP ketat (`CSP`, `X-Frame-Options: DENY`, `SameSite`).

---

## 4. Berita Acara Uji Coba Teknis (UAT & Security Verification)

Ringkasan hasil pengujian terotomasi dan audit keamanan pra-implementasi:
- **Pemeriksaan Sintaks PHP:** `php scripts/periksa_sintaks.php` → **31 berkas diperiksa, 0 bermasalah**.
- **Pengujian Unit Backend:** `php tests/run.php` → **19 skenario lulus, 0 gagal (81 asersi)** meliputi `GeoFenceService`, `DynamicQrService`, `IdentityMatcher`, `QueueEngineService`, `GithubUpdaterService`, dan `TurnstileService`.
- **Audit Statis Frontend & TypeScript:** `eslint .` (**0 error**), `knip --no-progress` (**0 isu**), `tsc -b && vite build` (**sukses**).
- **Audit Keamanan Lapisan Web & Cloudflare:** Resolusi `CF-Connecting-IP` tervalidasi CIDR, `verifySameOrigin()` fail-closed pada `POST` produksi, `TurnstileService` fail-closed sebelum query SIPP, zero `SELECT *`, zero empty `catch`.

---

## 5. Matriks Kesesuaian Kriteria Inovasi Badilag

| Kriteria Penilaian | Implementasi pada ADIL PA Sanggau |
| :--- | :--- |
| **Kebaruan & Nilai Tambah** | Mengubah antrean statis menjadi antrean dinamis berbasis lokasi aktual (*real-time arrival priority*) + QR TOTP 45 detik anti-Fake GPS. |
| **Dampak bagi Pencari Keadilan** | Pihak dari kecamatan jauh (Sanggau) memantau antrean dari ponsel tanpa menunggu berjam-jam di ruang tunggu; penyandang disabilitas/lansia lebih nyaman. |
| **Efisiensi & Eviden ZI** | Otomatis merekam statistik waktu tunggu, jarak tempuh, adopsi PWA, dan survei kepuasan 1–5 bintang ke ekspor CSV eviden Zona Integritas (WBK/WBBM). |
| **Kemudahan Replikasi Nasional** | Berjalan di hosting PHP 8.2+ / cPanel standar maupun VPS tanpa Node.js di produksi; identitas satker & koordinat cukup diatur di `.env`. |
