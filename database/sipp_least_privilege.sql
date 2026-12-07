-- Skrip Hak Akses Paling Kecil (Least-Privilege Read-Only) untuk Akun SIPP ADIL
-- Hanya memberikan hak SELECT pada 5 tabel dan kolom spesifik yang benar-benar dipakai.
-- Seluruh tabel SIPP lain (keuangan perkara, e-doc BAS, putusan, alamat, telepon, dsb.) TIDAK dapat diakses.
--
-- Ganti `sipp_db`, `adil_sipp_ro`, `127.0.0.1`, dan kata sandi kuat sebelum dijalankan oleh DBA/Admin.

-- CREATE USER IF NOT EXISTS 'adil_sipp_ro'@'127.0.0.1' IDENTIFIED BY 'GANTI_PASSWORD_KUAT_MINIMAL_24_KARAKTER';

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'adil_sipp_ro'@'127.0.0.1';

-- 1. Jadwal sidang (hanya kolom jadwal & ruangan)
GRANT SELECT (id, perkara_id, tanggal_sidang, jam_sidang, agenda, ruangan_id, ruangan, ditunda, sidang_keliling)
    ON `sipp_db`.`perkara_jadwal_sidang` TO 'adil_sipp_ro'@'127.0.0.1';

-- 2. Metadata nomor & jenis perkara
GRANT SELECT (perkara_id, nomor_perkara, jenis_perkara_nama)
    ON `sipp_db`.`perkara` TO 'adil_sipp_ro'@'127.0.0.1';

-- 3. Relasi pihak 1 & pihak 2
GRANT SELECT (perkara_id, pihak_id, nama)
    ON `sipp_db`.`perkara_pihak1` TO 'adil_sipp_ro'@'127.0.0.1';

GRANT SELECT (perkara_id, pihak_id, nama)
    ON `sipp_db`.`perkara_pihak2` TO 'adil_sipp_ro'@'127.0.0.1';

-- 4. Identitas pihak (HANYA id, nama, dan nomor_indentitas — tanpa alamat/telepon/email/tanggal_lahir)
GRANT SELECT (id, nama, nomor_indentitas)
    ON `sipp_db`.`pihak` TO 'adil_sipp_ro'@'127.0.0.1';

FLUSH PRIVILEGES;
