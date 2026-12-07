# Standar Penulisan Kode & Arsitektur Permanen — Antrean Sidang PA Sanggau

Dokumen ini menjadi acuan baku bagi pengembangan, pemeliharaan, dan audit kualitas **Sistem Antrean Sidang Dinamis Berbasis GPS — Pengadilan Agama Sanggau** (diadaptasi dari standar `astipa-clean`), memenuhi kepatuhan **UU PDP No. 27 Tahun 2022**, **UU Hak Cipta No. 28 Tahun 2014**, **SK KMA 2-144/KMA/SK/VIII/2022**, **SPBE**, dan eviden **Zona Integritas (WBK/WBBM)**.

---

## 1. Konvensi Penamaan & Modularitas

### 1.1 Batas Ukuran Berkas
- **Target ideal:** **250 – 650 baris** per berkas sumber non-generated.
- **Batas keras maksimum (*Hard Cap*):** **≤ 800 baris** untuk setiap berkas `.php`, `.ts`, `.tsx`, dan `.css`.
- Komponen atau layanan yang mendekati batas wajib dipecah berdasarkan tanggung jawab (`types/`, `hooks/`, `components/`, atau kelas Service terpisah di `src/Services/`).

### 1.2 Struktur Folder
- `bootstrap/app.php` & `config/config.php`: autoloading PSR-4 ringan dan pembacaan `.env`.
- `src/Core/`: fondasi lintas modul (`Database.php`, `HttpResponse.php`, `SecurityGuard.php`, `Helpers.php`).
- `src/Services/`: logika domain murni (`IdentityMatcher.php`, `GeoFenceService.php`, `DynamicQrService.php`, `SippScheduleRepository.php`, `QueueEngineService.php`, `StaffAuthService.php`, `ZiMetricsService.php`).
- `public/api/v1/*.php`: lapisan HTTP controller/router tipis tanpa SQL kompleks.
- `frontend/src/`: aplikasi PWA React 19 + TypeScript Strict yang dibuild ke aset statis di `public/`.

### 1.3 Konvensi Penamaan
- **Kelas PHP & Komponen React:** `PascalCase`.
- **Berkas Frontend (`.ts` / `.tsx`):** `kebab-case`.
- **Metode & Variabel (PHP & TypeScript):** `camelCase`.
- **Konstanta Global:** `UPPER_SNAKE_CASE`.
- **Kolom SQL & Field JSON API:** `snake_case`.

---

## 2. Standar Dokumentasi & Komentar

- Gunakan **Bahasa Indonesia formal, ringkas, dan presisi teknis**.
- Jelaskan **Mengapa (*Why*)**: dasar regulasi (UU PDP, SK KMA, Zona Integritas), invariants keamanan (isolasi read-only SIPP, anti-Fake GPS, anti-teleport, auto-purge GPS), serta aturan bisnis antrean dinamis.
- Dilarang komentar tautologis yang mengulang nama fungsi/baris kode, penanda `TODO` mengambang, dan pemisah ASCII-art (`// ========`).

---

## 3. Larangan & Standar Wajib Teknis

### 3.1 Backend (PHP 8.3+)
1. Wajib `declare(strict_types=1);` pada seluruh berkas PHP.
2. **Dilarang `SELECT *`:** seluruh kueri wajib menyebutkan nama kolom secara eksplisit.
3. **Dilarang blok `catch` kosong:** setiap pengecualian wajib dicatat konteksnya atau dikembalikan sebagai respons terstruktur.
4. **Dilarang SQL kompleks / DDL di endpoint HTTP** (`public/api/v1/*.php`).
5. **Isolasi Read-Only SIPP Mutlak:** `pdoSipp()` menjalankan `SET SESSION TRANSACTION READ ONLY` dan hanya membaca SQL View / tabel jadwal sidang hari ini.
6. **Proteksi NIK & GPS:** NIK hanya disimpan dalam bentuk HMAC-SHA256 + 4 digit tersamar; riwayat koordinat GPS mentah dibersihkan otomatis setiap akhir hari sidang.
7. **Tanpa Rahasia Statis:** seluruh kunci kriptografi (`APP_KEY`, `QR_SECRET`) dan kredensial basis data wajib bersumber dari `.env`.

### 3.2 Frontend (TypeScript, React, & PWA)
1. **Tanpa tipe `any`:** dilarang `any`, `as any`, maupun membungkam linter dengan `eslint-disable`.
2. **Disiplin React Hooks:** dilarang `setState` sinkron di tubuh `useEffect`; nol dead code (`knip` = 0 isu).
3. **Tanpa log konsol produksi:** `no-console: error`.
4. **Integritas Visual PA Sanggau:** hijau zamrud `#0b4f35`/`#083b28`, emas `#c98a00`/`#ffb300`, latar terang kontras tinggi `#f7faf8`, sudut tegas `rounded-[2px]`–`rounded-[4px]`, responsif di `360px` dan `1440px`.

---

## 4. Checklist Wajib Sebelum Commit & Push Gate

1. Sintaks & uji backend:
   ```bash
   php scripts/periksa_sintaks.php
   php tests/run.php
   ```
2. Audit batas ≤ 800 baris:
   ```bash
   find src public/api/v1 scripts tests -name '*.php' -exec wc -l {} + | awk '$1 > 800 && $2 != "total"'
   find frontend/src \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' \) -exec wc -l {} + | awk '$1 > 800 && $2 != "total"'
   ```
3. Audit higiene SQL & error handling:
   ```bash
   rg -n -U "catch\s*\([^)]+\)\s*\{\s*\}" src/ public/api/v1/
   rg -n -i "SELECT\s+\*" src/ public/api/v1/
   ```
4. Toolchain frontend & build PWA:
   ```bash
   cd frontend && npx tsc -b && npx eslint . && npx knip --no-progress && npm run build
   ```
5. Komit atomik lokal dengan Conventional Commits; **dilarang `git push` tanpa persetujuan eksplisit pengguna**.
