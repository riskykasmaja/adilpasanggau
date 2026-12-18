<?php
/**
 * Skrip inisialisasi akun admin/petugas awal dari .env secara idempoten.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Forbidden\n");
}

require_once dirname(__DIR__) . '/bootstrap/app.php';
require_once dirname(__DIR__) . '/config/config.php';

use App\Core\Database;
use App\Core\Helpers;

$config = antrian_config();
$db = new Database($config);
$pdo = $db->appPdo();

$username = trim(antrian_env('SEED_ADMIN_USERNAME', 'admin'));
$password = trim(antrian_env('SEED_ADMIN_PASSWORD', ''));
$fullName = trim(antrian_env('SEED_ADMIN_NAME', 'Admin Kepaniteraan PA Sanggau'));

if (
    strlen($password) < 12
    || str_starts_with(strtolower($password), 'ganti')
    || str_starts_with(strtolower($password), 'masukkan')
) {
    fwrite(
        STDERR,
        "Gagal: SEED_ADMIN_PASSWORD di .env wajib diisi minimal 12 karakter dan bukan placeholder.\n"
    );
    exit(1);
}

$check = $pdo->prepare('SELECT id FROM staff_users WHERE username = :u');
$check->execute([':u' => $username]);
if ($check->fetch(PDO::FETCH_ASSOC) !== false) {
    echo "Akun petugas '{$username}' sudah terdaftar.\n";
    exit(0);
}

$hash = password_hash($password, PASSWORD_DEFAULT);
$stmt = $pdo->prepare(
    'INSERT INTO staff_users (username, full_name, role, password_hash, is_active, created_at)
     VALUES (:u, :name, :role, :hash, 1, :created_at)'
);
$stmt->execute([
    ':u' => $username,
    ':name' => $fullName,
    ':role' => 'admin',
    ':hash' => $hash,
    ':created_at' => Helpers::now((string) $config['app']['timezone']),
]);

echo "Akun admin '{$username}' berhasil dibuat.\n";
