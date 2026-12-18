<?php
/**
 * Pabrik layanan bersama (runtime wiring) untuk seluruh endpoint HTTP API v1.
 * Ditempatkan di luar folder public/ agar tidak dapat diakses langsung melalui HTTP.
 */
declare(strict_types=1);

require_once __DIR__ . '/app.php';
require_once dirname(__DIR__) . '/config/config.php';

use App\Core\Database;
use App\Core\Helpers;
use App\Core\SecurityGuard;
use App\Services\ConnectionHealthService;
use App\Services\DynamicQrService;
use App\Services\GeoFenceService;
use App\Services\GithubUpdaterService;
use App\Services\IdentityMatcher;
use App\Services\QueueEngineService;
use App\Services\SippScheduleRepository;
use App\Services\StaffAuthService;
use App\Services\TurnstileService;
use App\Services\ZiMetricsService;

/**
 * Menginisialisasi seluruh kontainer layanan berbasis konfigurasi & app_settings aktif.
 *
 * @return array<string, mixed>
 */
function antrian_runtime(): array
{
    $config = antrian_config();
    $db = new Database($config);
    $pdo = $db->appPdo();
    $defaults = is_array($config['defaults'] ?? null) ? $config['defaults'] : [];
    $settings = Helpers::loadSettings($pdo, $defaults);
    $config['defaults'] = $settings;

    $secCfg = is_array($config['security'] ?? null) ? $config['security'] : [];
    $trustedCidrs = is_array($secCfg['trusted_proxy_cidrs'] ?? null) ? $secCfg['trusted_proxy_cidrs'] : [];
    $appEnv = (string) ($config['app']['env'] ?? 'production');
    $guard = new SecurityGuard($pdo, (string) $config['app']['key'], $db->driver(), $trustedCidrs, $appEnv);
    $sippRepo = new SippScheduleRepository($db, $config);
    $matcher = new IdentityMatcher((float) $settings['identity_min_score']);
    $geo = new GeoFenceService(
        (float) $settings['court_lat'],
        (float) $settings['court_lng'],
        (int) $settings['court_radius_meters'],
        (int) $settings['gps_max_accuracy_meters']
    );
    $qr = new DynamicQrService(
        (string) $config['app']['qr_secret'],
        (int) $settings['qr_step_seconds']
    );
    $engine = new QueueEngineService($pdo, $guard, $sippRepo, $matcher, $geo, $qr, $config);
    $zi = new ZiMetricsService($pdo, $guard, $db->driver());
    $staffAuth = new StaffAuthService($pdo, $guard, $db->driver());
    $updaterCfg = is_array($config['updater'] ?? null) ? $config['updater'] : [];
    $updater = new GithubUpdaterService(
        APP_ROOT,
        (string) ($updaterCfg['repo'] ?? 'riskykasmaja/adilpasanggau'),
        (string) ($updaterCfg['branch'] ?? 'main'),
        (string) ($updaterCfg['token'] ?? ''),
        $guard
    );
    $health = new ConnectionHealthService(APP_ROOT, $db, $sippRepo, $guard, $config);
    $turnstileHosts = is_array($secCfg['turnstile_hostnames'] ?? null) ? $secCfg['turnstile_hostnames'] : [];
    $turnstile = new TurnstileService(
        (string) ($secCfg['turnstile_site_key'] ?? ''),
        (string) ($secCfg['turnstile_secret_key'] ?? ''),
        $turnstileHosts
    );

    return [
        'config' => $config,
        'settings' => $settings,
        'db' => $db,
        'pdo' => $pdo,
        'guard' => $guard,
        'qr' => $qr,
        'engine' => $engine,
        'zi' => $zi,
        'staffAuth' => $staffAuth,
        'updater' => $updater,
        'health' => $health,
        'turnstile' => $turnstile,
    ];
}
