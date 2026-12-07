# Workspace Rules — Sistem Antrean Sidang Dinamis PA Sanggau (`GEMINI.md`)

Aturan kerja permanen ini diadaptasi dari standar kualitas `astipa-clean` dan berlaku mengikat untuk seluruh pengembangan aplikasi **Antrean Sidang Dinamis Pengadilan Agama Sanggau**.

## 1. Standar Kode & Modularitas
- Rujukan utama: `CODING_STANDARDS.md`.
- Target ukuran berkas sumber non-generated: **250–650 baris**, batas keras maksimum (*Hard Cap*): **≤ 800 baris** per berkas `.php`, `.ts`, `.tsx`, dan `.css`.
- Bahasa komentar & DocBlock: **Bahasa Indonesia formal, ringkas, menjelaskan *Mengapa* (Why)** — dilarang komentar tautologis dan dilarang banner ASCII dekoratif (`// ========`).
- Penamaan: PHP kelas `PascalCase`, metode/variabel `camelCase`, frontend berkas `kebab-case`, kolom SQL & JSON payload `snake_case`.

## 2. Invariants Keamanan, SIPP, & UU PDP (Mutlak)
- **SIPP 100% Read-Only:** Koneksi SIPP hanya melalui `SET SESSION TRANSACTION READ ONLY` dan SQL View `v_sipp_jadwal_pihak_hari_ini`. Operasi tulis ke basis data SIPP dilarang mutlak.
- **Tanpa Akses SIPP dari Klien Publik:** Pengguna publik tidak pernah diberi daftar perkara/nama dari SIPP secara terbuka; pencocokan dilakukan penuh di backend berdasarkan input **Nama + NIK (ambang ≥ 80%)**.
- **Pelindungan Data Pribadi (UU PDP No. 27/2022 & SK KMA 2-144/2022):**
  - NIK tidak pernah disimpan plaintext — hanya `HMAC-SHA256` hash + 4 digit tersamar.
  - Koordinat GPS mentah tidak pernah diekspos ke publik/sesama pihak dan wajib melalui **auto-purge harian** (`scripts/purge_gps_harian.php`).
  - Nama pihak pada layar TV `/display` dan respons publik wajib disamarkan.
- **Anti-Fake GPS:** Pengesahan tiba di pengadilan (`ARRIVED_VERIFIED`) mewajibkan Geofence GPS + Scan QR Dinamis (TOTP 45 detik) atau verifikasi manual Petugas Sidang ber-audit log.
- **Larangan Teknis:**
  - Backend PHP: dilarang `SELECT *`, dilarang blok `catch` kosong, dilarang SQL kompleks langsung di endpoint `public/api/v1/*.php`, dilarang menyimpan rahasia/kredensial di kode sumber.
  - Frontend TS/React: dilarang `any`, dilarang `eslint-disable` untuk membungkam rule inti, dilarang `console.log`/`warn`/`error` di produksi (`no-console: error`), dilarang `setState` sinkron di tubuh `useEffect`, `knip` wajib **0 isu**.

## 3. Identitas Visual Kelembagaan PA Sanggau (Anti-AI Slop)
- Palet resmi: Hijau Zamrud (`#0b4f35` / `#083b28` / `#146c43`), Emas Mahkamah Agung (`#c98a00` / `#ffb300`), latar terang bersih (`#f7faf8` / `#eef5f1`), batas presisi (`#cfe0d7`), sudut tegas (`rounded-[2px]` – `rounded-[4px]`).
- Dilarang pola AI generik: gradien ungu/indigo, kartu bento neon, emoji/sparkles dekoratif, `rounded-xl shadow-lg` seragam, atau `backdrop-blur` tanpa fungsi.
- Wajib teruji responsif pada `360px` (mobile pihak) dan `1440px` (dasbor petugas & TV ruang tunggu) tanpa *horizontal overflow*.

## 4. Verifikasi Wajib & Push Gate
- Setiap perubahan wajib lulus: `php scripts/periksa_sintaks.php`, `php tests/run.php`, audit batas ≤ 800 baris, audit zero `SELECT *` & `catch` kosong, serta `tsc -b`, `eslint .`, `knip`, dan `vite build`.
- **Hard Push Gate:** Dilarang keras menjalankan `git push` atau perintah deploy otomatis tanpa persetujuan eksplisit pengguna.
