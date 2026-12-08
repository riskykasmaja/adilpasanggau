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

    public function __construct(
        private readonly PDO $pdo,
        private readonly string $appKey,
        private readonly string $driver = 'sqlite'
    ) {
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
        $resolved = $ip ?? (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
        return $this->hmac($resolved, 'ip_audit');
    }

    /**
     * Menghasilkan hash pengunjung harian yang unlinkable antar-hari demi kepatuhan UU PDP.
     */
    public function dailyVisitorHash(string $visitDate, ?string $ip = null, ?string $userAgent = null): string
    {
        $resolvedIp = $ip ?? (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
        $resolvedUa = $userAgent ?? (string) ($_SERVER['HTTP_USER_AGENT'] ?? 'unknown');
        return $this->hmac($visitDate . '|' . $resolvedIp . '|' . $resolvedUa, 'daily_visit');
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

    private function isSecureRequest(): bool
    {
        if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
            return true;
        }
        if ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443) {
            return true;
        }
        return strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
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
     * Memverifikasi permintaan mutasi berasal dari origin/host yang sama (pertahanan CSRF lintas-origin).
     */
    public function verifySameOrigin(): bool
    {
        $host = strtolower(trim((string) ($_SERVER['HTTP_HOST'] ?? '')));
        if ($host === '') {
            return true;
        }
        $origin = trim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''));
        if ($origin !== '') {
            $parsedHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
            $parsedPort = parse_url($origin, PHP_URL_PORT);
            $originAuthority = $parsedPort !== null && $parsedPort !== false
                ? $parsedHost . ':' . $parsedPort
                : $parsedHost;
            return $parsedHost !== '' && ($originAuthority === $host || $parsedHost === explode(':', $host)[0]);
        }
        $referer = trim((string) ($_SERVER['HTTP_REFERER'] ?? ''));
        if ($referer !== '') {
            $refHost = strtolower((string) parse_url($referer, PHP_URL_HOST));
            return $refHost !== '' && $refHost === explode(':', $host)[0];
        }
        return true;
    }

    /**
     * Menegakkan rate limiter berbasis database per bucket (misal IP + endpoint).
     * Mengembalikan true bila masih diizinkan, false jika melebihi batas.
     */
    public function consumeRateLimit(string $bucketName, int $maxHits, int $windowSeconds, ?int $nowTs = null): bool
    {
        $now = $nowTs ?? time();
        $key = hash('sha256', $bucketName);

        // Bersihkan bucket kadaluarsa secara ringan.
        $cleanStmt = $this->pdo->prepare('DELETE FROM rate_limits WHERE expires_at < :now');
        $cleanStmt->execute([':now' => $now]);

        $stmt = $this->pdo->prepare(
            'SELECT hits, window_started_at, expires_at FROM rate_limits WHERE bucket_key = :key'
        );
        $stmt->execute([':key' => $key]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!is_array($row) || (int) $row['expires_at'] < $now) {
            if ($this->driver === 'sqlite') {
                $up = $this->pdo->prepare(
                    'INSERT OR REPLACE INTO rate_limits (bucket_key, hits, window_started_at, expires_at)
                     VALUES (:key, 1, :start, :exp)'
                );
            } else {
                $up = $this->pdo->prepare(
                    'INSERT INTO rate_limits (bucket_key, hits, window_started_at, expires_at)
                     VALUES (:key, 1, :start, :exp)
                     ON DUPLICATE KEY UPDATE hits = 1, window_started_at = VALUES(window_started_at), expires_at = VALUES(expires_at)'
                );
            }
            $up->execute([
                ':key' => $key,
                ':start' => $now,
                ':exp' => $now + $windowSeconds,
            ]);
            return true;
        }

        $nextHits = (int) $row['hits'] + 1;
        if ($nextHits > $maxHits) {
            return false;
        }

        $upd = $this->pdo->prepare('UPDATE rate_limits SET hits = :hits WHERE bucket_key = :key');
        $upd->execute([':hits' => $nextHits, ':key' => $key]);
        return true;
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
