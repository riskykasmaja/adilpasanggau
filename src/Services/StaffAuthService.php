<?php
/**
 * Layanan otentikasi petugas sidang, manajemen sesi, dan pembaruan pengaturan operasional/geofence.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Helpers;
use App\Core\SecurityGuard;
use PDO;

final class StaffAuthService
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly SecurityGuard $guard,
        private readonly string $driver = 'sqlite'
    ) {
    }

    /**
     * Memastikan akun admin awal dibuat hanya jika SEED_ADMIN_PASSWORD kuat telah diset di .env.
     * Tidak pernah memakai kata sandi bawaan hard-coded demi mencegah akses tidak sah di produksi.
     */
    public function ensureBootstrapAdmin(): void
    {
        $count = (int) $this->pdo->query('SELECT COUNT(*) FROM staff_users')->fetchColumn();
        if ($count > 0) {
            return;
        }
        $username = trim(antrian_env('SEED_ADMIN_USERNAME', 'admin'));
        $password = trim(antrian_env('SEED_ADMIN_PASSWORD', ''));
        $fullName = trim(antrian_env('SEED_ADMIN_NAME', 'Admin Kepaniteraan PA Sanggau'));

        if (
            $username === ''
            || strlen($password) < 12
            || str_starts_with(strtolower($password), 'ganti')
            || str_starts_with(strtolower($password), 'masukkan')
        ) {
            return;
        }

        $stmt = $this->pdo->prepare(
            'INSERT INTO staff_users (username, full_name, role, password_hash, is_active, created_at)
             VALUES (:u, :fn, :r, :ph, 1, :ca)'
        );
        $stmt->execute([
            ':u' => $username,
            ':fn' => $fullName,
            ':r' => 'admin',
            ':ph' => password_hash($password, PASSWORD_DEFAULT),
            ':ca' => Helpers::now(),
        ]);
    }

    /**
     * Mengotentikasi petugas sidang dengan pembatasan percobaan login (5x per 15 menit).
     *
     * @return array<string, mixed>
     */
    public function login(string $username, string $password, string $totpCode = ''): array
    {
        $this->ensureBootstrapAdmin();
        $cleanUser = trim($username);
        $ipHash = $this->guard->ipHash();
        $bucket = 'staff_login|' . $ipHash . '|' . strtolower($cleanUser);
        $ipGlobalBucket = 'staff_login_ip|' . $ipHash;
        $accountBucket = 'staff_login_user|' . strtolower($cleanUser);

        if (
            !$this->guard->consumeRateLimit($bucket, 5, 900)
            || !$this->guard->consumeRateLimit($ipGlobalBucket, 15, 900)
            || ($cleanUser !== '' && !$this->guard->consumeRateLimit($accountBucket, 15, 900))
        ) {
            return [
                'ok' => false,
                'code' => 'RATE_LIMITED',
                'message' => 'Terlalu banyak percobaan masuk. Coba kembali setelah 15 menit.',
            ];
        }

        $stmt = $this->pdo->prepare(
            'SELECT id, username, full_name, role, password_hash, is_active
             FROM staff_users
             WHERE username = :u
             LIMIT 1'
        );
        $stmt->execute([':u' => $cleanUser]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!is_array($user) || (int) $user['is_active'] !== 1 || !password_verify($password, (string) $user['password_hash'])) {
            $this->guard->audit('staff', $cleanUser !== '' ? $cleanUser : 'unknown', 'STAFF_LOGIN_FAILED', 'staff_user', $cleanUser);
            return [
                'ok' => false,
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'Nama pengguna atau kata sandi tidak sesuai.',
            ];
        }

        $twoFaSecret = trim(antrian_env('STAFF_2FA_SECRET', ''));
        if ($twoFaSecret !== '') {
            if (!$this->verifyAndConsumeTotp($twoFaSecret, $totpCode, (int) $user['id'])) {
                $this->guard->audit('staff', $cleanUser, 'STAFF_2FA_FAILED', 'staff_user', $cleanUser);
                return [
                    'ok' => false,
                    'code' => 'INVALID_2FA',
                    'message' => 'Kode 2FA (Authenticator) tidak valid, kedaluwarsa, atau sudah digunakan.',
                ];
            }
        }

        $this->guard->startStaffSession();
        session_regenerate_id(true);
        $_SESSION['staff_user'] = [
            'id' => (int) $user['id'],
            'username' => (string) $user['username'],
            'full_name' => (string) $user['full_name'],
            'role' => (string) $user['role'],
            'pw_sig' => substr(hash('sha256', (string) $user['password_hash']), 0, 16),
        ];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        $upd = $this->pdo->prepare('UPDATE staff_users SET last_login_at = :now WHERE id = :id');
        $upd->execute([':now' => Helpers::now(), ':id' => (int) $user['id']]);
        $this->guard->audit('staff', (string) $user['username'], 'STAFF_LOGIN_OK', 'staff_user', (string) $user['id']);

        $publicUser = [
            'id' => (int) $user['id'],
            'username' => (string) $user['username'],
            'full_name' => (string) $user['full_name'],
            'role' => (string) $user['role'],
        ];

        return [
            'ok' => true,
            'user' => $publicUser,
            'csrf_token' => (string) $_SESSION['csrf_token'],
        ];
    }

    /**
     * Mengembalikan informasi petugas aktif dengan verifikasi ulang status dan peran terbaru di DB.
     *
     * @return array<string, mixed>|null
     */
    public function currentStaff(): ?array
    {
        $this->guard->startStaffSession();
        if (!isset($_SESSION['staff_user']) || !is_array($_SESSION['staff_user'])) {
            return null;
        }
        $sess = $_SESSION['staff_user'];
        $id = (int) ($sess['id'] ?? 0);
        if ($id <= 0) {
            $this->destroyStaffSession();
            return null;
        }

        $stmt = $this->pdo->prepare(
            'SELECT id, username, full_name, role, password_hash, is_active
             FROM staff_users
             WHERE id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!is_array($row) || (int) $row['is_active'] !== 1) {
            $this->destroyStaffSession();
            return null;
        }

        $expectedSig = substr(hash('sha256', (string) $row['password_hash']), 0, 16);
        $sessionSig = (string) ($sess['pw_sig'] ?? '');
        if ($sessionSig === '' || !hash_equals($expectedSig, $sessionSig)) {
            $this->destroyStaffSession();
            return null;
        }

        $_SESSION['staff_user']['username'] = (string) $row['username'];
        $_SESSION['staff_user']['full_name'] = (string) $row['full_name'];
        $_SESSION['staff_user']['role'] = (string) $row['role'];

        return [
            'id' => (int) $row['id'],
            'username' => (string) $row['username'],
            'full_name' => (string) $row['full_name'],
            'role' => (string) $row['role'],
        ];
    }

    /**
     * Mengakhiri sesi petugas secara bersih termasuk menghapus cookie sesi di browser.
     */
    public function logout(): void
    {
        $this->guard->startStaffSession();
        $user = $this->currentStaff();
        if (is_array($user)) {
            $this->guard->audit('staff', (string) $user['username'], 'STAFF_LOGOUT', 'staff_user', (string) $user['id']);
        }
        $this->destroyStaffSession();
    }

    private function destroyStaffSession(): void
    {
        $sessName = session_name();
        $_SESSION = [];
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }
        if ($sessName !== '' && !headers_sent()) {
            setcookie($sessName, '', [
                'expires' => time() - 3600,
                'path' => '/',
                'secure' => $this->guard->isSecureRequest(),
                'httponly' => true,
                'samesite' => 'Strict',
            ]);
        }
    }

    /**
     * Memperbarui pengaturan operasional (jam buka, koordinat geofence, radius, skor minimal).
     *
     * @param array<string, mixed> $payload
     * @param array<string, mixed> $allowedDefaults
     * @return array<string, mixed>
     */
    public function updateSettings(array $payload, array $allowedDefaults, string $actorUsername): array
    {
        $now = Helpers::now();
        $updated = [];

        foreach ($allowedDefaults as $key => $defaultVal) {
            if (!array_key_exists($key, $payload)) {
                continue;
            }
            $raw = $payload[$key];
            if (is_int($defaultVal)) {
                $val = (string) max(1, (int) $raw);
            } elseif (is_float($defaultVal)) {
                $f = (float) $raw;
                if ($key === 'court_lat') {
                    $f = max(-90.0, min(90.0, $f));
                } elseif ($key === 'court_lng') {
                    $f = max(-180.0, min(180.0, $f));
                } elseif ($key === 'identity_min_score') {
                    $f = max(0.5, min(1.0, $f));
                }
                $val = (string) $f;
            } else {
                $val = trim((string) $raw);
                if (($key === 'queue_open_time' || $key === 'queue_close_time') && !preg_match('/^([01][0-9]|2[0-3]):[0-5][0-9]$/', $val)) {
                    continue;
                }
            }

            if ($this->driver === 'sqlite') {
                $stmt = $this->pdo->prepare(
                    'INSERT OR REPLACE INTO app_settings (setting_key, setting_value, updated_by, updated_at)
                     VALUES (:k, :v, :u, :t)'
                );
            } else {
                $stmt = $this->pdo->prepare(
                    'INSERT INTO app_settings (setting_key, setting_value, updated_by, updated_at)
                     VALUES (:k, :v, :u, :t)
                     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)'
                );
            }
            $stmt->execute([':k' => $key, ':v' => $val, ':u' => $actorUsername, ':t' => $now]);
            $updated[$key] = $val;
        }

        $this->guard->audit('staff', $actorUsername, 'SETTINGS_UPDATED', 'app_settings', 'global', $updated);
        return Helpers::loadSettings($this->pdo, $allowedDefaults);
    }

    /**
     * Memverifikasi dan mengonsumsi counter TOTP secara atomik (anti-replay paralel).
     */
    private function verifyAndConsumeTotp(string $base32Secret, string $code, int $staffId): bool
    {
        $cleanCode = preg_replace('/\D/', '', $code) ?? '';
        if (strlen($cleanCode) !== 6) {
            return false;
        }
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $secret = strtoupper(preg_replace('/[^A-Za-z2-7]/', '', $base32Secret) ?? '');
        $bits = '';
        for ($i = 0, $len = strlen($secret); $i < $len; $i++) {
            $pos = strpos($alphabet, $secret[$i]);
            if ($pos !== false) {
                $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
            }
        }
        $key = '';
        for ($i = 0; $i + 8 <= strlen($bits); $i += 8) {
            $key .= chr((int) bindec(substr($bits, $i, 8)));
        }
        if ($key === '') {
            return false;
        }

        $counter = (int) floor(time() / 30);
        $matchedCounter = null;
        for ($offset = -1; $offset <= 1; $offset++) {
            $candidateCounter = $counter + $offset;
            $binCounter = pack('N*', 0) . pack('N*', $candidateCounter);
            $hash = hash_hmac('sha1', $binCounter, $key, true);
            $ord = ord($hash[19]) & 0x0f;
            $otp = (
                ((ord($hash[$ord]) & 0x7f) << 24) |
                ((ord($hash[$ord + 1]) & 0xff) << 16) |
                ((ord($hash[$ord + 2]) & 0xff) << 8) |
                (ord($hash[$ord + 3]) & 0xff)
            ) % 1000000;
            if (hash_equals(str_pad((string) $otp, 6, '0', STR_PAD_LEFT), $cleanCode)) {
                $matchedCounter = $candidateCounter;
                break;
            }
        }
        if ($matchedCounter === null) {
            return false;
        }

        $settingKey = 'staff_totp_last_counter_' . $staffId;
        $now = Helpers::now();

        if ($this->driver === 'sqlite') {
            $this->pdo->exec('BEGIN IMMEDIATE');
            try {
                $stmt = $this->pdo->prepare('SELECT setting_value FROM app_settings WHERE setting_key = :k LIMIT 1');
                $stmt->execute([':k' => $settingKey]);
                $val = $stmt->fetchColumn();
                $lastCounter = is_string($val) || is_int($val) ? (int) $val : 0;
                if ($matchedCounter <= $lastCounter) {
                    $this->pdo->rollBack();
                    return false;
                }
                $up = $this->pdo->prepare(
                    'INSERT OR REPLACE INTO app_settings (setting_key, setting_value, updated_by, updated_at)
                     VALUES (:k, :v, :u, :t)'
                );
                $up->execute([':k' => $settingKey, ':v' => (string) $matchedCounter, ':u' => 'system:totp', ':t' => $now]);
                $this->pdo->commit();
                return true;
            } catch (\Throwable $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                throw $e;
            }
        }

        $this->pdo->beginTransaction();
        try {
            $ins = $this->pdo->prepare(
                'INSERT IGNORE INTO app_settings (setting_key, setting_value, updated_by, updated_at)
                 VALUES (:k, \'0\', :u, :t)'
            );
            $ins->execute([':k' => $settingKey, ':u' => 'system:totp', ':t' => $now]);

            $upd = $this->pdo->prepare(
                'UPDATE app_settings
                 SET setting_value = :v, updated_by = :u, updated_at = :t
                 WHERE setting_key = :k AND CAST(setting_value AS UNSIGNED) < :new_counter'
            );
            $upd->execute([
                ':v' => (string) $matchedCounter,
                ':u' => 'system:totp',
                ':t' => $now,
                ':k' => $settingKey,
                ':new_counter' => $matchedCounter,
            ]);
            $consumed = $upd->rowCount() === 1;
            $this->pdo->commit();
            return $consumed;
        } catch (\Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }
    }
}
