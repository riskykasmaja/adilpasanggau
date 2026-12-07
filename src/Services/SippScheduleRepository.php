<?php
/**
 * Repositori khusus baca-saja (100% Read-Only) jadwal sidang SIPP hari ini.
 * Mendukung mode produksi SQL View (`view`), kueri langsung read-only (`direct`), dan simulasi (`mock`).
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\Helpers;
use PDO;

final class SippScheduleRepository
{
    /**
     * @param array<string, mixed> $config
     */
    public function __construct(
        private readonly Database $database,
        private readonly array $config
    ) {
    }

    /**
     * Mengambil daftar kandidat pihak yang bersidang pada tanggal tertentu (hanya untuk konsumsi backend).
     *
     * @return array<int, array<string, mixed>>
     */
    public function getTodayLitigantSchedules(string $sidangDate): array
    {
        $sippCfg = is_array($this->config['sipp'] ?? null) ? $this->config['sipp'] : [];
        $mode = strtolower((string) ($sippCfg['mode'] ?? 'mock'));

        if ($mode === 'mock') {
            return $this->mockSchedules($sidangDate);
        }

        if ($mode === 'view') {
            $pdo = $this->database->sippViewReadOnlyPdo();
            $sql = 'SELECT
                        sipp_jadwal_id,
                        sipp_perkara_id,
                        tanggal_sidang,
                        jam_sidang,
                        agenda,
                        ruangan_id,
                        ruangan_nama,
                        nomor_perkara,
                        jenis_perkara,
                        pihak_role,
                        pihak_nama,
                        pihak_nik
                    FROM v_sipp_jadwal_pihak_hari_ini
                    WHERE tanggal_sidang = :today';
            $stmt = $pdo->prepare($sql);
            $stmt->execute([':today' => $sidangDate]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        }

        $pdo = $this->database->sippReadOnlyPdo();

        $dbName = Helpers::sanitizeSqlIdentifier((string) ($sippCfg['name'] ?? 'sipp_db'));
        $prefix = $dbName !== '' ? '`' . $dbName . '`.' : '';

        $sql = "SELECT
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
                FROM {$prefix}`perkara_jadwal_sidang` pjs
                INNER JOIN {$prefix}`perkara` p ON p.perkara_id = pjs.perkara_id
                INNER JOIN {$prefix}`perkara_pihak1` pp1 ON pp1.perkara_id = pjs.perkara_id
                LEFT JOIN {$prefix}`pihak` ph ON ph.id = pp1.pihak_id
                WHERE pjs.tanggal_sidang = :today1
                  AND pjs.ditunda <> 'Y'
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
                FROM {$prefix}`perkara_jadwal_sidang` pjs
                INNER JOIN {$prefix}`perkara` p ON p.perkara_id = pjs.perkara_id
                INNER JOIN {$prefix}`perkara_pihak2` pp2 ON pp2.perkara_id = pjs.perkara_id
                LEFT JOIN {$prefix}`pihak` ph ON ph.id = pp2.pihak_id
                WHERE pjs.tanggal_sidang = :today2
                  AND pjs.ditunda <> 'Y'
                  AND COALESCE(pjs.sidang_keliling, 'T') <> 'Y'";

        $stmt = $pdo->prepare($sql);
        $stmt->execute([':today1' => $sidangDate, ':today2' => $sidangDate]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Menghasilkan DDL CREATE OR REPLACE SQL SECURITY INVOKER VIEW tanpa DEFINER (pola astipa-clean).
     * View dipasang di database aplikasi antrean dan hanya membaca lintas-skema dari database SIPP.
     */
    public static function buildViewDdl(string $sippDbName): string
    {
        $cleanDb = Helpers::sanitizeSqlIdentifier($sippDbName);
        if ($cleanDb === '') {
            $cleanDb = 'sipp_db';
        }
        $s = '`' . $cleanDb . '`';

        return "CREATE OR REPLACE SQL SECURITY INVOKER VIEW `v_sipp_jadwal_pihak_hari_ini` AS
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
FROM {$s}.`perkara_jadwal_sidang` pjs
INNER JOIN {$s}.`perkara` p ON p.perkara_id = pjs.perkara_id
INNER JOIN {$s}.`perkara_pihak1` pp1 ON pp1.perkara_id = pjs.perkara_id
LEFT JOIN {$s}.`pihak` ph ON ph.id = pp1.pihak_id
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
FROM {$s}.`perkara_jadwal_sidang` pjs
INNER JOIN {$s}.`perkara` p ON p.perkara_id = pjs.perkara_id
INNER JOIN {$s}.`perkara_pihak2` pp2 ON pp2.perkara_id = pjs.perkara_id
LEFT JOIN {$s}.`pihak` ph ON ph.id = pp2.pihak_id
WHERE pjs.ditunda <> 'Y'
  AND COALESCE(pjs.sidang_keliling, 'T') <> 'Y'";
    }

    /**
     * Memasang atau memperbarui SQL VIEW baca-saja di database aplikasi MySQL/MariaDB.
     */
    public function installView(): void
    {
        $sippCfg = is_array($this->config['sipp'] ?? null) ? $this->config['sipp'] : [];
        $sippDbName = (string) ($sippCfg['name'] ?? 'sipp_db');
        $ddl = self::buildViewDdl($sippDbName);
        $this->database->appPdo()->exec($ddl);
    }

    /**
     * Dataset simulasi jadwal sidang realistis PA Sanggau khusus lingkungan pengembangan/pengujian.
     *
     * @return array<int, array<string, mixed>>
     */
    private function mockSchedules(string $sidangDate): array
    {
        return [
            [
                'sipp_jadwal_id' => 101,
                'sipp_perkara_id' => 5001,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:00:00',
                'agenda' => 'Sidang Pertama & Mediasi',
                'ruangan_id' => 1,
                'ruangan_nama' => 'Ruang Sidang 1',
                'nomor_perkara' => '123/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Gugat',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Siti Aminah binti H. Abdullah',
                'pihak_nik' => '6103014502910001',
            ],
            [
                'sipp_jadwal_id' => 101,
                'sipp_perkara_id' => 5001,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:00:00',
                'agenda' => 'Sidang Pertama & Mediasi',
                'ruangan_id' => 1,
                'ruangan_nama' => 'Ruang Sidang 1',
                'nomor_perkara' => '123/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Gugat',
                'pihak_role' => 'pihak2',
                'pihak_nama' => 'Dedi Kurniawan bin Mansur',
                'pihak_nik' => '6103011203880009',
            ],
            [
                'sipp_jadwal_id' => 102,
                'sipp_perkara_id' => 5002,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:00:00',
                'agenda' => 'Pembuktian Surat & Saksi',
                'ruangan_id' => 1,
                'ruangan_nama' => 'Ruang Sidang 1',
                'nomor_perkara' => '124/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Talak',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Rahmat Hidayat bin Usman',
                'pihak_nik' => '6103011808890002',
            ],
            [
                'sipp_jadwal_id' => 103,
                'sipp_perkara_id' => 5003,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:30:00',
                'agenda' => 'Pembacaan Putusan',
                'ruangan_id' => 1,
                'ruangan_nama' => 'Ruang Sidang 1',
                'nomor_perkara' => '125/Pdt.P/2026/PA.Sgu',
                'jenis_perkara' => 'Isbat Nikah',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Hendra Wijaya bin Sulaiman',
                'pihak_nik' => '6103012104850003',
            ],
            [
                'sipp_jadwal_id' => 104,
                'sipp_perkara_id' => 5004,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:00:00',
                'agenda' => 'Pemeriksaan Permohonan',
                'ruangan_id' => 2,
                'ruangan_nama' => 'Ruang Sidang 2',
                'nomor_perkara' => '88/Pdt.P/2026/PA.Sgu',
                'jenis_perkara' => 'Dispensasi Kawin',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Nurul Hidayah binti Syahril',
                'pihak_nik' => '6103015509920004',
            ],
            [
                'sipp_jadwal_id' => 105,
                'sipp_perkara_id' => 5005,
                'tanggal_sidang' => $sidangDate,
                'jam_sidang' => '09:30:00',
                'agenda' => 'Sidang Pertama',
                'ruangan_id' => 2,
                'ruangan_nama' => 'Ruang Sidang 2',
                'nomor_perkara' => '126/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Gugat',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Ahmad Fauzi bin Rahman',
                'pihak_nik' => '',
            ],
        ];
    }
}
