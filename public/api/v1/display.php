<?php
/**
 * Endpoint papan layar TV ruang tunggu (`/display`): antrean dinamis per ruang + QR TOTP 45 detik.
 * Seluruh data publik mematuhi masking UU PDP dan tidak pernah memuat koordinat GPS atau NIK.
 */
declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/bootstrap/runtime.php';

use App\Core\Helpers;
use App\Core\HttpResponse;
use App\Core\SecurityGuard;
use App\Services\QueueEngineService;
use App\Services\StaffAuthService;
use App\Services\ZiMetricsService;

try {
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if ($method !== 'GET') {
        HttpResponse::error('Metode HTTP tidak didukung.', 405, 'METHOD_NOT_ALLOWED');
    }

    $rt = antrian_runtime();
    /** @var array<string, mixed> $config */
    $config = $rt['config'];
    /** @var SecurityGuard $guard */
    $guard = $rt['guard'];
    /** @var QueueEngineService $engine */
    $engine = $rt['engine'];
    /** @var ZiMetricsService $zi */
    $zi = $rt['zi'];
    /** @var StaffAuthService $staffAuth */
    $staffAuth = $rt['staffAuth'];

    $tz = (string) ($config['app']['timezone'] ?? 'Asia/Jakarta');
    $today = Helpers::today($tz);

    if ($guard->consumeRateLimit('display_visit|' . $guard->ipHash(), 60, 60)) {
        $zi->recordVisit($today, 'display', false);
    }

    $board = $engine->getDisplayBoard($today);
    $board['server_time'] = Helpers::now($tz);

    // Otorisasi kode QR Dinamis: hanya TV Kiosk (DISPLAY_KIOSK_TOKEN), IP kantor, atau sesi petugas aktif.
    $kioskTokenConfigured = trim(antrian_env('DISPLAY_KIOSK_TOKEN', ''));
    $appEnv = strtolower((string) ($config['app']['env'] ?? 'production'));
    $canViewQr = false;

    $providedKiosk = trim((string) ($_GET['kiosk'] ?? ($_SERVER['HTTP_X_DISPLAY_TOKEN'] ?? ($_COOKIE['adil_display_kiosk'] ?? ''))));
    if ($kioskTokenConfigured !== '' && $providedKiosk !== '' && hash_equals($kioskTokenConfigured, $providedKiosk)) {
        $canViewQr = true;
        if (isset($_GET['kiosk']) && !headers_sent()) {
            setcookie('adil_display_kiosk', $kioskTokenConfigured, [
                'expires' => time() + (86400 * 30),
                'path' => '/',
                'secure' => $guard->isSecureRequest(),
                'httponly' => true,
                'samesite' => 'Strict',
            ]);
        }
    }

    if (!$canViewQr) {
        $allowedCidrsRaw = trim(antrian_env('DISPLAY_ALLOWED_CIDRS', ''));
        if ($allowedCidrsRaw !== '') {
            $clientIp = $guard->clientIp();
            foreach (explode(',', $allowedCidrsRaw) as $cidr) {
                $cidr = trim($cidr);
                if ($cidr !== '' && SecurityGuard::ipInCidr($clientIp, $cidr)) {
                    $canViewQr = true;
                    break;
                }
            }
        }
    }

    if (!$canViewQr && isset($_COOKIE[SecurityGuard::STAFF_SESSION_NAME]) && $staffAuth->currentStaff() !== null) {
        $canViewQr = true;
    }

    if (!$canViewQr && $kioskTokenConfigured === '' && $appEnv !== 'production') {
        $canViewQr = true;
    }

    if (!$canViewQr) {
        $board['qr'] = [
            'code' => '',
            'bucket' => 0,
            'expires_in' => 0,
            'step_seconds' => (int) ($board['qr']['step_seconds'] ?? 45),
            'restricted' => true,
        ];
    }

    $etagSeed = json_encode([
        'qr_bucket' => $board['qr']['bucket'] ?? 0,
        'qr_restricted' => $board['qr']['restricted'] ?? false,
        'rooms' => $board['rooms'] ?? [],
        'active_call' => $board['active_call'] ?? null,
    ]);
    HttpResponse::json($board, 200, is_string($etagSeed) ? $etagSeed : null);
} catch (Throwable $e) {
    error_log('[antrian:display.php] ' . $e->getMessage());
    HttpResponse::error('Gagal memuat data papan ruang tunggu.', 500, 'SERVER_ERROR');
}
