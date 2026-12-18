# Pemberitahuan Pustaka Pihak Ketiga (Third-Party Notices)

Sistem Antrean Sidang Dinamis Pengadilan Agama Sanggau hanya menggunakan pustaka pihak ketiga berlisensi permisif (MIT, BSD, ISC, Apache-2.0) untuk menjamin kebersihan hak cipta dan kelayakan pencatatan DJKI.

| Paket / Sumber Daya | Kategori | Lisensi | Kegunaan |
| :--- | :--- | :--- | :--- |
| React & React DOM | Frontend UI | MIT | Kerangka antarmuka pengguna PWA |
| TypeScript | Toolchain | Apache-2.0 | Pemeriksaan tipe statis ketat |
| Vite | Build Tool | MIT | Bundler aset statis untuk cPanel |
| Tailwind CSS | Styling | MIT | Utilitas tata letak & token warna kelembagaan |
| Motion (`motion`) | Animasi UI | MIT | Transisi antarmuka ringan & responsif |
| Lucide React | Ikon | ISC | Ikon antarmuka panel petugas & layanan publik |
| Leaflet | Pemetaan | BSD-2-Clause | Peta sebaran OTW khusus dasbor petugas |
| Esri World Imagery | Layanan Tile Peta | Ketentuan Layanan Esri (atribusi wajib `&copy; Esri World Imagery`) | Citra satelit dasar pada peta `/petugas` (ArcGIS Online) |
| qrcode | QR Renderer | MIT | Render QR Dinamis TOTP pada layar TV ruang tunggu |
| jsQR | QR Decoder | Apache-2.0 | Fallback pemindai QR kamera web bila BarcodeDetector tidak tersedia |
| Clash Grotesk & Satoshi | Tipografi (Fontshare / ITF) | Fontshare Free License | Tipografi tajuk & isi antarmuka layanan |
| IBM Plex Mono | Tipografi Monospace | SIL OFL 1.1 | Tipografi nomor perkara, jam WIB, & kode teknis |
| Inter | Tipografi Antarmuka | SIL OFL 1.1 | Dimuat secara kondisional khusus pada panel petugas (`/petugas`) |

## Dependensi Transitif Build-Time (Catatan Ringkas)

Dependensi berikut hanya digunakan pada proses build/toolchain frontend (tidak didistribusikan sebagai sumber terpisah):
- `lightningcss` (`MPL-2.0`) — optimasi CSS oleh Vite/Tailwind CSS.
- `caniuse-lite` (`CC-BY-4.0`) — basis data dukungan peramban saat kompilasi CSS.
