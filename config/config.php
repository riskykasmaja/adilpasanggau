<?php
/**
 * Konfigurasi terpusat aplikasi Antrean Sidang Dinamis PA Sanggau.
 * Seluruh rahasia dan parameter satker dibaca dari .env agar siap replikasi antar-satker MA RI.
 */
declare(strict_types=1);

if (!function_exists('antrian_env')) {
    /**
     * Membaca nilai lingkungan dengan nilai bawaan aman.
     */
    function antrian_env(string $key, string $default = ''): string
    {
        if (array_key_exists($key, $_ENV)) {
            return (string) $_ENV[$key];
        }
        $val = getenv($key);
        return $val === false ? $default : (string) $val;
    }
}

if (!function_exists('antrian_config')) {
    function antrian_require_secret(string $envKey): string
    {
        $val = trim(antrian_env($envKey, ''));
        $isTestMode = antrian_env('ANTRIAN_TEST_MODE', '0') === '1';
        if ($val === '' && $isTestMode) {
            return hash('sha256', 'ephemeral-cli-test-' . $envKey . '-' . getmypid());
        }
        if (
            strlen($val) < 32
            || str_starts_with(strtolower($val), 'ganti_dengan_')
            || str_starts_with(strtolower($val), 'masukkan_')
        ) {
            throw new RuntimeException(
                "Konfigurasi rahasia {$envKey} wajib diisi minimal 32 karakter acak pada berkas .env."
            );
        }
        return $val;
    }

    /**
     * Mengembalikan struktur konfigurasi terpusat aplikasi (fail-closed untuk kunci kriptografi).
     *
     * @return array<string, mixed>
     */
    function antrian_config(): array
    {
        $sqliteRel = antrian_env('DB_SQLITE_PATH', 'storage/antrian.sqlite');
        $sqlitePath = str_starts_with($sqliteRel, '/')
            ? $sqliteRel
            : APP_ROOT . '/' . ltrim($sqliteRel, '/');

        return [
            'app' => [
                'name' => antrian_env('APP_NAME', 'ADIL — Antrean Dinamis & Integrasi Lokasi'),
                'satker' => antrian_env('APP_SATKER', 'Pengadilan Agama Sanggau'),
                'satker_code' => antrian_env('APP_SATKER_CODE', 'PA.Sgu'),
                'env' => antrian_env('APP_ENV', 'production'),
                'timezone' => antrian_env('APP_TIMEZONE', 'Asia/Jakarta'),
                'url' => rtrim(antrian_env('APP_URL', 'http://127.0.0.1:8095'), '/'),
                'key' => antrian_require_secret('APP_KEY'),
                'qr_secret' => antrian_require_secret('QR_SECRET'),
            ],
            'db' => [
                'driver' => strtolower(antrian_env('DB_DRIVER', 'sqlite')),
                'sqlite_path' => $sqlitePath,
                'host' => antrian_env('DB_HOST', '127.0.0.1'),
                'port' => (int) antrian_env('DB_PORT', '3306'),
                'name' => antrian_env('DB_NAME', 'antrian_sidang_db'),
                'user' => antrian_env('DB_USER', 'antrian_user'),
                'pass' => antrian_env('DB_PASS', ''),
                'charset' => antrian_env('DB_CHARSET', 'utf8mb4'),
            ],
            'sipp' => [
                'mode' => strtolower(antrian_env('SIPP_ACCESS_MODE', strtolower(antrian_env('APP_ENV', 'production')) === 'production' ? 'view' : 'mock')),
                'host' => antrian_env('SIPP_DB_HOST', '127.0.0.1'),
                'port' => (int) antrian_env('SIPP_DB_PORT', '3306'),
                'name' => antrian_env('SIPP_DB_NAME', 'sipp_db'),
                'user' => antrian_env('SIPP_DB_USER', 'sipp_readonly'),
                'pass' => antrian_env('SIPP_DB_PASS', ''),
                'charset' => antrian_env('SIPP_DB_CHARSET', 'utf8mb4'),
            ],
            'defaults' => [
                'court_lat' => (float) antrian_env('COURT_LAT', '0.130680'),
                'court_lng' => (float) antrian_env('COURT_LNG', '110.587740'),
                'court_radius_meters' => (int) antrian_env('COURT_RADIUS_METERS', '150'),
                'gps_max_accuracy_meters' => (int) antrian_env('GPS_MAX_ACCURACY_METERS', '120'),
                'queue_open_time' => antrian_env('QUEUE_OPEN_TIME', '06:00'),
                'queue_close_time' => antrian_env('QUEUE_CLOSE_TIME', '14:00'),
                'qr_step_seconds' => (int) antrian_env('QR_STEP_SECONDS', '45'),
                'identity_min_score' => (float) antrian_env('IDENTITY_MIN_SCORE', '0.80'),
            ],
            'updater' => [
                'repo' => trim(antrian_env('GITHUB_UPDATE_REPO', 'riskykasmaja/adilpasanggau')),
                'branch' => trim(antrian_env('GITHUB_UPDATE_BRANCH', 'main')),
                'token' => trim(antrian_env('GITHUB_UPDATE_TOKEN', '')),
            ],
            'security' => [
                'trusted_proxy_cidrs' => array_values(array_filter(
                    array_map('trim', explode(',', antrian_env('TRUSTED_PROXY_CIDRS', ''))),
                    static fn(string $v): bool => $v !== ''
                )),
                'turnstile_site_key' => trim(antrian_env('TURNSTILE_SITE_KEY', '')),
                'turnstile_secret_key' => trim(antrian_env('TURNSTILE_SECRET_KEY', '')),
                'turnstile_hostnames' => array_values(array_filter(
                    array_map(
                        'trim',
                        explode(
                            ',',
                            antrian_env(
                                'TURNSTILE_HOSTNAMES',
                                (string) (parse_url(antrian_env('APP_URL', 'http://127.0.0.1:8095'), PHP_URL_HOST) ?: '')
                            )
                        )
                    ),
                    static fn(string $v): bool => $v !== ''
                )),
            ],
        ];
    }
}
