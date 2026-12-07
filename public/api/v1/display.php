<?php
/**
 * Endpoint papan layar TV ruang tunggu (`/display`): antrean dinamis per ruang + QR TOTP 45 detik.
 * Seluruh data publik mematuhi masking UU PDP dan tidak pernah memuat koordinat GPS atau NIK.
 */
declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/bootstrap/runtime.php';

use App\Core\Helpers;
use App\Core\HttpResponse;
use App\Services\QueueEngineService;
use App\Services\ZiMetricsService;

try {
    $rt = antrian_runtime();
    /** @var array<string, mixed> $config */
    $config = $rt['config'];
    /** @var QueueEngineService $engine */
    $engine = $rt['engine'];
    /** @var ZiMetricsService $zi */
    $zi = $rt['zi'];

    $tz = (string) ($config['app']['timezone'] ?? 'Asia/Jakarta');
    $today = Helpers::today($tz);

    $zi->recordVisit($today, 'display', false);
    $board = $engine->getDisplayBoard($today);
    $board['server_time'] = Helpers::now($tz);

    $etagSeed = json_encode([
        'qr_bucket' => $board['qr']['bucket'] ?? 0,
        'rooms' => $board['rooms'] ?? [],
        'active_call' => $board['active_call'] ?? null,
    ]);
    HttpResponse::json($board, 200, is_string($etagSeed) ? $etagSeed : null);
} catch (Throwable $e) {
    error_log('[antrian:display.php] ' . $e->getMessage());
    HttpResponse::error('Gagal memuat data papan ruang tunggu.', 500, 'SERVER_ERROR');
}
