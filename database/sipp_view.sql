-- SQL View Read-Only SIPP (Kompatibel cPanel MariaDB 10.11 tanpa DEFINER)
-- Ganti `sipp_db` dengan nama basis data SIPP satuan kerja pada saat instalasi produksi.
-- Catatan kolom asli SIPP MA RI: tabel `pihak` memakai ejaan `nomor_indentitas`.

CREATE OR REPLACE SQL SECURITY INVOKER VIEW `v_sipp_jadwal_pihak_hari_ini` AS
SELECT
    pjs.id AS sipp_jadwal_id,
    pjs.perkara_id AS sipp_perkara_id,
    pjs.tanggal_sidang AS tanggal_sidang,
    pjs.jam_sidang AS jam_sidang,
    COALESCE(NULLIF(TRIM(pjs.agenda), ''), 'Persidangan') AS agenda,
    COALESCE(pjs.ruangan_id, 1) AS ruangan_id,
    COALESCE(NULLIF(TRIM(pjs.ruangan), ''), 'Ruang Sidang 1') AS ruangan_nama,
    p.nomor_perkara AS nomor_perkara,
    COALESCE(NULLIF(TRIM(p.jenis_perkara_nama), ''), 'Perkara') AS jenis_perkara,
    'pihak1' AS pihak_role,
    COALESCE(NULLIF(TRIM(ph.nama), ''), TRIM(pp1.nama)) AS pihak_nama,
    COALESCE(TRIM(ph.nomor_indentitas), '') AS pihak_nik
FROM `sipp_db`.`perkara_jadwal_sidang` pjs
INNER JOIN `sipp_db`.`perkara` p ON p.perkara_id = pjs.perkara_id
INNER JOIN `sipp_db`.`perkara_pihak1` pp1 ON pp1.perkara_id = pjs.perkara_id
LEFT JOIN `sipp_db`.`pihak` ph ON ph.id = pp1.pihak_id
WHERE pjs.ditunda <> 'Y'
  AND COALESCE(pjs.sidang_keliling, 'T') <> 'Y'

UNION ALL

SELECT
    pjs.id AS sipp_jadwal_id,
    pjs.perkara_id AS sipp_perkara_id,
    pjs.tanggal_sidang AS tanggal_sidang,
    pjs.jam_sidang AS jam_sidang,
    COALESCE(NULLIF(TRIM(pjs.agenda), ''), 'Persidangan') AS agenda,
    COALESCE(pjs.ruangan_id, 1) AS ruangan_id,
    COALESCE(NULLIF(TRIM(pjs.ruangan), ''), 'Ruang Sidang 1') AS ruangan_nama,
    p.nomor_perkara AS nomor_perkara,
    COALESCE(NULLIF(TRIM(p.jenis_perkara_nama), ''), 'Perkara') AS jenis_perkara,
    'pihak2' AS pihak_role,
    COALESCE(NULLIF(TRIM(ph.nama), ''), TRIM(pp2.nama)) AS pihak_nama,
    COALESCE(TRIM(ph.nomor_indentitas), '') AS pihak_nik
FROM `sipp_db`.`perkara_jadwal_sidang` pjs
INNER JOIN `sipp_db`.`perkara` p ON p.perkara_id = pjs.perkara_id
INNER JOIN `sipp_db`.`perkara_pihak2` pp2 ON pp2.perkara_id = pjs.perkara_id
LEFT JOIN `sipp_db`.`pihak` ph ON ph.id = pp2.pihak_id
WHERE pjs.ditunda <> 'Y'
  AND COALESCE(pjs.sidang_keliling, 'T') <> 'Y';
