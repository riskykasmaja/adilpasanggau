<?php
/**
 * Runner pengujian otomatis tanpa dependensi eksternal (TDD RED-GREEN-REFACTOR).
 */
declare(strict_types=1);

$_ENV['ANTRIAN_TEST_MODE'] = '1';
putenv('ANTRIAN_TEST_MODE=1');

require_once dirname(__DIR__) . '/bootstrap/app.php';
require_once dirname(__DIR__) . '/config/config.php';

final class TestAssert
{
    public static int $assertions = 0;

    public static function same(mixed $expected, mixed $actual, string $message = ''): void
    {
        self::$assertions++;
        if ($expected !== $actual) {
            throw new RuntimeException(sprintf(
                "%s\n  Harapan : %s\n  Aktual  : %s",
                $message !== '' ? $message : 'Nilai tidak identik.',
                var_export($expected, true),
                var_export($actual, true)
            ));
        }
    }

    public static function isTrue(bool $condition, string $message = 'Kondisi diharapkan true.'): void
    {
        self::$assertions++;
        if (!$condition) {
            throw new RuntimeException($message);
        }
    }

    public static function isFalse(bool $condition, string $message = 'Kondisi diharapkan false.'): void
    {
        self::$assertions++;
        if ($condition) {
            throw new RuntimeException($message);
        }
    }

    public static function gte(float|int $min, float|int $actual, string $message = ''): void
    {
        self::$assertions++;
        if ($actual < $min) {
            throw new RuntimeException(sprintf(
                "%s (harapan >= %s, aktual %s)",
                $message !== '' ? $message : 'Nilai terlalu kecil.',
                (string) $min,
                (string) $actual
            ));
        }
    }

    public static function contains(string $needle, string $haystack, string $message = ''): void
    {
        self::$assertions++;
        if (!str_contains($haystack, $needle)) {
            throw new RuntimeException(
                ($message !== '' ? $message . ' ' : '') . "String tidak memuat '{$needle}'."
            );
        }
    }

    public static function notContains(string $needle, string $haystack, string $message = ''): void
    {
        self::$assertions++;
        if (str_contains($haystack, $needle)) {
            throw new RuntimeException(
                ($message !== '' ? $message . ' ' : '') . "String seharusnya tidak memuat '{$needle}'."
            );
        }
    }
}

$testFiles = glob(__DIR__ . '/*Test.php');
if ($testFiles === false || $testFiles === []) {
    fwrite(STDERR, "Tidak ada berkas pengujian ditemukan.\n");
    exit(1);
}
sort($testFiles);

$passed = 0;
$failed = 0;

foreach ($testFiles as $file) {
    $cases = require $file;
    if (!is_array($cases)) {
        continue;
    }
    foreach ($cases as $name => $fn) {
        try {
            $fn();
            $passed++;
            echo "[OK] {$name}\n";
        } catch (Throwable $e) {
            $failed++;
            fwrite(STDERR, "[GAGAL] {$name}: {$e->getMessage()}\n");
        }
    }
}

echo sprintf(
    "\nRingkasan Uji: %d lulus, %d gagal (%d asersi).\n",
    $passed,
    $failed,
    TestAssert::$assertions
);

exit($failed > 0 ? 1 : 0);
