#!/usr/bin/env bash
# Sinkronisasi hasil build frontend/dist ke public/ tanpa menghapus endpoint API dan .htaccess.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${ROOT_DIR}/frontend/dist"
PUBLIC_DIR="${ROOT_DIR}/public"

if [[ ! -d "${DIST_DIR}" ]]; then
  echo "Folder frontend/dist belum tersedia. Jalankan npm run build di folder frontend." >&2
  exit 1
fi

rm -rf "${PUBLIC_DIR}/assets" "${PUBLIC_DIR}/brand"
rm -f "${PUBLIC_DIR}/index.html" "${PUBLIC_DIR}/manifest.webmanifest" "${PUBLIC_DIR}/sw.js" "${PUBLIC_DIR}/registerSW.js"
rm -f "${PUBLIC_DIR}"/workbox-*.js "${PUBLIC_DIR}/favicon.ico" "${PUBLIC_DIR}/favicon-16x16.png" "${PUBLIC_DIR}/favicon-32x32.png" "${PUBLIC_DIR}/icon-192.png" "${PUBLIC_DIR}/icon-512.png" "${PUBLIC_DIR}/apple-touch-icon.png" "${PUBLIC_DIR}/hero-atrium.jpg" "${PUBLIC_DIR}/adil-mark.png"

cp -r "${DIST_DIR}"/* "${PUBLIC_DIR}/"
echo "Sinkronisasi aset web ke public/ selesai."
