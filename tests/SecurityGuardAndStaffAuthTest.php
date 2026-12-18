<?php
declare(strict_types=1);

use App\Core\Database;
use App\Core\SecurityGuard;
use App\Services\StaffAuthService;

function makeTestTotpCode(string $base32Secret, int $counter): string
{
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
    $binCounter = pack('N*', 0) . pack('N*', $counter);
    $hash = hash_hmac('sha1', $binCounter, $key, true);
    $ord = ord($hash[19]) & 0x0f;
    $otp = (
        ((ord($hash[$ord]) & 0x7f) << 24) |
        ((ord($hash[$ord + 1]) & 0xff) << 16) |
        ((ord($hash[$ord + 2]) & 0xff) << 8) |
        (ord($hash[$ord + 3]) & 0xff)
    ) % 1000000;
    return str_pad((string) $otp, 6, '0', STR_PAD_LEFT);
}

return [
    'SecurityGuard: clientIp parse XFF kanan-ke-kiri dengan trustedProxyCidrs' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $pdo = (new Database($config))->appPdo();

        $guard = new SecurityGuard($pdo, 'kunci-uji-proxy-2026', 'sqlite', ['127.0.0.1/32', '10.0.0.0/8'], 'production');

        $prevServer = $_SERVER;
        try {
            putenv('TRUST_CLOUDFLARE_HEADER=0');
            $_ENV['TRUST_CLOUDFLARE_HEADER'] = '0';
            $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
            $_SERVER['HTTP_CF_CONNECTING_IP'] = '198.51.100.99';
            $_SERVER['HTTP_X_FORWARDED_FOR'] = '1.1.1.1, 203.0.113.42, 10.0.0.5';
            TestAssert::same('203.0.113.42', $guard->clientIp(), 'Harus memilih IP tak tepercaya paling kanan.');
        } finally {
            $_SERVER = $prevServer;
        }
    },

    'SecurityGuard: isSecureRequest fail-closed saat trustedProxyCidrs kosong' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $pdo = (new Database($config))->appPdo();

        $untrustedGuard = new SecurityGuard($pdo, 'kunci-uji-sec-2026', 'sqlite', [], 'production');
        $prevServer = $_SERVER;
        try {
            unset($_SERVER['HTTPS']);
            $_SERVER['SERVER_PORT'] = 80;
            $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
            $_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https';
            TestAssert::isFalse($untrustedGuard->isSecureRequest(), 'Tidak boleh percaya X-Forwarded-Proto jika trustedProxyCidrs kosong.');

            $trustedGuard = new SecurityGuard($pdo, 'kunci-uji-sec-2026', 'sqlite', ['127.0.0.1/32'], 'production');
            TestAssert::isTrue($trustedGuard->isSecureRequest(), 'Harus percaya X-Forwarded-Proto dari proxy tepercaya.');
        } finally {
            $_SERVER = $prevServer;
        }
    },

    'SecurityGuard: verifySameOrigin dengan X-Forwarded-Proto https dan port default 443' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $pdo = (new Database($config))->appPdo();

        $guard = new SecurityGuard($pdo, 'kunci-uji-origin-2026', 'sqlite', ['127.0.0.1/32'], 'production');
        $prevServer = $_SERVER;
        try {
            unset($_SERVER['HTTPS'], $_SERVER['HTTP_REFERER']);
            $_SERVER['SERVER_PORT'] = 80;
            $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
            $_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https';
            $_SERVER['HTTP_HOST'] = 'adil.pa-sanggau.go.id';
            $_SERVER['HTTP_ORIGIN'] = 'https://adil.pa-sanggau.go.id';
            TestAssert::isTrue($guard->verifySameOrigin(), 'Origin HTTPS port 443 implisit harus diterima.');

            $_SERVER['HTTP_ORIGIN'] = 'https://adil.pa-sanggau.go.id:443';
            TestAssert::isTrue($guard->verifySameOrigin(), 'Origin HTTPS port 443 eksplisit harus diterima.');

            $_SERVER['HTTP_ORIGIN'] = 'http://adil.pa-sanggau.go.id';
            TestAssert::isFalse($guard->verifySameOrigin(), 'Cross-scheme HTTP harus ditolak.');

            $_SERVER['HTTP_ORIGIN'] = 'https://adil.pa-sanggau.go.id:8443';
            TestAssert::isFalse($guard->verifySameOrigin(), 'Cross-port 8443 harus ditolak.');
        } finally {
            $_SERVER = $prevServer;
        }
    },

    'StaffAuthService: revokasi sesi saat is_active = 0 atau password berubah' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $pdo = (new Database($config))->appPdo();

        $pwHash = password_hash('SandiKuat#2026', PASSWORD_DEFAULT);
        $pdo->prepare(
            'INSERT INTO staff_users (username, full_name, role, password_hash, is_active, created_at)
             VALUES (:u, :fn, :r, :ph, 1, :ca)'
        )->execute([
            ':u' => 'petugas1',
            ':fn' => 'Petugas Uji',
            ':r' => 'petugas',
            ':ph' => $pwHash,
            ':ca' => '2026-12-19 00:00:00',
        ]);
        $userId = (int) $pdo->lastInsertId();

        $guard = new SecurityGuard($pdo, 'kunci-uji-staff-2026', 'sqlite', [], 'testing');
        $auth = new StaffAuthService($pdo, $guard, 'sqlite');

        $prevTotp = $_ENV['STAFF_2FA_SECRET'] ?? '';
        $_ENV['STAFF_2FA_SECRET'] = '';
        putenv('STAFF_2FA_SECRET=');
        try {
            $login = $auth->login('petugas1', 'SandiKuat#2026');
            TestAssert::isTrue((bool) $login['ok'], 'Login petugas aktif harus berhasil.');
            TestAssert::isTrue($auth->currentStaff() !== null, 'Sesi aktif harus terbaca.');

            // 1. Ubah password_hash -> sesi lama wajib gugur.
            $pdo->prepare('UPDATE staff_users SET password_hash = :ph WHERE id = :id')
                ->execute([':ph' => password_hash('SandiBaru#2027', PASSWORD_DEFAULT), ':id' => $userId]);
            TestAssert::same(null, $auth->currentStaff(), 'Sesi harus gugur setelah password berubah.');

            // 2. Login ulang dengan password baru lalu nonaktifkan akun -> sesi wajib gugur.
            $login2 = $auth->login('petugas1', 'SandiBaru#2027');
            TestAssert::isTrue((bool) $login2['ok'], 'Login dengan password baru harus berhasil.');
            $pdo->prepare('UPDATE staff_users SET is_active = 0 WHERE id = :id')->execute([':id' => $userId]);
            TestAssert::same(null, $auth->currentStaff(), 'Sesi harus gugur setelah is_active = 0.');
        } finally {
            $_ENV['STAFF_2FA_SECRET'] = $prevTotp;
            putenv('STAFF_2FA_SECRET=' . $prevTotp);
        }
    },

    'StaffAuthService: anti-replay TOTP menolak kode 6-digit yang sama dipakai dua kali' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $pdo = (new Database($config))->appPdo();

        $pdo->prepare(
            'INSERT INTO staff_users (username, full_name, role, password_hash, is_active, created_at)
             VALUES (:u, :fn, :r, :ph, 1, :ca)'
        )->execute([
            ':u' => 'admin2fa',
            ':fn' => 'Admin 2FA',
            ':r' => 'admin',
            ':ph' => password_hash('SandiKuat#2026', PASSWORD_DEFAULT),
            ':ca' => '2026-12-19 00:00:00',
        ]);

        $secret = 'JBSWY3DPEHPK3PXP';
        $prevTotp = $_ENV['STAFF_2FA_SECRET'] ?? '';
        $_ENV['STAFF_2FA_SECRET'] = $secret;
        putenv('STAFF_2FA_SECRET=' . $secret);
        try {
            $guard = new SecurityGuard($pdo, 'kunci-uji-totp-2026', 'sqlite', [], 'testing');
            $auth = new StaffAuthService($pdo, $guard, 'sqlite');
            $code = makeTestTotpCode($secret, (int) floor(time() / 30));

            $first = $auth->login('admin2fa', 'SandiKuat#2026', $code);
            TestAssert::isTrue((bool) $first['ok'], 'Penggunaan pertama kode TOTP harus berhasil.');

            $replay = $auth->login('admin2fa', 'SandiKuat#2026', $code);
            TestAssert::isFalse((bool) $replay['ok'], 'Replay kode TOTP yang sama wajib ditolak.');
            TestAssert::same('INVALID_2FA', $replay['code'], 'Kode error replay harus INVALID_2FA.');
        } finally {
            $_ENV['STAFF_2FA_SECRET'] = $prevTotp;
            putenv('STAFF_2FA_SECRET=' . $prevTotp);
        }
    },
];
