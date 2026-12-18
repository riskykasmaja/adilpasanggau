<?php
/**
 * Endpoint terproteksi khusus Petugas Sidang & Admin Kepaniteraan:
 * login/logout, papan antrean & peta OTW, aksi verifikasi/panggil/sidang, pengaturan geofence,
 * serta laporan dan ekspor CSV Eviden Zona Integritas (WBK/WBBM).
 */
declare(strict_types=1);

require_once dirname(__DIR__, 3) . '/bootstrap/runtime.php';

use App\Core\Helpers;
use App\Core\HttpResponse;
use App\Core\SecurityGuard;
use App\Services\ConnectionHealthService;
use App\Services\DynamicQrService;
use App\Services\GithubUpdaterService;
use App\Services\QueueEngineService;
use App\Services\StaffAuthService;
use App\Services\TurnstileService;
use App\Services\ZiMetricsService;

try {
    $rt = antrian_runtime();
    /** @var array<string, mixed> $config */
    $config = $rt['config'];
    /** @var array<string, mixed> $settings */
    $settings = $rt['settings'];
    /** @var PDO $pdo */
    $pdo = $rt['pdo'];
    /** @var SecurityGuard $guard */
    $guard = $rt['guard'];
    /** @var DynamicQrService $qr */
    $qr = $rt['qr'];
    /** @var QueueEngineService $engine */
    $engine = $rt['engine'];
    /** @var ZiMetricsService $zi */
    $zi = $rt['zi'];
    /** @var StaffAuthService $staffAuth */
    $staffAuth = $rt['staffAuth'];
    /** @var GithubUpdaterService $updater */
    $updater = $rt['updater'];
    /** @var ConnectionHealthService $health */
    $health = $rt['health'];
    /** @var TurnstileService $turnstile */
    $turnstile = $rt['turnstile'];

    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $action = strtolower(trim((string) ($_GET['action'] ?? 'me')));
    $tz = (string) ($config['app']['timezone'] ?? 'Asia/Jakarta');
    $today = Helpers::today($tz);

    if ($method === 'GET' && $action === 'me') {
        $staffAuth->ensureBootstrapAdmin();
        $user = $staffAuth->currentStaff();
        HttpResponse::json([
            'ok' => true,
            'authenticated' => $user !== null,
            'user' => $user,
            'csrf_token' => $guard->csrfToken(),
            'satker' => (string) $config['app']['satker'],
            'turnstile_site_key' => $turnstile->siteKey(),
        ]);
    }

    if ($method === 'GET' && $action === 'captcha') {
        $guard->startStaffSession();
        $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $code = '';
        for ($i = 0; $i < 5; $i++) {
            $code .= $chars[random_int(0, strlen($chars) - 1)];
        }
        $_SESSION['staff_captcha_answer'] = strtolower($code);
        $_SESSION['staff_captcha_expires_at'] = time() + 600;

        $letters = '';
        for ($i = 0; $i < 5; $i++) {
            $x = 20 + $i * 32;
            $y = random_int(34, 40);
            $rot = random_int(-12, 12);
            $letters .= sprintf(
                '<text x="%d" y="%d" transform="rotate(%d %d %d)" font-family="monospace" font-size="30" font-weight="800" fill="#0b4f35">%s</text>',
                $x,
                $y,
                $rot,
                $x,
                $y,
                $code[$i]
            );
        }
        $lines = '';
        for ($i = 0; $i < 4; $i++) {
            $lines .= sprintf(
                '<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#9aa39e" stroke-width="1.2" opacity="0.5"/>',
                random_int(0, 35),
                random_int(6, 46),
                random_int(145, 180),
                random_int(6, 46)
            );
        }
        $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="52" viewBox="0 0 180 52"><rect width="180" height="52" fill="#f4f6f5"/>' . $lines . $letters . '</svg>';
        HttpResponse::json([
            'ok' => true,
            'question' => 'data:image/svg+xml;base64,' . base64_encode($svg),
        ]);
    }

    if ($method === 'POST' && !$guard->verifySameOrigin()) {
        HttpResponse::error('Permintaan lintas-origin tidak diizinkan.', 403, 'ORIGIN_FORBIDDEN');
    }

    if ($method === 'POST' && $action === 'login') {
        $body = HttpResponse::readJsonBody();
        if ($turnstile->siteKey() !== '') {
            $tv = $turnstile->verify((string) ($body['turnstile_token'] ?? ''), 'staff_login', $guard->clientIp());
            if (!$tv['ok']) {
                HttpResponse::error($tv['message'], 403, 'TURNSTILE_FAILED');
            }
        } else {
            $guard->startStaffSession();
            $expected = $_SESSION['staff_captcha_answer'] ?? null;
            $expiresAt = (int) ($_SESSION['staff_captcha_expires_at'] ?? 0);
            unset($_SESSION['staff_captcha_answer'], $_SESSION['staff_captcha_expires_at']);
            $given = strtolower(trim((string) ($body['captcha_answer'] ?? '')));
            if (!is_string($expected) || $expected === '' || $expiresAt < time() || !hash_equals($expected, $given)) {
                HttpResponse::error('Kode verifikasi keamanan (Captcha) tidak sesuai atau sudah kedaluwarsa.', 403, 'CAPTCHA_FAILED');
            }
        }
        $res = $staffAuth->login(
            (string) ($body['username'] ?? ''),
            (string) ($body['password'] ?? ''),
            (string) ($body['totp_code'] ?? '')
        );
        if (!$res['ok']) {
            $status = ($res['code'] ?? '') === 'RATE_LIMITED' ? 429 : 401;
            HttpResponse::error((string) $res['message'], $status, (string) ($res['code'] ?? 'AUTH_FAILED'));
        }
        HttpResponse::json($res);
    }

    // Seluruh endpoint di bawah ini wajib terotentikasi sebagai Petugas/Admin.
    $staff = $staffAuth->currentStaff();
    if ($staff === null) {
        HttpResponse::error('Sesi petugas belum aktif. Silakan masuk terlebih dahulu.', 401, 'UNAUTHORIZED');
    }

    if ($method === 'POST' && !$guard->verifyCsrf()) {
        HttpResponse::error('Token CSRF tidak valid. Muat ulang halaman lalu coba kembali.', 403, 'CSRF_INVALID');
    }

    if ($method === 'POST' && $action === 'logout') {
        $staffAuth->logout();
        HttpResponse::json(['ok' => true]);
    }

    if ($method === 'GET' && $action === 'board') {
        $board = $engine->getStaffBoard($today);
        $board['settings'] = $settings;
        $board['qr'] = $qr->generate();
        $board['server_time'] = Helpers::now($tz);
        HttpResponse::json($board);
    }

    if ($method === 'POST' && $action === 'transition') {
        $body = HttpResponse::readJsonBody();
        $entryId = (int) ($body['entry_id'] ?? 0);
        $transition = (string) ($body['transition'] ?? '');
        if ($entryId <= 0 || $transition === '') {
            HttpResponse::error('Parameter entry_id dan transition wajib diisi.', 400, 'INVALID_PARAMS');
        }
        $res = $engine->staffTransition($entryId, $transition, (string) $staff['username'], $today);
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'TRANSITION_FAILED'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'POST' && $action === 'settings') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya peran Admin yang dapat mengubah konfigurasi geofence dan jam operasional.', 403, 'FORBIDDEN');
        }
        $body = HttpResponse::readJsonBody();
        $baseDefaults = antrian_config()['defaults'];
        $updated = $staffAuth->updateSettings($body, is_array($baseDefaults) ? $baseDefaults : $settings, (string) $staff['username']);
        HttpResponse::json(['ok' => true, 'settings' => $updated]);
    }

    if ($method === 'GET' && ($action === 'zi_report' || $action === 'zi_export_csv')) {
        $start = trim((string) ($_GET['start'] ?? date('Y-m-01')));
        $end = trim((string) ($_GET['end'] ?? $today));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $end)) {
            HttpResponse::error('Format rentang tanggal wajib YYYY-MM-DD.', 400, 'INVALID_DATE');
        }
        if ($start > $end) {
            [$start, $end] = [$end, $start];
        }
        $daysSpan = (int) floor((strtotime($end) - strtotime($start)) / 86400);
        if ($daysSpan > 366) {
            HttpResponse::error('Rentang tanggal laporan maksimal 366 hari.', 400, 'DATE_RANGE_TOO_LARGE');
        }

        if ($action === 'zi_export_csv') {
            $guard->audit('staff', (string) $staff['username'], 'ZI_CSV_EXPORTED', 'zi_report', $start . '_' . $end);
            $csv = $zi->exportCsv($start, $end);
            HttpResponse::csv("eviden_zi_antrian_{$start}_{$end}.csv", $csv);
        }

        $report = $zi->getReport($start, $end);
        $report['satker'] = (string) $config['app']['satker'];
        HttpResponse::json($report);
    }

    if ($method === 'GET' && $action === 'update_status') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya akun Admin yang berhak mengakses pembaruan sistem.', 403, 'FORBIDDEN');
        }
        HttpResponse::json(['ok' => true, 'diagnostics' => $updater->getDiagnostics()]);
    }

    if ($method === 'GET' && $action === 'update_check') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya akun Admin yang berhak memeriksa pembaruan GitHub.', 403, 'FORBIDDEN');
        }
        // Lepas kunci sesi PHP sebelum permintaan HTTP ke GitHub agar tab admin lain tidak tertahan.
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        $res = $updater->checkForUpdate((string) $staff['username']);
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 502, (string) ($res['code'] ?? 'UPDATE_CHECK_FAILED'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'POST' && $action === 'update_apply') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya akun Admin yang berhak memasang pembaruan dari GitHub.', 403, 'FORBIDDEN');
        }
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        $res = $updater->applyUpdate((string) $staff['username']);
        if (!$res['ok']) {
            HttpResponse::error((string) $res['message'], 422, (string) ($res['code'] ?? 'UPDATE_APPLY_FAILED'));
        }
        HttpResponse::json($res);
    }

    if ($method === 'GET' && $action === 'check_connections') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya akun Admin yang berhak menguji koneksi infrastruktur.', 403, 'FORBIDDEN');
        }
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        HttpResponse::json($health->runAll((string) $staff['username']));
    }

    if ($method === 'GET' && $action === 'audit_logs') {
        if ((string) ($staff['role'] ?? '') !== 'admin') {
            HttpResponse::error('Hanya akun Admin yang berhak melihat log audit sistem.', 403, 'FORBIDDEN');
        }
        $stmt = $pdo->query(
            'SELECT id, actor_type, actor_id, action, target_type, target_id, detail_json, created_at
             FROM audit_logs
             ORDER BY id DESC
             LIMIT 50'
        );
        $logs = $stmt !== false ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
        HttpResponse::json(['ok' => true, 'logs' => $logs]);
    }

    HttpResponse::error('Aksi petugas tidak dikenal.', 404, 'NOT_FOUND');
} catch (Throwable $e) {
    error_log('[antrian:staff.php] ' . $e->getMessage());
    HttpResponse::error('Terjadi kesalahan pada panel petugas.', 500, 'SERVER_ERROR');
}
