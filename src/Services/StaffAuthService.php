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

        if (
            !$this->guard->consumeRateLimit($bucket, 5, 900)
            || !$this->guard->consumeRateLimit($ipGlobalBucket, 15, 900)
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
        if ($twoFaSecret !== '' && !$this->verifyTotp($twoFaSecret, $totpCode)) {
            $this->guard->audit('staff', $cleanUser, 'STAFF_2FA_FAILED', 'staff_user', $cleanUser);
            return [
                'ok' => false,
                'code' => 'INVALID_2FA',
                'message' => 'Kode 2FA (Authenticator) tidak valid atau kedaluwarsa.',
            ];
        }

        $this->guard->startStaffSession();
        session_regenerate_id(true);
        $_SESSION['staff_user'] = [
            'id' => (int) $user['id'],
            'username' => (string) $user['username'],
            'full_name' => (string) $user['full_name'],
            'role' => (string) $user['role'],
        ];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        $upd = $this->pdo->prepare('UPDATE staff_users SET last_login_at = :now WHERE id = :id');
        $upd->execute([':now' => Helpers::now(), ':id' => (int) $user['id']]);
        $this->guard->audit('staff', (string) $user['username'], 'STAFF_LOGIN_OK', 'staff_user', (string) $user['id']);

        return [
            'ok' => true,
            'user' => $_SESSION['staff_user'],
            'csrf_token' => (string) $_SESSION['csrf_token'],
        ];
    }

    /**
     * Mengembalikan informasi petugas yang sedang masuk atau null jika belum terotentikasi.
     *
     * @return array<string, mixed>|null
     */
    public function currentStaff(): ?array
    {
        $this->guard->startStaffSession();
        return isset($_SESSION['staff_user']) && is_array($_SESSION['staff_user'])
            ? $_SESSION['staff_user']
            : null;
    }

    /**
     * Mengakhiri sesi petugas secara bersih.
     */
    public function logout(): void
    {
        $this->guard->startStaffSession();
        $user = $this->currentStaff();
        if (is_array($user)) {
            $this->guard->audit('staff', (string) $user['username'], 'STAFF_LOGOUT', 'staff_user', (string) $user['id']);
        }
        $_SESSION = [];
        session_destroy();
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
                $val = (string) (float) $raw;
            } else {
                $val = trim((string) $raw);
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

    private function verifyTotp(string $base32Secret, string $code): bool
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
        for ($offset = -1; $offset <= 1; $offset++) {
            $binCounter = pack('N*', 0) . pack('N*', $counter + $offset);
            $hash = hash_hmac('sha1', $binCounter, $key, true);
            $ord = ord($hash[19]) & 0x0f;
            $otp = (
                ((ord($hash[$ord]) & 0x7f) << 24) |
                ((ord($hash[$ord + 1]) & 0xff) << 16) |
                ((ord($hash[$ord + 2]) & 0xff) << 8) |
                (ord($hash[$ord + 3]) & 0xff)
            ) % 1000000;
            if (hash_equals(str_pad((string) $otp, 6, '0', STR_PAD_LEFT), $cleanCode)) {
                return true;
            }
        }
        return false;
    }
}
