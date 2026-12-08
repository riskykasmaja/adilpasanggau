<?php
/**
 * Layanan diagnostik koneksi terpusat (khusus Admin) untuk memverifikasi
 * kesehatan basis data aplikasi, SIPP Read-Only, GitHub Updater, serta izin berkas server.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Database;
use App\Core\Helpers;
use App\Core\SecurityGuard;
use PDO;
use Throwable;
use ZipArchive;

final class ConnectionHealthService
{
    /**
     * @param array<string, mixed> $config
     */
    public function __construct(
        private readonly string $appRoot,
        private readonly Database $db,
        private readonly SippScheduleRepository $sippRepo,
        private readonly SecurityGuard $guard,
        private readonly array $config
    ) {
    }

    /**
     * Menjalankan seluruh pemeriksaan koneksi secara langsung dan mencatat jejak audit Admin.
     *
     * @return array<string, mixed>
     */
    public function runAll(string $actorUsername): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = Helpers::today($tz);

        $appDb = $this->checkAppDatabase();
        $sipp = $this->checkSippConnection($today);
        $github = $this->checkGithubApi();
        $server = $this->checkServerSecurity();

        $this->guard->audit('staff', $actorUsername, 'ADMIN_CONNECTION_CHECK', 'system', 'diagnostics', [
            'app_db_ok' => $appDb['ok'],
            'sipp_ok' => $sipp['ok'],
            'github_ok' => $github['ok'],
        ]);

        return [
            'ok' => true,
            'checked_at' => Helpers::now($tz),
            'checks' => [
                'app_db' => $appDb,
                'sipp' => $sipp,
                'github' => $github,
                'server' => $server,
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function checkAppDatabase(): array
    {
        $start = microtime(true);
        try {
            $pdo = $this->db->appPdo();
            $pdo->query('SELECT 1')->fetchColumn();
            $version = (string) $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
            $latencyMs = (int) round((microtime(true) - $start) * 1000);

            return [
                'ok' => true,
                'driver' => $this->db->driver(),
                'version' => $version,
                'latency_ms' => $latencyMs,
                'detail' => sprintf('Terhubung (%s %s · %d ms)', strtoupper($this->db->driver()), $version, $latencyMs),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'driver' => $this->db->driver(),
                'version' => '',
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'detail' => 'Koneksi basis data aplikasi gagal: ' . $e->getMessage(),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function checkSippConnection(string $today): array
    {
        $sippCfg = is_array($this->config['sipp'] ?? null) ? $this->config['sipp'] : [];
        $mode = (string) ($sippCfg['mode'] ?? 'mock');
        $start = microtime(true);

        if ($mode === 'mock') {
            return [
                'ok' => true,
                'mode' => 'mock',
                'version' => 'Simulasi',
                'rows_today' => count($this->sippRepo->getTodayLitigantSchedules($today)),
                'latency_ms' => 0,
                'detail' => 'Mode simulasi aktif (mock). Siap dialihkan ke mode view/direct saat produksi.',
            ];
        }

        try {
            if ($mode === 'view') {
                $pdo = $this->db->sippViewReadOnlyPdo();
                $version = (string) $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
                $stmt = $pdo->prepare('SELECT COUNT(*) FROM v_sipp_jadwal_pihak_hari_ini WHERE tanggal_sidang = :d');
                $stmt->execute([':d' => $today]);
                $count = (int) $stmt->fetchColumn();
            } else {
                $pdo = $this->db->sippReadOnlyPdo();
                $version = (string) $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
                $rows = $this->sippRepo->getTodayLitigantSchedules($today);
                $count = count($rows);
            }
            $latencyMs = (int) round((microtime(true) - $start) * 1000);

            return [
                'ok' => true,
                'mode' => $mode,
                'version' => $version,
                'rows_today' => $count,
                'latency_ms' => $latencyMs,
                'detail' => sprintf(
                    'SIPP Read-Only terhubung (mode %s, %s · %d jadwal hari ini · %d ms)',
                    $mode,
                    $version,
                    $count,
                    $latencyMs
                ),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'mode' => $mode,
                'version' => '',
                'rows_today' => 0,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'detail' => 'Koneksi SIPP Read-Only gagal: ' . $e->getMessage(),
            ];
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function checkGithubApi(): array
    {
        $upd = is_array($this->config['updater'] ?? null) ? $this->config['updater'] : [];
        $repo = (string) ($upd['repo'] ?? 'riskykasmaja/adilpasanggau');
        $branch = (string) ($upd['branch'] ?? 'main');
        $token = (string) ($upd['token'] ?? '');
        $start = microtime(true);

        if (!GithubUpdaterService::isValidRepo($repo) || !GithubUpdaterService::isValidBranch($branch)) {
            return [
                'ok' => false,
                'repo' => $repo,
                'branch' => $branch,
                'latency_ms' => 0,
                'detail' => 'Format GITHUB_UPDATE_REPO atau GITHUB_UPDATE_BRANCH tidak valid.',
            ];
        }

        $url = sprintf('https://api.github.com/repos/%s/commits/%s', $repo, rawurlencode($branch));
        $headers = [
            'User-Agent: ADIL-PA-Sanggau-Diag/1.0',
            'Accept: application/vnd.github+json',
        ];
        if ($token !== '') {
            $headers[] = 'Authorization: Bearer ' . $token;
        }

        if (!function_exists('curl_init')) {
            return [
                'ok' => false,
                'repo' => $repo,
                'branch' => $branch,
                'latency_ms' => 0,
                'detail' => 'Ekstensi PHP cURL belum aktif di server.',
            ];
        }

        $ch = curl_init($url);
        if ($ch === false) {
            return [
                'ok' => false,
                'repo' => $repo,
                'branch' => $branch,
                'latency_ms' => 0,
                'detail' => 'Gagal membuka sesi cURL ke GitHub.',
            ];
        }

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => $headers,
        ]);
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        $latencyMs = (int) round((microtime(true) - $start) * 1000);

        if (!is_string($raw) || $err !== '' || $status < 200 || $status >= 300) {
            return [
                'ok' => false,
                'repo' => $repo,
                'branch' => $branch,
                'latency_ms' => $latencyMs,
                'detail' => sprintf(
                    'Gagal terhubung ke GitHub (%s · HTTP %d)',
                    $err !== '' ? $err : 'cek nama repo/token',
                    $status
                ),
            ];
        }

        $decoded = json_decode($raw, true);
        $shortSha = substr((string) ($decoded['sha'] ?? ''), 0, 7);

        return [
            'ok' => true,
            'repo' => $repo,
            'branch' => $branch,
            'latency_ms' => $latencyMs,
            'detail' => sprintf('GitHub %s@%s aktif (HEAD %s · %d ms)', $repo, $branch, $shortSha, $latencyMs),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function checkServerSecurity(): array
    {
        $envFile = $this->appRoot . '/.env';
        $envPerms = is_file($envFile) ? substr(sprintf('%o', (int) fileperms($envFile)), -3) : 'missing';
        $envTight = in_array($envPerms, ['600', '640', '400', '440'], true);

        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (int) ($_SERVER['SERVER_PORT'] ?? 80) === 443
            || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';

        $phpOk = version_compare(PHP_VERSION, '8.1.0', '>=');
        $hasZip = class_exists(ZipArchive::class);
        $hasCurl = function_exists('curl_init');
        $hasOpenssl = extension_loaded('openssl');
        $writableStorage = is_writable($this->appRoot . '/storage');
        $writablePublic = is_writable($this->appRoot . '/public');

        $ok = $phpOk && $hasZip && $hasCurl && $hasOpenssl && $writableStorage && $writablePublic;

        return [
            'ok' => $ok,
            'php_version' => PHP_VERSION,
            'https_active' => $isHttps,
            'env_perms' => $envPerms,
            'env_tight' => $envTight,
            'has_zip' => $hasZip,
            'has_curl' => $hasCurl,
            'has_openssl' => $hasOpenssl,
            'writable_storage' => $writableStorage,
            'writable_public' => $writablePublic,
            'detail' => sprintf(
                'PHP %s · HTTPS: %s · Izin .env: %s (%s)',
                PHP_VERSION,
                $isHttps ? 'Aktif' : 'Non-HTTPS (wajib SSL untuk GPS/QR di HP)',
                $envPerms,
                $envTight ? 'Ketat' : 'Disarankan chmod 0600'
            ),
        ];
    }
}
