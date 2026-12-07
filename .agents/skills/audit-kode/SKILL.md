---
name: audit-kode
description: Audit kebersihan kode, batas ukuran berkas ≤ 800 baris, disiplin unslop, dead code, dan kepatuhan CODING_STANDARDS.md pada Antrean Sidang PA Sanggau.
---

# Audit Kode — Antrean Sidang PA Sanggau

Jalankan pemeriksaan berikut secara berurutan sebelum menyatakan perubahan selesai:

1. **Sintaks & Pengujian Backend:**
   ```bash
   php scripts/periksa_sintaks.php
   php tests/run.php
   ```
2. **Batas Ukuran Berkas (Hard Cap ≤ 800 baris):**
   ```bash
   find src public/api/v1 scripts tests -name '*.php' -exec wc -l {} + | awk '$1 > 800 && $2 != "total"'
   find frontend/src \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' \) -exec wc -l {} + | awk '$1 > 800 && $2 != "total"'
   ```
3. **Audit Anti-Slop & Higiene Kode:**
   - Cek zero `SELECT *`: `rg -n -i "SELECT\s+\*" src/ public/api/v1/`
   - Cek zero `catch` kosong: `rg -n -U "catch\s*\([^)]+\)\s*\{\s*\}" src/ public/api/v1/`
   - Cek zero banner ASCII dekoratif: `rg -n "={8,}|-{12,}" src/ public/api/v1/ frontend/src/`
   - Cek zero `eslint-disable` & `console.` di `frontend/src/`.
4. **Toolchain Frontend:**
   ```bash
   cd frontend && npx tsc -b && npx eslint . && npx knip --no-progress && npm run build
   ```
5. Laporkan seluruh temuan secara faktual beserta perintah perbaikan jika ada yang belum hijau.
