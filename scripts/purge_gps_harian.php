<?php
/**
 * Skrip cron pembersihan otomatis koordinat GPS harian sesuai kepatuhan UU PDP No. 27/2022.
 * Menjalankan purge koordinat mentah sebelum tanggal hari ini tanpa menghapus statistik eviden ZI.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden\n");
}

require_once dirname(__DIR__) . '/bootstrap/app.php';
require_once dirname(__DIR__) . '/config/config.php';

use App\Core\Database;
use App\Core\Helpers;
use App\Core\SecurityGuard;

$config = antrian_config();
$db = new Database($config);
$pdo = $db->appPdo();
$guard = new SecurityGuard($pdo, (string) $config['app']['key'], $db->driver());

$today = Helpers::today((string) $config['app']['timezone']);
$now = Helpers::now((string) $config['app']['timezone']);

$pdo->beginTransaction();
try {
    $delPings = $pdo->prepare('DELETE FROM location_pings WHERE sidang_date < :today');
    $delPings->execute([':today' => $today]);
    $deletedPings = $delPings->rowCount();

    $clearCoords = $pdo->prepare(
        'UPDATE queue_entries
         SET last_lat = NULL,
             last_lng = NULL,
             last_accuracy_m = NULL,
             pihak_nama_label = pihak_nama_masked,
             gps_purged_at = :now
         WHERE sidang_date < :today AND (last_lat IS NOT NULL OR last_lng IS NOT NULL OR pihak_nama_label <> pihak_nama_masked)'
    );
    $clearCoords->execute([':now' => $now, ':today' => $today]);
    $purgedEntries = $clearCoords->rowCount();

    $guard->audit('system', 'cron_purge_gps', 'PURGE_GPS_DAILY', 'location_pings', $today, [
        'deleted_pings' => $deletedPings,
        'purged_entries' => $purgedEntries,
    ]);
    $pdo->commit();
    echo sprintf("Auto-purge GPS selesai: %d ping dihapus, %d entri dibersihkan.\n", $deletedPings, $purgedEntries);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Gagal menjalankan auto-purge GPS: ' . $e->getMessage() . "\n");
    exit(1);
}
