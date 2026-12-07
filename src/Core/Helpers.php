<?php
/**
 * Utilitas umum waktu WIB, masking UU PDP, normalisasi nama/NIK, dan pembacaan pengaturan.
 */
declare(strict_types=1);

namespace App\Core;

use DateTimeImmutable;
use DateTimeZone;
use PDO;

final class Helpers
{
    /**
     * Mengembalikan tanggal hari ini dalam format YYYY-MM-DD sesuai zona waktu resmi satker.
     */
    public static function today(string $timezone = 'Asia/Jakarta'): string
    {
        return (new DateTimeImmutable('now', new DateTimeZone($timezone)))->format('Y-m-d');
    }

    /**
     * Mengembalikan stempel waktu kini dalam format Y-m-d H:i:s.
     */
    public static function now(string $timezone = 'Asia/Jakarta'): string
    {
        return (new DateTimeImmutable('now', new DateTimeZone($timezone)))->format('Y-m-d H:i:s');
    }

    /**
     * Mengambil hanya karakter digit dari masukan NIK/identitas.
     */
    public static function normalizeNik(string $nik): string
    {
        $digits = preg_replace('/[^0-9]/', '', $nik);
        return is_string($digits) ? $digits : '';
    }

    /**
     * Menyamarkan NIK agar hanya 4 digit terakhir yang terlihat sesuai prinsip minimasi data UU PDP.
     */
    public static function maskNik(string $nik): string
    {
        $clean = self::normalizeNik($nik);
        if (strlen($clean) < 4) {
            return '****************';
        }
        return str_repeat('*', max(0, strlen($clean) - 4)) . substr($clean, -4);
    }

    /**
     * Mengubah string menjadi huruf kecil secara aman meski ekstensi mbstring tidak aktif.
     */
    public static function lower(string $value): string
    {
        return function_exists('mb_strtolower') ? mb_strtolower($value, 'UTF-8') : strtolower($value);
    }

    /**
     * Mengubah string menjadi huruf besar secara aman meski ekstensi mbstring tidak aktif.
     */
    public static function upper(string $value): string
    {
        return function_exists('mb_strtoupper') ? mb_strtoupper($value, 'UTF-8') : strtoupper($value);
    }

    /**
     * Menghitung panjang karakter string secara aman tanpa bergantung mutlak pada mbstring.
     */
    public static function strLen(string $value): int
    {
        return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
    }

    /**
     * Memotong string secara aman tanpa bergantung mutlak pada mbstring.
     */
    public static function substr(string $value, int $start, ?int $length = null): string
    {
        if (function_exists('mb_substr')) {
            return mb_substr($value, $start, $length, 'UTF-8');
        }
        return $length === null ? substr($value, $start) : substr($value, $start, $length);
    }

    /**
     * Menyamarkan nama pihak untuk layar TV publik sesuai SK KMA 2-144/2022 dan UU PDP.
     * Contoh: "Budi Santoso bin Ahmad" -> "B*** S******"
     */
    public static function maskPublicName(string $fullName): string
    {
        $trimmed = trim((string) preg_replace('/\s+/', ' ', $fullName));
        if ($trimmed === '') {
            return 'Pihak Terdaftar';
        }

        // Hentikan setelah penanda relasi bin/binti agar nama orang tua tidak ikut terekspos.
        $parts = preg_split('/\s+(?:bin|binti)\s+/i', $trimmed);
        $base = is_array($parts) && isset($parts[0]) ? trim($parts[0]) : $trimmed;
        $tokens = array_values(array_filter(explode(' ', $base), static fn(string $t): bool => $t !== ''));

        $masked = [];
        foreach (array_slice($tokens, 0, 3) as $token) {
            $len = self::strLen($token);
            if ($len <= 1) {
                $masked[] = self::upper($token) . '*';
            } else {
                $first = self::upper(self::substr($token, 0, 1));
                $masked[] = $first . str_repeat('*', min(5, $len - 1));
            }
        }

        return implode(' ', $masked);
    }

    /**
     * Mengecek apakah waktu sekarang berada di dalam jam buka antrean (HH:MM).
     */
    public static function isWithinOperatingHours(string $openTime, string $closeTime, ?string $currentHi = null): bool
    {
        $nowHi = $currentHi ?? (new DateTimeImmutable('now'))->format('H:i');
        return $nowHi >= $openTime && $nowHi <= $closeTime;
    }

    /**
     * Memuat seluruh pengaturan dinamis dari tabel app_settings dengan fallback nilai baku config.
     *
     * @param array<string, mixed> $defaults
     * @return array<string, mixed>
     */
    public static function loadSettings(PDO $pdo, array $defaults): array
    {
        $merged = $defaults;
        $stmt = $pdo->query('SELECT setting_key, setting_value FROM app_settings');
        if ($stmt === false) {
            return $merged;
        }
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $key = (string) ($row['setting_key'] ?? '');
            $val = (string) ($row['setting_value'] ?? '');
            if ($key === '' || !array_key_exists($key, $merged)) {
                continue;
            }
            if (is_int($merged[$key])) {
                $merged[$key] = (int) $val;
            } elseif (is_float($merged[$key])) {
                $merged[$key] = (float) $val;
            } else {
                $merged[$key] = $val;
            }
        }
        return $merged;
    }

    /**
     * Memastikan string nama tabel/database hanya mengandung karakter alfanumerik dan underscore.
     */
    public static function sanitizeSqlIdentifier(string $identifier): string
    {
        $clean = preg_replace('/[^a-zA-Z0-9_]/', '', $identifier);
        return is_string($clean) ? $clean : '';
    }
}
