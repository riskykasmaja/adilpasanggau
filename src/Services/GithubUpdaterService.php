<?php
/**
 * Layanan pembaruan aplikasi mandiri dari GitHub (khusus Admin) yang ramah Shared Hosting cPanel.
 * Menggunakan HTTPS (cURL / stream) + ZipArchive murni PHP tanpa ketergantungan exec() atau git CLI,
 * serta melindungi mutlak berkas rahasia (.env), basis data (storage/), dan mencegah serangan Zip-Slip.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Helpers;
use App\Core\SecurityGuard;
use RuntimeException;
use ZipArchive;

final class GithubUpdaterService
{
    private const MAX_ARCHIVE_BYTES = 31457280; // Batas 30 MB demi mencegah kehabisan memori shared hosting.

    /**
     * Daftar jalur runtime yang diizinkan untuk disinkronkan dari arsip GitHub.
     *
     * @var list<string>
     */
    private const ALLOWED_SYNC_TARGETS = [
        'public',
        'src',
        'bootstrap',
        'config',
        'database',
        'scripts',
        'VERSION',
        'INSTALL.md',
        'LICENSE',
        'SECURITY.md',
        'README.md',
        '.htaccess',
    ];

    public function __construct(
        private readonly string $appRoot,
        private readonly string $repo,
        private readonly string $branch,
        private readonly string $token,
        private readonly SecurityGuard $guard
    ) {
    }

    /**
     * Memvalidasi format nama repositori GitHub `pemilik/nama-repo`.
     */
    public static function isValidRepo(string $repo): bool
    {
        return preg_match('/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/', $repo) === 1
            && !str_contains($repo, '..');
    }

    /**
     * Memvalidasi nama branch GitHub yang aman.
     */
    public static function isValidBranch(string $branch): bool
    {
        return preg_match('/^[A-Za-z0-9._\/-]+$/', $branch) === 1
            && !str_contains($branch, '..')
            && !str_starts_with($branch, '/');
    }

    /**
     * Mengembalikan status versi lokal terpasang serta diagnostik kesiapan hosting cPanel.
     *
     * @return array<string, mixed>
     */
    public function getDiagnostics(): array
    {
        $state = $this->readVersionState();
        $versionFile = $this->appRoot . '/VERSION';
        $appVersion = is_file($versionFile)
            ? trim((string) file_get_contents($versionFile))
            : '0.1.0-beta.1';

        $storageDir = $this->appRoot . '/storage';
        if (!is_dir($storageDir)) {
            @mkdir($storageDir, 0755, true);
        }

        return [
            'app_version' => $appVersion !== '' ? $appVersion : '0.1.0-beta.1',
            'installed_sha' => (string) ($state['sha'] ?? ''),
            'installed_short_sha' => substr((string) ($state['sha'] ?? ''), 0, 7),
            'installed_at' => (string) ($state['updated_at'] ?? ''),
            'installed_message' => (string) ($state['message'] ?? ''),
            'repo' => $this->repo,
            'branch' => $this->branch,
            'uses_token' => $this->token !== '',
            'hosting' => [
                'php_version' => PHP_VERSION,
                'has_curl' => function_exists('curl_init'),
                'has_zip' => class_exists(ZipArchive::class),
                'has_openssl' => extension_loaded('openssl'),
                'writable_root' => is_writable($this->appRoot),
                'writable_public' => is_writable($this->appRoot . '/public'),
                'writable_storage' => is_writable($storageDir),
            ],
        ];
    }

    /**
     * Memeriksa commit terbaru dari repositori GitHub yang dikonfigurasi di .env.
     *
     * @return array<string, mixed>
     */
    public function checkForUpdate(string $actorUsername): array
    {
        $diag = $this->getDiagnostics();
        if (!self::isValidRepo($this->repo) || !self::isValidBranch($this->branch)) {
            return [
                'ok' => false,
                'code' => 'INVALID_UPDATER_CONFIG',
                'message' => 'Konfigurasi GITHUB_UPDATE_REPO atau GITHUB_UPDATE_BRANCH pada .env tidak valid.',
                'diagnostics' => $diag,
            ];
        }

        $apiUrl = sprintf(
            'https://api.github.com/repos/%s/commits/%s',
            $this->repo,
            rawurlencode($this->branch)
        );

        try {
            $raw = $this->httpGet($apiUrl, 'application/vnd.github+json');
            $decoded = json_decode($raw, true);
            if (!is_array($decoded) || !isset($decoded['sha'])) {
                throw new RuntimeException('Respons GitHub API tidak memuat informasi commit.');
            }
        } catch (RuntimeException $e) {
            return [
                'ok' => false,
                'code' => 'GITHUB_FETCH_FAILED',
                'message' => $e->getMessage(),
                'diagnostics' => $diag,
            ];
        }

        $remoteSha = trim((string) $decoded['sha']);
        $commitObj = is_array($decoded['commit'] ?? null) ? $decoded['commit'] : [];
        $authorObj = is_array($commitObj['author'] ?? null) ? $commitObj['author'] : [];
        $fullMsg = trim((string) ($commitObj['message'] ?? ''));
        $firstLine = explode("\n", $fullMsg)[0] ?? $fullMsg;
        $localSha = (string) $diag['installed_sha'];

        $this->guard->audit('staff', $actorUsername, 'SYSTEM_UPDATE_CHECKED', 'github_updater', $this->repo, [
            'remote_sha' => substr($remoteSha, 0, 7),
            'local_sha' => $localSha !== '' ? substr($localSha, 0, 7) : 'unset',
        ]);

        return [
            'ok' => true,
            'diagnostics' => $diag,
            'remote' => [
                'sha' => $remoteSha,
                'short_sha' => substr($remoteSha, 0, 7),
                'message' => $firstLine,
                'date' => (string) ($authorObj['date'] ?? ''),
                'author' => (string) ($authorObj['name'] ?? ''),
                'html_url' => (string) ($decoded['html_url'] ?? ''),
            ],
            'has_update' => $localSha === '' || !hash_equals($localSha, $remoteSha),
        ];
    }

    /**
     * Mengunduh arsip ZIP branch terbaru dari GitHub dan menerapkan pembaruan secara aman.
     *
     * @return array<string, mixed>
     */
    public function applyUpdate(string $actorUsername): array
    {
        $diag = $this->getDiagnostics();
        $hosting = $diag['hosting'];
        if (!$hosting['has_zip']) {
            return [
                'ok' => false,
                'code' => 'MISSING_ZIP_EXT',
                'message' => 'Ekstensi PHP ZipArchive belum aktif di hosting. Aktifkan ekstensi zip di cPanel Select PHP Version.',
            ];
        }
        if (!$hosting['writable_root'] || !$hosting['writable_public']) {
            return [
                'ok' => false,
                'code' => 'NOT_WRITABLE',
                'message' => 'Direktori aplikasi atau public/ tidak memiliki izin tulis PHP.',
            ];
        }

        $check = $this->checkForUpdate($actorUsername);
        if (!$check['ok']) {
            return $check;
        }
        $remote = $check['remote'];

        $workDir = $this->appRoot . '/storage/updates';
        if (!is_dir($workDir) && !@mkdir($workDir, 0755, true)) {
            return [
                'ok' => false,
                'code' => 'WORKDIR_ERROR',
                'message' => 'Gagal membuat direktori kerja storage/updates/.',
            ];
        }

        $zipPath = $workDir . '/release_' . bin2hex(random_bytes(6)) . '.zip';
        $targetSha = preg_match('/^[a-f0-9]{40}$/i', (string) ($remote['sha'] ?? ''))
            ? (string) $remote['sha']
            : rawurlencode($this->branch);
        $zipUrl = sprintf(
            'https://codeload.github.com/%s/zip/%s',
            $this->repo,
            $targetSha
        );

        try {
            $binary = $this->httpGet($zipUrl, 'application/zip');
            if (strlen($binary) > self::MAX_ARCHIVE_BYTES) {
                throw new RuntimeException('Ukuran paket pembaruan melampaui batas aman 30 MB.');
            }
            if (file_put_contents($zipPath, $binary) === false) {
                throw new RuntimeException('Gagal menulis arsip pembaruan ke storage/updates/.');
            }

            return $this->applyFromZipFile(
                $zipPath,
                (string) $remote['sha'],
                (string) $remote['message'],
                $actorUsername
            );
        } catch (RuntimeException $e) {
            return [
                'ok' => false,
                'code' => 'UPDATE_APPLY_FAILED',
                'message' => $e->getMessage(),
            ];
        } finally {
            if (is_file($zipPath)) {
                @unlink($zipPath);
            }
        }
    }

    /**
     * Mengekstrak berkas ZIP yang tervalidasi dan menyinkronkan hanya jalur runtime yang diizinkan.
     * Dipisah dari pengunduhan jaringan agar dapat diuji deterministik tanpa internet.
     *
     * @return array<string, mixed>
     */
    public function applyFromZipFile(
        string $zipPath,
        string $remoteSha,
        string $remoteMessage,
        string $actorUsername
    ): array {
        if (!class_exists(ZipArchive::class)) {
            throw new RuntimeException('Ekstensi ZipArchive tidak tersedia.');
        }

        $zip = new ZipArchive();
        if ($zip->open($zipPath) !== true) {
            throw new RuntimeException('Arsip ZIP pembaruan rusak atau tidak dapat dibuka.');
        }

        $stagingDir = $this->appRoot . '/storage/updates/stage_' . bin2hex(random_bytes(6));
        if (!@mkdir($stagingDir, 0755, true)) {
            $zip->close();
            throw new RuntimeException('Gagal membuat direktori sementara ekstraksi.');
        }

        try {
            // Audit anti Zip-Slip & symlink: tolak segmen '..', jalur absolut, null byte, dan symlink Unix.
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $entryName = (string) $zip->getNameIndex($i);
                $normalized = str_replace('\\', '/', $entryName);
                $segments = explode('/', $normalized);
                $hasTraversal = in_array('..', $segments, true);

                $externalAttr = 0;
                $opsys = 0;
                $isSymlink = false;
                if ($zip->getExternalAttributesIndex($i, $opsys, $externalAttr) && $opsys === ZipArchive::OPSYS_UNIX) {
                    $fileType = ($externalAttr >> 16) & 0170000;
                    $isSymlink = ($fileType === 0120000);
                }

                if (
                    $normalized === ''
                    || str_starts_with($normalized, '/')
                    || str_contains($normalized, ':')
                    || $hasTraversal
                    || $isSymlink
                    || str_contains($normalized, "\0")
                ) {
                    throw new RuntimeException('Arsip ditolak karena terdeteksi jalur berbahaya (Zip-Slip / symlink).');
                }
            }

            if (!$zip->extractTo($stagingDir)) {
                throw new RuntimeException('Gagal mengekstrak arsip pembaruan.');
            }
            $zip->close();

            $sourceRoot = $this->resolveExtractedRoot($stagingDir);
            if (!is_dir($sourceRoot . '/public') || !is_dir($sourceRoot . '/src')) {
                throw new RuntimeException('Struktur arsip GitHub tidak valid (folder public/ atau src/ tidak ditemukan).');
            }

            $backupDir = $this->appRoot . '/storage/updates/backup_' . bin2hex(random_bytes(6));
            @mkdir($backupDir, 0755, true);
            $backedUp = [];
            $synced = [];
            $appRealRoot = realpath($this->appRoot);

            try {
                foreach (self::ALLOWED_SYNC_TARGETS as $relTarget) {
                    $srcPath = $sourceRoot . '/' . $relTarget;
                    if (!file_exists($srcPath) || is_link($srcPath)) {
                        continue;
                    }
                    $destPath = $this->appRoot . '/' . $relTarget;
                    $destParentReal = realpath(dirname($destPath));
                    if ($appRealRoot === false || $destParentReal === false || !str_starts_with($destParentReal, $appRealRoot)) {
                        throw new RuntimeException('Jalur tujuan di luar direktori aplikasi.');
                    }

                    // Backup target lama sebelum menimpa agar bisa rollback bila gagal.
                    if (file_exists($destPath)) {
                        $bakTarget = $backupDir . '/' . $relTarget;
                        if (is_dir($destPath)) {
                            $this->copyDirectory($destPath, $bakTarget);
                        } else {
                            $this->copySingleFile($destPath, $bakTarget);
                        }
                        $backedUp[] = $relTarget;
                    }

                    if ($relTarget === 'public' && is_dir($destPath . '/assets') && is_dir($srcPath . '/assets')) {
                        $this->removeDirectory($destPath . '/assets');
                    }

                    if (is_dir($srcPath)) {
                        $this->copyDirectory($srcPath, $destPath);
                    } else {
                        $this->copySingleFile($srcPath, $destPath);
                    }
                    $synced[] = $relTarget;
                }
            } catch (RuntimeException $e) {
                foreach ($backedUp as $relTarget) {
                    $bakTarget = $backupDir . '/' . $relTarget;
                    $destPath = $this->appRoot . '/' . $relTarget;
                    if (is_dir($bakTarget)) {
                        $this->copyDirectory($bakTarget, $destPath);
                    } elseif (is_file($bakTarget)) {
                        $this->copySingleFile($bakTarget, $destPath);
                    }
                }
                throw $e;
            } finally {
                if (is_dir($backupDir)) {
                    $this->removeDirectory($backupDir);
                }
            }

            $now = Helpers::now();
            $this->writeVersionState([
                'sha' => $remoteSha,
                'message' => $remoteMessage,
                'repo' => $this->repo,
                'branch' => $this->branch,
                'updated_by' => $actorUsername,
                'updated_at' => $now,
            ]);

            $this->guard->audit('staff', $actorUsername, 'SYSTEM_UPDATED_FROM_GITHUB', 'github_updater', $this->repo, [
                'sha' => substr($remoteSha, 0, 7),
                'synced' => $synced,
            ]);

            if (function_exists('opcache_reset')) {
                @opcache_reset();
            }

            return [
                'ok' => true,
                'message' => 'Pembaruan sistem berhasil dipasang. Muat ulang halaman untuk memakai versi terbaru.',
                'synced' => $synced,
                'diagnostics' => $this->getDiagnostics(),
            ];
        } finally {
            $this->removeDirectory($stagingDir);
        }
    }

    /**
     * Mengambil konten HTTPS dari GitHub memakai cURL atau fallback stream PHP.
     */
    private function httpGet(string $url, string $accept): string
    {
        $headers = [
            'User-Agent: ADIL-PA-Sanggau-Updater/1.0',
            'Accept: ' . $accept,
        ];
        if ($this->token !== '') {
            $headers[] = 'Authorization: Bearer ' . $this->token;
        }

        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            if ($ch === false) {
                throw new RuntimeException('Gagal menginisialisasi koneksi cURL.');
            }
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_MAXREDIRS => 3,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_CONNECTTIMEOUT => 10,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_HTTPHEADER => $headers,
            ]);
            $body = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);

            if (!is_string($body) || $err !== '') {
                throw new RuntimeException('Koneksi ke GitHub gagal: ' . ($err !== '' ? $err : 'timeout'));
            }
            if ($status < 200 || $status >= 300) {
                throw new RuntimeException("GitHub mengembalikan status HTTP {$status}. Pastikan repositori dan branch tersedia.");
            }
            return $body;
        }

        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => 30,
                'header' => implode("\r\n", $headers) . "\r\n",
                'ignore_errors' => true,
            ],
            'ssl' => [
                'verify_peer' => true,
                'verify_peer_name' => true,
            ],
        ]);
        $body = @file_get_contents($url, false, $ctx);
        if (!is_string($body) || $body === '') {
            throw new RuntimeException('Gagal mengunduh dari GitHub (cURL dan allow_url_fopen tidak tersedia).');
        }
        return $body;
    }

    /**
     * Menentukan folder root di dalam arsip ZIP GitHub (umumnya `{repo}-{branch}/`).
     */
    private function resolveExtractedRoot(string $stagingDir): string
    {
        $entries = scandir($stagingDir);
        if (!is_array($entries)) {
            return $stagingDir;
        }
        $dirs = [];
        foreach ($entries as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            if (is_dir($stagingDir . '/' . $item)) {
                $dirs[] = $stagingDir . '/' . $item;
            }
        }
        return count($dirs) === 1 ? $dirs[0] : $stagingDir;
    }

    /**
     * Menyalin direktori secara rekursif sambil menjamin berkas sensitif tidak pernah tertimpa.
     */
    private function copyDirectory(string $srcDir, string $destDir): void
    {
        if (!is_dir($destDir) && !@mkdir($destDir, 0755, true)) {
            throw new RuntimeException("Gagal membuat direktori tujuan: {$destDir}");
        }
        $items = scandir($srcDir);
        if (!is_array($items)) {
            return;
        }
        foreach ($items as $item) {
            if ($item === '.' || $item === '..' || $item === '.env' || $item === '.git') {
                continue;
            }
            $from = $srcDir . '/' . $item;
            $to = $destDir . '/' . $item;
            if (is_link($from)) {
                throw new RuntimeException('Symlink tidak diizinkan di dalam paket pembaruan.');
            }
            if (is_dir($from)) {
                $this->copyDirectory($from, $to);
            } else {
                $this->copySingleFile($from, $to);
            }
        }
    }

    private function copySingleFile(string $from, string $to): void
    {
        $parent = dirname($to);
        if (!is_dir($parent)) {
            @mkdir($parent, 0755, true);
        }
        if (!@copy($from, $to)) {
            throw new RuntimeException('Gagal memperbarui berkas: ' . basename($to));
        }
    }

    private function removeDirectory(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }
        $items = scandir($dir);
        if (is_array($items)) {
            foreach ($items as $item) {
                if ($item === '.' || $item === '..') {
                    continue;
                }
                $path = $dir . '/' . $item;
                if (is_dir($path)) {
                    $this->removeDirectory($path);
                } else {
                    @unlink($path);
                }
            }
        }
        @rmdir($dir);
    }

    /**
     * @return array<string, mixed>
     */
    private function readVersionState(): array
    {
        $path = $this->appRoot . '/storage/version.json';
        if (!is_file($path)) {
            return [];
        }
        $decoded = json_decode((string) file_get_contents($path), true);
        return is_array($decoded) ? $decoded : [];
    }

    /**
     * @param array<string, mixed> $state
     */
    private function writeVersionState(array $state): void
    {
        $dir = $this->appRoot . '/storage';
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        file_put_contents(
            $dir . '/version.json',
            (string) json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        );
    }
}
