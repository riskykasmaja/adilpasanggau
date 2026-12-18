<?php
/**
 * Verifikator token Cloudflare Turnstile sisi-server (siteverify) untuk melindungi pendaftaran publik & login petugas.
 */
declare(strict_types=1);

namespace App\Services;

final class TurnstileService
{
    private const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

    /** @var array<int, string> */
    private readonly array $expectedHostnames;

    /** @var callable|null */
    private $httpPost;

    /**
     * @param array<int, string> $expectedHostnames
     * @param callable|null $httpPost Opsional untuk injeksi pengujian unit (url, formBody) => ?string
     */
    public function __construct(
        private readonly string $siteKey,
        private readonly string $secretKey,
        array $expectedHostnames = [],
        ?callable $httpPost = null
    ) {
        $normalized = [];
        foreach ($expectedHostnames as $host) {
            $clean = strtolower(trim($host));
            if ($clean !== '') {
                $normalized[] = $clean;
            }
        }
        $this->expectedHostnames = array_values(array_unique($normalized));
        $this->httpPost = $httpPost;
    }

    public function isEnabled(): bool
    {
        return $this->siteKey !== '' && $this->secretKey !== '';
    }

    public function siteKey(): string
    {
        return $this->isEnabled() ? $this->siteKey : '';
    }

    /**
     * Memverifikasi token Turnstile ke Cloudflare siteverify secara fail-closed bila aktif.
     *
     * @return array{ok: bool, message: string}
     */
    public function verify(string $token, string $expectedAction, string $clientIp): array
    {
        if (!$this->isEnabled()) {
            return ['ok' => true, 'message' => ''];
        }

        $trimmed = trim($token);
        if ($trimmed === '' || strlen($trimmed) > 2048 || $this->expectedHostnames === []) {
            return [
                'ok' => false,
                'message' => 'Verifikasi keamanan Cloudflare Turnstile wajib diselesaikan terlebih dahulu.',
            ];
        }

        $payload = http_build_query([
            'secret' => $this->secretKey,
            'response' => $trimmed,
            'remoteip' => $clientIp,
        ]);

        $raw = $this->postForm($payload);
        if ($raw === null) {
            return [
                'ok' => false,
                'message' => 'Gagal menghubungi layanan verifikasi keamanan. Silakan coba kembali.',
            ];
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            return [
                'ok' => false,
                'message' => 'Respons verifikasi keamanan tidak valid.',
            ];
        }

        $success = !empty($decoded['success']);
        $action = (string) ($decoded['action'] ?? '');
        $hostname = strtolower(trim((string) ($decoded['hostname'] ?? '')));

        if (!$success || $action !== $expectedAction || !in_array($hostname, $this->expectedHostnames, true)) {
            return [
                'ok' => false,
                'message' => 'Verifikasi keamanan Turnstile tidak sah atau kedaluwarsa. Muat ulang tantangan.',
            ];
        }

        return ['ok' => true, 'message' => ''];
    }

    private function postForm(string $formBody): ?string
    {
        if ($this->httpPost !== null) {
            $res = ($this->httpPost)(self::VERIFY_URL, $formBody);
            return is_string($res) ? $res : null;
        }

        if (function_exists('curl_init')) {
            $ch = curl_init(self::VERIFY_URL);
            if ($ch !== false) {
                curl_setopt_array($ch, [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => $formBody,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 10,
                    CURLOPT_CONNECTTIMEOUT => 5,
                    CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
                ]);
                $out = curl_exec($ch);
                $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);
                if (is_string($out) && $code >= 200 && $code < 300) {
                    return $out;
                }
                return null;
            }
        }

        $ctx = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
                'content' => $formBody,
                'timeout' => 10,
                'ignore_errors' => true,
            ],
        ]);
        $out = @file_get_contents(self::VERIFY_URL, false, $ctx);
        return is_string($out) && $out !== '' ? $out : null;
    }
}
