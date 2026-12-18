<?php
/**
 * Pengirim respons HTTP JSON/CSV dengan header keamanan standar dan dukungan ETag.
 */
declare(strict_types=1);

namespace App\Core;

final class HttpResponse
{
    /**
     * Mengirim header keamanan pertahanan berlapis pada setiap respons API.
     */
    public static function sendSecurityHeaders(): void
    {
        if (headers_sent()) {
            return;
        }
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: no-referrer');
        header('Permissions-Policy: geolocation=(self), camera=(self), microphone=()');
        header('X-Permitted-Cross-Domain-Policies: none');
        header("Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'self'");
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (int) ($_SERVER['SERVER_PORT'] ?? 80) === 443;
        if ($isHttps) {
            header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
        }
    }

    /**
     * Mengirim respons JSON terstruktur beserta dukungan ETag opsional untuk smart polling.
     *
     * @param array<string, mixed> $payload
     */
    public static function json(array $payload, int $statusCode = 200, ?string $etagSeed = null): never
    {
        self::sendSecurityHeaders();
        header('Content-Type: application/json; charset=utf-8');

        if ($etagSeed !== null) {
            $etag = '"' . hash('sha256', $etagSeed) . '"';
            header('ETag: ' . $etag);
            $clientTag = trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? ''));
            $normalizedClient = preg_replace('/^W\//i', '', $clientTag) ?? $clientTag;
            if ($normalizedClient === $etag) {
                http_response_code(304);
                exit;
            }
        }

        http_response_code($statusCode);
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    /**
     * Mengirim respons kesalahan JSON seragam tanpa membocorkan detail internal server.
     */
    public static function error(string $message, int $statusCode = 400, string $code = 'BAD_REQUEST'): never
    {
        self::json([
            'ok' => false,
            'error' => [
                'code' => $code,
                'message' => $message,
            ],
        ], $statusCode);
    }

    /**
     * Membaca dan memvalidasi payload JSON dari body permintaan HTTP (batas 64 KB).
     *
     * @return array<string, mixed>
     */
    public static function readJsonBody(): array
    {
        $raw = file_get_contents('php://input', false, null, 0, 65537);
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        if (strlen($raw) > 65536) {
            self::error('Ukuran payload JSON melebihi batas maksimal 64 KB.', 413, 'PAYLOAD_TOO_LARGE');
        }
        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            self::error('Format JSON permintaan tidak valid.', 400, 'INVALID_JSON');
        }
        return $decoded;
    }

    /**
     * Mengirim unduhan berkas CSV ber-UTF-8 BOM agar langsung terbaca rapi di Excel untuk eviden ZI.
     */
    public static function csv(string $filename, string $csvContent): never
    {
        self::sendSecurityHeaders();
        $safeName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $filename) ?: 'eviden_zi.csv';
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $safeName . '"');
        http_response_code(200);
        echo "\xEF\xBB\xBF" . $csvContent;
        exit;
    }
}
