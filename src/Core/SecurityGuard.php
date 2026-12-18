<?php
/**
 * Penjaga keamanan aplikasi: HMAC token harian pihak, sesi petugas hardened, CSRF, rate limit, dan audit log.
 */
declare(strict_types=1);

namespace App\Core;

use PDO;

final class SecurityGuard
{
    public const LITIGANT_COOKIE = 'antrian_pihak_session';
    public const STAFF_SESSION_NAME = 'ANTRIAN_STAFF_SESS';

    /**
     * @param array<int, string> $trustedProxyCidrs
     */
    public function __construct(
        private readonly PDO $pdo,
        private readonly string $appKey,
        private readonly string $driver = 'sqlite',
        private readonly array $trustedProxyCidrs = [],
        private readonly string $appEnv = 'production'
    ) {
    }

    /**
     * Mengembalikan IP klien asli dengan membaca CF-Connecting-IP hanya dari proxy/tunnel tepercaya.
     */
    public function clientIp(): string
    {
        $remote = trim((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'));
        if ($remote === '' || $this->trustedProxyCidrs === [] || !$this->isTrustedProxy($remote)) {
            return $remote !== '' ? $remote : '0.0.0.0';
        }

        $trustCfHeader = strtolower(trim((string) antrian_env('TRUST_CLOUDFLARE_HEADER', '0'))) === '1';
        if ($trustCfHeader) {
            $cfIp = trim((string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
            if ($cfIp !== '' && filter_var($cfIp, FILTER_VALIDATE_IP) !== false) {
                return $cfIp;
            }
        }

        // Parse X-Forwarded-For kanan-ke-kiri: lewati hop proxy tepercaya, ambil IP tak tepercaya pertama.
        $xff = trim((string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''));
        if ($xff !== '') {
            $parts = array_reverse(explode(',', $xff));
            foreach ($parts as $part) {
                $candidate = trim($part);
                if ($candidate === '' || filter_var($candidate, FILTER_VALIDATE_IP) === false) {
                    continue;
                }
                if (!$this->isTrustedProxy($candidate)) {
                    return $candidate;
                }
            }
        }

        return $remote;
    }

    public static function ipInCidr(string $ip, string $cidr): bool
    {
        if (!str_contains($cidr, '/')) {
            return $ip === $cidr;
        }
        [$subnet, $prefixRaw] = explode('/', $cidr, 2);
        $ipBin = @inet_pton($ip);
        $subBin = @inet_pton($subnet);
        if ($ipBin === false || $subBin === false || strlen($ipBin) !== strlen($subBin)) {
            return false;
        }
        $prefix = (int) $prefixRaw;
        $maxBits = strlen($ipBin) * 8;
        if ($prefix < 0 || $prefix > $maxBits) {
            return false;
        }
        $bytes = intdiv($prefix, 8);
        $remBits = $prefix % 8;
        if ($bytes > 0 && substr($ipBin, 0, $bytes) !== substr($subBin, 0, $bytes)) {
            return false;
        }
        if ($remBits === 0) {
            return true;
        }
        $mask = (0xFF << (8 - $remBits)) & 0xFF;
        return (ord($ipBin[$bytes]) & $mask) === (ord($subBin[$bytes]) & $mask);
    }

    private function isTrustedProxy(string $ip): bool
    {
        foreach ($this->trustedProxyCidrs as $cidr) {
            $cidr = trim($cidr);
            if ($cidr !== '' && self::ipInCidr($ip, $cidr)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Menghasilkan hash HMAC-SHA256 deterministik (dipakai untuk NIK, token sesi, dan IP).
     */
    public function hmac(string $value, string $purpose): string
    {
        return hash_hmac('sha256', $purpose . '|' . $value, $this->appKey);
    }

    /**
     * Menghasilkan hash IP anonim untuk audit log tanpa menyimpan alamat IP polos.
     */
    public function ipHash(?string $ip = null): string
    {
        $resolved = $ip ?? $this->clientIp();
        return $this->hmac($resolved, 'ip_audit');
    }

    /**
     * Menghasilkan hash pengunjung harian yang unlinkable antar-hari tanpa User-Agent
     * agar tidak dapat dibanjiri oleh satu IP dengan variasi header User-Agent.
     */
    public function dailyVisitorHash(string $visitDate, ?string $ip = null, ?string $userAgent = null): string
    {
        unset($userAgent);
        $resolvedIp = $ip ?? $this->clientIp();
        return $this->hmac($visitDate . '|' . $resolvedIp, 'daily_visit');
    }

    /**
     * Menerbitkan pasangan token mentah dan hash untuk sesi harian pihak tanpa akun.
     *
     * @return array{raw: string, hash: string}
     */
    public function issueLitigantToken(): array
    {
        $raw = bin2hex(random_bytes(32));
        return [
            'raw' => $raw,
            'hash' => $this->hmac($raw, 'litigant_session'),
        ];
    }

    public function isSecureRequest(): bool
    {
        if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
            return true;
        }
        if ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443) {
            return true;
        }
        $remote = trim((string) ($_SERVER['REMOTE_ADDR'] ?? ''));
        $proxyTrusted = $this->trustedProxyCidrs !== [] && $remote !== '' && $this->isTrustedProxy($remote);
        return $proxyTrusted && strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    }

    /**
     * Menyimpan cookie sesi harian pihak dengan atribut HttpOnly & SameSite=Lax agar aman di PWA.
     */
    public function setLitigantCookie(string $rawToken): void
    {
        if (headers_sent()) {
            return;
        }
        $isHttps = $this->isSecureRequest();
        setcookie(self::LITIGANT_COOKIE, $rawToken, [
            'expires' => time() + 57600,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    /**
     * Menghapus cookie sesi harian pihak dengan atribut keamanan konsisten.
     */
    public function clearLitigantCookie(): void
    {
        if (headers_sent()) {
            return;
        }
        setcookie(self::LITIGANT_COOKIE, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => $this->isSecureRequest(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    /**
     * Mengambil hash token sesi pihak dari cookie atau header X-Queue-Token.
     */
    public function resolveLitigantTokenHash(): ?string
    {
        $raw = (string) ($_COOKIE[self::LITIGANT_COOKIE] ?? '');
        if ($raw === '') {
            $raw = (string) ($_SERVER['HTTP_X_QUEUE_TOKEN'] ?? '');
        }
        $raw = trim($raw);
        if ($raw === '' || strlen($raw) < 32) {
            return null;
        }
        return $this->hmac($raw, 'litigant_session');
    }

    /**
     * Memulai sesi PHP hardened khusus dasbor petugas sidang.
     */
    public function startStaffSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $isHttps = $this->isSecureRequest();
        session_name(self::STAFF_SESSION_NAME);
        session_set_cookie_params([
            'lifetime' => 28800,
            'path' => '/',
            'secure' => $isHttps,
            'httponly' => true,
            'samesite' => 'Strict',
        ]);
        ini_set('session.use_strict_mode', '1');
        session_start();
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
    }

    /**
     * Mengembalikan token CSRF aktif pada sesi petugas.
     */
    public function csrfToken(): string
    {
        $this->startStaffSession();
        return (string) ($_SESSION['csrf_token'] ?? '');
    }

    /**
     * Memvalidasi header X-CSRF-Token pada setiap aksi mutasi petugas.
     */
    public function verifyCsrf(?string $providedToken = null): bool
    {
        $this->startStaffSession();
        $expected = (string) ($_SESSION['csrf_token'] ?? '');
        $given = $providedToken ?? (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        return $expected !== '' && $given !== '' && hash_equals($expected, $given);
    }

    /**
     * Memverifikasi permintaan mutasi berasal dari origin (scheme + host + port) yang sama.
     */
    public function verifySameOrigin(): bool
    {
        $rawHost = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? '')));
        if ($rawHost === '') {
            return true;
        }
        $expectedScheme = $this->isSecureRequest() ? 'https' : 'http';
        $expectedHostParts = explode(':', $rawHost);
        $expectedHostname = $expectedHostParts[0];
        $expectedPort = isset($expectedHostParts[1])
            ? (int) $expectedHostParts[1]
            : ($expectedScheme === 'https' ? 443 : 80);

        $matchesExpected = static function (string $url) use ($expectedScheme, $expectedHostname, $expectedPort): bool {
            $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
            $host = strtolower((string) parse_url($url, PHP_URL_HOST));
            if ($host === '' || ($scheme !== 'http' && $scheme !== 'https')) {
                return false;
            }
            $portRaw = parse_url($url, PHP_URL_PORT);
            $port = ($portRaw !== null && $portRaw !== false)
                ? (int) $portRaw
                : ($scheme === 'https' ? 443 : 80);
            return $scheme === $expectedScheme && $host === $expectedHostname && $port === $expectedPort;
        };

        $origin = trim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
        if ($origin !== '') {
            return $matchesExpected($origin);
        }
        $referer = trim((string) ($_SERVER['HTTP_REFERER'] ?? ''));
        if ($referer !== '') {
            return $matchesExpected($referer);
        }
        // Fail-closed di produksi saat permintaan HTTP nyata tidak mengirim Origin maupun Referer.
        return $this->appEnv !== 'production';
    }

    /**
     * Menegakkan rate limiter atomik berbasis database per bucket (misal IP + endpoint).
     * Mengembalikan true bila masih diizinkan, false jika melebihi batas.
     */
    public function consumeRateLimit(string $bucketName, int $maxHits, int $windowSeconds, ?int $nowTs = null): bool
    {
        $now = $nowTs ?? time();
        $key = hash('sha256', $bucketName);

        // Bersihkan bucket kadaluarsa secara probabilistik agar tidak membebani setiap request.
        if (random_int(1, 25) === 1) {
            $cleanStmt = $this->pdo->prepare('DELETE FROM rate_limits WHERE expires_at < :now');
            $cleanStmt->execute([':now' => $now]);
        }

        if ($this->driver === 'sqlite') {
            $this->pdo->exec('BEGIN IMMEDIATE');
            try {
                $stmt = $this->pdo->prepare(
                    'SELECT hits, expires_at FROM rate_limits WHERE bucket_key = :key'
                );
                $stmt->execute([':key' => $key]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);

                if (!is_array($row) || (int) $row['expires_at'] < $now) {
                    $up = $this->pdo->prepare(
                        'INSERT OR REPLACE INTO rate_limits (bucket_key, hits, window_started_at, expires_at)
                         VALUES (:key, 1, :start, :exp)'
                    );
                    $up->execute([
                        ':key' => $key,
                        ':start' => $now,
                        ':exp' => $now + $windowSeconds,
                    ]);
                    $this->pdo->commit();
                    return true;
                }

                $nextHits = (int) $row['hits'] + 1;
                if ($nextHits > $maxHits) {
                    $this->pdo->commit();
                    return false;
                }

                $upd = $this->pdo->prepare('UPDATE rate_limits SET hits = hits + 1 WHERE bucket_key = :key');
                $upd->execute([':key' => $key]);
                $this->pdo->commit();
                return true;
            } catch (\Throwable $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                throw $e;
            }
        }

        $up = $this->pdo->prepare(
            'INSERT INTO rate_limits (bucket_key, hits, window_started_at, expires_at)
             VALUES (:key, 1, :start, :exp)
             ON DUPLICATE KEY UPDATE
               window_started_at = IF(expires_at < :now1, :start2, window_started_at),
               expires_at = IF(expires_at < :now2, :exp2, expires_at),
               hits = IF(expires_at < :now3, 1, hits + 1)'
        );
        $exp = $now + $windowSeconds;
        $up->execute([
            ':key' => $key,
            ':start' => $now,
            ':exp' => $exp,
            ':now1' => $now,
            ':start2' => $now,
            ':now2' => $now,
            ':exp2' => $exp,
            ':now3' => $now,
        ]);

        $check = $this->pdo->prepare('SELECT hits FROM rate_limits WHERE bucket_key = :key');
        $check->execute([':key' => $key]);
        return ((int) $check->fetchColumn()) <= $maxHits;
    }

    /**
     * Mencatat jejak audit tidak terhapus untuk setiap transaksi penting petugas atau sistem.
     *
     * @param array<string, mixed> $detail
     */
    public function audit(
        string $actorType,
        string $actorId,
        string $action,
        string $targetType,
        string $targetId,
        array $detail = []
    ): void {
        $encoded = json_encode($detail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $stmt = $this->pdo->prepare(
            'INSERT INTO audit_logs (actor_type, actor_id, action, target_type, target_id, detail_json, ip_hash, created_at)
             VALUES (:actor_type, :actor_id, :action, :target_type, :target_id, :detail_json, :ip_hash, :created_at)'
        );
        $stmt->execute([
            ':actor_type' => $actorType,
            ':actor_id' => $actorId,
            ':action' => $action,
            ':target_type' => $targetType,
            ':target_id' => $targetId,
            ':detail_json' => is_string($encoded) ? $encoded : '{}',
            ':ip_hash' => $this->ipHash(),
            ':created_at' => Helpers::now(),
        ]);
    }
}
