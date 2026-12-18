<?php
/**
 * Endpoint HTTP publik khusus pihak pencari keadilan (tanpa akun/login):
 * meta operasional, pendaftaran pra-antrean Nama+NIK+GPS, status live, update lokasi, & check-in QR.
 */
declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/bootstrap/runtime.php';

use App\Core\Helpers;
use App\Core\HttpResponse;
use App\Core\SecurityGuard;
use App\Services\QueueEngineService;
use App\Services\TurnstileService;
use App\Services\ZiMetricsService;

try {
    $rt = antrian_runtime();
    /** @var array<string, mixed> $config */
    $config = $rt['config'];
    /** @var array<string, mixed> $settings */
    $settings = $rt['settings'];
    /** @var SecurityGuard $guard */
    $guard = $rt['guard'];
    /** @var QueueEngineService $engine */
    $engine = $rt['engine'];
    /** @var ZiMetricsService $zi */
    $zi = $rt['zi'];
    /** @var TurnstileService $turnstile */
    $turnstile = $rt['turnstile'];

    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $action = strtolower(trim((string) ($_GET['action'] ?? 'status')));
    $tz = (string) ($config['app']['timezone'] ?? 'Asia/Jakarta');
    $today = Helpers::today($tz);

    if ($method === 'POST' && !$guard->verifySameOrigin()) {
        HttpResponse::error('Permintaan lintas-origin tidak diizinkan.', 403, 'ORIGIN_FORBIDDEN');
    }

    if ($method === 'GET' && $action === 'meta') {
        $isPwa = ((string) ($_GET['pwa'] ?? '0')) === '1';
        if ($guard->consumeRateLimit('litigant_visit|' . $guard->ipHash(), 60, 60)) {
            $zi->recordVisit($today, 'litigant', $isPwa);
        }

        $openTime = (string) $settings['queue_open_time'];
        $closeTime = (string) $settings['queue_close_time'];
        $isOpen = Helpers::isWithinOperatingHours($openTime, $closeTime);

        HttpResponse::json([
            'ok' => true,
            'app' => [
                'name' => (string) $config['app']['name'],
                'satker' => (string) $config['app']['satker'],
                'satker_code' => (string) $config['app']['satker_code'],
                'sidang_date' => $today,
                'server_time' => Helpers::now($tz),
                'sipp_mode' => (string) $config['sipp']['mode'],
            ],
            'operating' => [
                'open_time' => $openTime,
                'close_time' => $closeTime,
                'is_open' => $isOpen,
                'court_radius_meters' => (int) $settings['court_radius_meters'],
                'gps_max_accuracy_meters' => (int) $settings['gps_max_accuracy_meters'],
                'identity_min_score' => (float) $settings['identity_min_score'],
            ],
            'security' => [
                'turnstile_site_key' => $turnstile->siteKey(),
            ],
        ]);
    }

    if ($method === 'GET' && $action === 'status') {
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash === null) {
            HttpResponse::json(['ok' => true, 'has_session' => false, 'entry' => null]);
        }
        $res = $engine->getLitigantStatus($tokenHash, $today);
        if (!$res['ok']) {
            HttpResponse::json(['ok' => true, 'has_session' => false, 'entry' => null]);
        }
        $payload = ['ok' => true, 'has_session' => true, 'entry' => $res['entry']];
        $etagSeed = json_encode($payload);
        HttpResponse::json($payload, 200, is_string($etagSeed) ? $etagSeed : null);
    }

    if ($method === 'POST' && $action === 'register') {
        if (!$guard->consumeRateLimit('litigant_register|' . $guard->ipHash(), 15, 600)) {
            HttpResponse::error('Terlalu banyak percobaan pendaftaran. Mohon tunggu beberapa menit.', 429, 'RATE_LIMITED');
        }

        $openTime = (string) $settings['queue_open_time'];
        $closeTime = (string) $settings['queue_close_time'];
        if (!Helpers::isWithinOperatingHours($openTime, $closeTime)) {
            HttpResponse::error(
                sprintf('Pendaftaran antrean online dibuka pukul %s – %s WIB.', $openTime, $closeTime),
                403,
                'OUTSIDE_OPERATING_HOURS'
            );
        }

        $body = HttpResponse::readJsonBody();
        $tv = $turnstile->verify((string) ($body['turnstile_token'] ?? ''), 'litigant_register', $guard->clientIp());
        if (!$tv['ok']) {
            HttpResponse::error($tv['message'], 403, 'TURNSTILE_FAILED');
        }
        $res = $engine->registerPreQueue($body, $today);
        if (!$res['ok']) {
            HttpResponse::error((string) ($res['message'] ?? 'Pendaftaran ditolak.'), 422, (string) ($res['code'] ?? 'REJECTED'));
        }

        $rawToken = (string) ($res['session_token'] ?? '');
        if ($rawToken !== '') {
            $guard->setLitigantCookie($rawToken);
        }

        HttpResponse::json([
            'ok' => true,
            'has_session' => true,
            'session_token' => $rawToken,
            'auto_checked_in' => !empty($res['auto_checked_in']),
            'entry' => $res['entry'],
        ], 201);
    }

    if ($method === 'POST' && $action === 'update_location') {
        if (!$guard->consumeRateLimit('litigant_gps|' . $guard->ipHash(), 60, 600)) {
            HttpResponse::error('Pembaruan lokasi terlalu sering. Tunggu beberapa detik.', 429, 'RATE_LIMITED');
        }
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash === null) {
            HttpResponse::error('Sesi antrean aktif tidak ditemukan.', 401, 'UNAUTHORIZED');
        }
        $body = HttpResponse::readJsonBody();
        if (!isset($body['lat'], $body['lng'], $body['accuracy_m']) || (float) $body['accuracy_m'] <= 0.0) {
            HttpResponse::error('Koordinat GPS (lat, lng, dan akurasi > 0 m) wajib dikirim.', 400, 'GPS_REQUIRED');
        }
        $res = $engine->updateLocation(
            $tokenHash,
            (float) $body['lat'],
            (float) $body['lng'],
            (float) $body['accuracy_m'],
            $today
        );
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'GPS_ERROR'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'POST' && $action === 'checkin_qr') {
        if (!$guard->consumeRateLimit('litigant_qr|' . $guard->ipHash(), 20, 600)) {
            HttpResponse::error('Percobaan check-in terlalu sering. Tunggu sebentar.', 429, 'RATE_LIMITED');
        }
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash === null) {
            HttpResponse::error('Sesi antrean aktif tidak ditemukan.', 401, 'UNAUTHORIZED');
        }
        $body = HttpResponse::readJsonBody();
        if (!isset($body['lat'], $body['lng'], $body['accuracy_m'], $body['qr_code']) || (float) $body['accuracy_m'] <= 0.0) {
            HttpResponse::error('Koordinat GPS, akurasi lokasi, dan kode QR ruang tunggu wajib disertakan.', 400, 'MISSING_FIELDS');
        }
        $res = $engine->verifyArrivalByQr(
            $tokenHash,
            (float) $body['lat'],
            (float) $body['lng'],
            (float) $body['accuracy_m'],
            (string) $body['qr_code'],
            $today
        );
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'CHECKIN_FAILED'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'POST' && $action === 'request_acc') {
        if (!$guard->consumeRateLimit('litigant_req_acc|' . $guard->ipHash(), 10, 600)) {
            HttpResponse::error('Permintaan konfirmasi terlalu sering. Mohon tunggu sebentar.', 429, 'RATE_LIMITED');
        }
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash === null) {
            HttpResponse::error('Sesi antrean aktif tidak ditemukan.', 401, 'UNAUTHORIZED');
        }
        $res = $engine->requestStaffAcc($tokenHash, $today);
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'ACC_ERROR'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'POST' && $action === 'survey') {
        if (!$guard->consumeRateLimit('litigant_survey|' . $guard->ipHash(), 10, 600)) {
            HttpResponse::error('Terlalu banyak pengiriman survei. Mohon tunggu sebentar.', 429, 'RATE_LIMITED');
        }
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash === null) {
            HttpResponse::error('Sesi antrean aktif diperlukan untuk mengisi survei kepuasan.', 401, 'UNAUTHORIZED');
        }
        $status = $engine->getLitigantStatus($tokenHash, $today);
        if (!$status['ok'] || !is_array($status['entry'])) {
            HttpResponse::error('Sesi antrean hari ini tidak ditemukan.', 404, 'SESSION_NOT_FOUND');
        }
        $body = HttpResponse::readJsonBody();
        $rating = (int) ($body['rating'] ?? 0);
        $comment = (string) ($body['comment'] ?? '');
        $res = $zi->submitSurvey(
            (int) $status['entry']['id'],
            (string) $status['entry']['sidang_date'],
            (string) $status['entry']['ruangan_nama'],
            $rating,
            $comment
        );
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'SURVEY_ERROR'));
        }
        HttpResponse::json($res, 201);
    }

    if ($method === 'POST' && $action === 'logout_session') {
        $tokenHash = $guard->resolveLitigantTokenHash();
        if ($tokenHash !== null) {
            $engine->revokeLitigantSession($tokenHash, $today);
        }
        $guard->clearLitigantCookie();
        HttpResponse::json(['ok' => true]);
    }

    HttpResponse::error('Endpoint atau metode HTTP tidak didukung.', 405, 'METHOD_NOT_ALLOWED');
} catch (Throwable $e) {
    error_log('[antrian:queue.php] ' . $e->getMessage());
    HttpResponse::error('Terjadi kendala pada layanan antrean. Silakan coba kembali atau gunakan antrean manual.', 500, 'SERVER_ERROR');
}
