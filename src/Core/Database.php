<?php
/**
 * Manajer koneksi PDO terpisah: basis data aplikasi (read-write) dan SIPP (100% read-only).
 * Isolasi koneksi mencegah operasi tulis tak disengaja terhadap basis data resmi SIPP MA RI.
 */
declare(strict_types=1);

namespace App\Core;

use PDO;
use RuntimeException;

final class Database
{
    private ?PDO $appPdo = null;
    private ?PDO $sippPdo = null;

    /**
     * @param array<string, mixed> $config
     */
    public function __construct(private readonly array $config)
    {
    }

    /**
     * Mengembalikan koneksi PDO untuk basis data aplikasi antrean (SQLite lokal atau MySQL cPanel).
     */
    public function appPdo(): PDO
    {
        if ($this->appPdo instanceof PDO) {
            return $this->appPdo;
        }

        $db = is_array($this->config['db'] ?? null) ? $this->config['db'] : [];
        $driver = (string) ($db['driver'] ?? 'sqlite');

        if ($driver === 'sqlite') {
            $path = (string) ($db['sqlite_path'] ?? (APP_ROOT . '/storage/antrian.sqlite'));
            if ($path !== ':memory:') {
                $dir = dirname($path);
                if (!is_dir($dir)) {
                    mkdir($dir, 0775, true);
                }
            }
            $pdo = new PDO('sqlite:' . $path);
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            $pdo->exec('PRAGMA foreign_keys = ON;');
            $pdo->exec('PRAGMA journal_mode = WAL;');
            $pdo->exec('PRAGMA busy_timeout = 5000;');
            $this->ensureSqliteSchema($pdo);
            $this->appPdo = $pdo;
            return $pdo;
        }

        $host = (string) ($db['host'] ?? '127.0.0.1');
        $port = (int) ($db['port'] ?? 3306);
        $name = (string) ($db['name'] ?? '');
        $charset = (string) ($db['charset'] ?? 'utf8mb4');
        $user = (string) ($db['user'] ?? '');
        $pass = (string) ($db['pass'] ?? '');

        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $this->appPdo = $pdo;
        return $pdo;
    }

    /**
     * Mengembalikan koneksi PDO khusus baca-saja (100% Read-Only) ke basis data SIPP.
     * Menjalankan SET SESSION TRANSACTION READ ONLY sebelum kueri apa pun dieksekusi.
     */
    public function sippReadOnlyPdo(): PDO
    {
        if ($this->sippPdo instanceof PDO) {
            return $this->sippPdo;
        }

        $sipp = is_array($this->config['sipp'] ?? null) ? $this->config['sipp'] : [];
        $mode = (string) ($sipp['mode'] ?? 'mock');
        if ($mode === 'mock') {
            throw new RuntimeException('Koneksi PDO SIPP tidak dipanggil pada mode simulasi mock.');
        }

        $host = (string) ($sipp['host'] ?? '127.0.0.1');
        $port = (int) ($sipp['port'] ?? 3306);
        $name = (string) ($sipp['name'] ?? '');
        $charset = (string) ($sipp['charset'] ?? 'utf8mb4');
        $user = (string) ($sipp['user'] ?? '');
        $pass = (string) ($sipp['pass'] ?? '');

        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $this->enforceReadOnlySession($pdo);
        $this->sippPdo = $pdo;
        return $pdo;
    }

    /**
     * Mengembalikan koneksi PDO baca-saja (100% Read-Only) ke basis data aplikasi tempat SQL VIEW SIPP terpasang.
     * Pola ini identik dengan astipa-clean agar tidak pernah menulis DDL apapun ke basis data sipp_db.
     */
    public function sippViewReadOnlyPdo(): PDO
    {
        if ($this->sippPdo instanceof PDO) {
            return $this->sippPdo;
        }

        $db = is_array($this->config['db'] ?? null) ? $this->config['db'] : [];
        $sipp = is_array($this->config['sipp'] ?? null) ? $this->config['sipp'] : [];

        $host = (string) ($db['host'] ?? '127.0.0.1');
        $port = (int) ($db['port'] ?? 3306);
        $name = (string) ($db['name'] ?? '');
        $charset = (string) ($db['charset'] ?? 'utf8mb4');
        $sippUser = trim((string) ($sipp['user'] ?? ''));
        $sippPass = (string) ($sipp['pass'] ?? '');
        if ($sippUser === '') {
            throw new \RuntimeException('Kredensial SIPP_DB_USER wajib diisi untuk isolasi read-only (tidak diizinkan fallback ke akun DB aplikasi).');
        }

        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $name, $charset);
        $pdo = new PDO($dsn, $sippUser, $sippPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $this->enforceReadOnlySession($pdo);
        $this->sippPdo = $pdo;
        return $pdo;
    }

    /**
     * Menegakkan mode sesi baca-saja pada server MySQL/MariaDB yang mendukungnya.
     * Server SIPP klasik (MariaDB 5.5) tidak mendukung variabel sesi TRANSACTION READ ONLY,
     * sehingga proteksi baca-saja dijaga oleh hak akses akun SELECT-only.
     */
    private function enforceReadOnlySession(PDO $pdo): void
    {
        $version = (string) $pdo->getAttribute(PDO::ATTR_SERVER_VERSION);
        $isOldMaria55 = stripos($version, 'mariadb') !== false && str_starts_with($version, '5.5.');
        if ($isOldMaria55) {
            return;
        }

        try {
            $pdo->exec('SET SESSION TRANSACTION READ ONLY');
        } catch (\PDOException $e) {
            error_log('[antrian:sipp-ro] Gagal mengaktifkan sesi read-only SIPP (' . $version . '): ' . $e->getMessage());
            $appEnv = strtolower((string) ($this->config['app']['env'] ?? 'production'));
            if ($appEnv === 'production') {
                throw new \RuntimeException('Koneksi SIPP gagal mengaktifkan mode baca-saja (READ ONLY).', 0, $e);
            }
        }
    }

    /**
     * Mengembalikan jenis driver basis data aplikasi yang aktif ('sqlite' atau 'mysql').
     */
    public function driver(): string
    {
        $db = is_array($this->config['db'] ?? null) ? $this->config['db'] : [];
        return (string) ($db['driver'] ?? 'sqlite');
    }

    /**
     * Menjalankan inisialisasi skema SQLite secara idempoten saat berkas lokal pertama kali dipakai.
     */
    private function ensureSqliteSchema(PDO $pdo): void
    {
        $schemaFile = APP_ROOT . '/database/schema_sqlite.sql';
        if (!is_file($schemaFile)) {
            throw new RuntimeException('Berkas skema SQLite tidak ditemukan.');
        }
        $sql = file_get_contents($schemaFile);
        if ($sql === false) {
            throw new RuntimeException('Gagal membaca berkas skema SQLite.');
        }
        $pdo->exec($sql);
        // Migrasi kolom ringan idempoten untuk berkas SQLite lokal yang sudah dibuat sebelumnya.
        $cols = $pdo->query('PRAGMA table_info(queue_entries)')->fetchAll(PDO::FETCH_ASSOC);
        $hasManualAcc = false;
        foreach ($cols as $col) {
            if (($col['name'] ?? '') === 'manual_acc_requested_at') {
                $hasManualAcc = true;
                break;
            }
        }
        if (!$hasManualAcc) {
            $pdo->exec('ALTER TABLE queue_entries ADD COLUMN manual_acc_requested_at TEXT DEFAULT NULL');
        }
    }
}
