<?php
/**
 * Layanan QR Dinamis berbasis TOTP HMAC-SHA256 untuk ruang tunggu pengadilan (anti Fake GPS).
 * Kode berubah otomatis setiap interval detik (default 45 detik) sehingga tidak dapat difoto dari rumah.
 */
declare(strict_types=1);

namespace App\Services;

final class DynamicQrService
{
    private const PREFIX = 'PASGU';

    public function __construct(
        private readonly string $secret,
        private readonly int $stepSeconds = 45
    ) {
    }

    /**
     * Menghasilkan kode QR aktif beserta sisa detik hingga rotasi berikutnya.
     *
     * @return array{code: string, bucket: int, expires_in: int, step_seconds: int}
     */
    public function generate(?int $nowTs = null): array
    {
        $ts = $nowTs ?? time();
        $step = max(15, $this->stepSeconds);
        $bucket = intdiv($ts, $step);
        $expiresIn = $step - ($ts % $step);

        return [
            'code' => $this->formatCode($bucket),
            'bucket' => $bucket,
            'expires_in' => $expiresIn,
            'step_seconds' => $step,
        ];
    }

    /**
     * Memverifikasi kode QR yang dipindai pihak dengan toleransi 1 jendela sebelumnya untuk jeda kamera.
     */
    public function verify(string $rawCode, ?int $nowTs = null, int $allowedPastSteps = 1): bool
    {
        $trimmed = strtoupper(trim($rawCode));
        $parts = explode('-', $trimmed);
        if (count($parts) !== 3 || $parts[0] !== self::PREFIX || !ctype_digit($parts[1])) {
            return false;
        }

        $ts = $nowTs ?? time();
        $step = max(15, $this->stepSeconds);
        $currentBucket = intdiv($ts, $step);
        $givenBucket = (int) $parts[1];

        if ($givenBucket < ($currentBucket - $allowedPastSteps) || $givenBucket > ($currentBucket + 1)) {
            return false;
        }

        $expected = $this->formatCode($givenBucket);
        return hash_equals($expected, $trimmed);
    }

    private function formatCode(int $bucket): string
    {
        $sig = strtoupper(substr(hash_hmac('sha256', self::PREFIX . '|' . $bucket, $this->secret), 0, 12));
        return sprintf('%s-%d-%s', self::PREFIX, $bucket, $sig);
    }
}
