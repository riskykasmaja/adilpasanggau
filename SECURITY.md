# Kebijakan Keamanan & Kepatuhan UU PDP

Dokumen ini menetapkan kontrol keamanan permanen pada **Sistem Antrean Sidang Dinamis PA Sanggau** guna memenuhi **UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)** dan **SK KMA No. 2-144/KMA/SK/VIII/2022**.

## 1. Isolasi Basis Data SIPP (100% Read-Only & Least-Privilege)
- Sistem hanya membaca jadwal sidang hari berjalan melalui koneksi akun MySQL khusus baca-saja (`SELECT`) pada *SQL View* `v_sipp_jadwal_pihak_hari_ini`.
- Hak akses akun SIPP wajib dibatasi secara ketat hanya pada **5 tabel dan kolom minimal** menggunakan skrip `database/sipp_least_privilege.sql` (`perkara_jadwal_sidang`, `perkara`, `perkara_pihak1`, `perkara_pihak2`, dan hanya 3 kolom `id, nama, nomor_indentitas` pada tabel `pihak` — seluruh tabel SIPP lain dan kolom sensitif seperti alamat/telepon/email tidak dapat dibaca).
- Pengguna publik **tidak pernah** mengakses atau menerima daftar nama/perkara mentah dari SIPP; pencocokan identitas Nama utama (mengabaikan `bin`/`binti` dan setelahnya) + NIK dilakukan sepenuhnya di server dengan ambang skor ≥ 80%.

## 2. Pelindungan Data Pribadi (NIK & Lokasi GPS)
- **NIK Tanpa Plaintext:** NIK yang dimasukkan pihak hanya dipakai di memori server untuk verifikasi kecocokan dan disimpan sebagai `HMAC-SHA256(nik, APP_KEY)` beserta 4 digit tersamar (`****1234`) guna deduplikasi dan audit.
- **Privasi Lokasi GPS:** Koordinat GPS hanya diambil setelah persetujuan eksplisit pengguna, tidak pernah dikirimkan ke pihak lain maupun layar TV ruang tunggu, dan **dihapus otomatis (auto-purge)** setiap akhir hari sidang (`scripts/purge_gps_harian.php` + pembersihan malas saat pergantian hari). Data agregat non-lokasi (jarak awal, waktu tunggu, metode validasi) tetap dipertahankan untuk eviden Zona Integritas.
- **Masking Publik:** Layar TV `/display` hanya menampilkan Nomor Perkara, Ruang Sidang, Status Kehadiran, serta inisial tersamar (`B*** S******`).

## 3. Pertahanan Anti-Fake GPS & Anti-Abuse
- Pengesahan kedatangan mandiri (`ARRIVED_VERIFIED`) mewajibkan **Geofence PA Sanggau + batas akurasi GPS + pemindaian QR Dinamis (TOTP HMAC-SHA256 45 detik)** di ruang tunggu.
- Deteksi anomali kecepatan perpindahan (*impossible travel speed*) menandai dugaan spoofing untuk diperiksa petugas.
- *Rate limiting* berlaku pada pendaftaran antrean, pembaruan GPS, dan login petugas (5 percobaan per 15 menit).
- Seluruh aksi petugas dilindungi sesi `HttpOnly`/`SameSite=Strict`, verifikasi token CSRF, dan dicatat pada tabel `audit_logs`.

## 4. Pelaporan Kerentanan
Laporkan temuan kerentanan secara bertanggung jawab kepada Tim TI / Pranata Komputer Pengadilan Agama Sanggau melalui jalur resmi internal instansi sebelum publikasi eksternal.
