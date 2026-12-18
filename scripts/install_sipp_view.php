<?php
/**
 * Pemasang skema MySQL dan SQL VIEW Read-Only SIPP (`v_sipp_jadwal_pihak_hari_ini`)
 * di database aplikasi (pola astipa-clean — nol DDL ke database SIPP).
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden\n");
}

require_once dirname(__DIR__) . '/bootstrap/app.php';
require_once dirname(__DIR__) . '/config/config.php';

use App\Core\Database;
use App\Services\SippScheduleRepository;

$config = antrian_config();
if (($config['db']['driver'] ?? 'sqlite') !== 'mysql') {
    fwrite(STDERR, "Skrip ini membutuhkan DB_DRIVER=mysql di .env.\n");
    exit(1);
}

$db = new Database($config);
$pdo = $db->appPdo();

$schemaSql = file_get_contents(APP_ROOT . '/database/schema_mysql.sql');
if ($schemaSql === false) {
    fwrite(STDERR, "Gagal membaca database/schema_mysql.sql.\n");
    exit(1);
}
$pdo->exec($schemaSql);

$repo = new SippScheduleRepository($db, $config);
$repo->installView();

$viewPdo = $db->sippViewReadOnlyPdo();
$count = (int) $viewPdo->query('SELECT COUNT(*) FROM v_sipp_jadwal_pihak_hari_ini')->fetchColumn();
$latestDate = (string) ($viewPdo->query('SELECT MAX(tanggal_sidang) FROM v_sipp_jadwal_pihak_hari_ini')->fetchColumn() ?: '-');

echo sprintf(
    "Skema & VIEW v_sipp_jadwal_pihak_hari_ini berhasil dipasang pada '%s' (sumber SIPP: '%s'). Total baris view: %d, tanggal sidang terbaru: %s.\n",
    (string) $config['db']['name'],
    (string) $config['sipp']['name'],
    $count,
    $latestDate
);
