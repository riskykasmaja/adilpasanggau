<?php
/**
 * Unit & security test GithubUpdaterService: validasi repo/branch, blokir Zip-Slip,
 * perlindungan mutlak berkas .env dan folder storage/, serta pembaruan aset public/.
 */
declare(strict_types=1);

use App\Core\Database;
use App\Core\SecurityGuard;
use App\Services\GithubUpdaterService;

return [
    'GithubUpdater: validasi nama repo dan branch menolak pola berbahaya' => static function (): void {
        TestAssert::isTrue(GithubUpdaterService::isValidRepo('riskykasmaja/adilpasanggau'));
        TestAssert::isTrue(GithubUpdaterService::isValidRepo('riskykasmaja/adil'));
        TestAssert::isFalse(GithubUpdaterService::isValidRepo('https://evil.test/a/b'));
        TestAssert::isFalse(GithubUpdaterService::isValidRepo('../etc/passwd'));
        TestAssert::isTrue(GithubUpdaterService::isValidBranch('main'));
        TestAssert::isTrue(GithubUpdaterService::isValidBranch('release/beta-1'));
        TestAssert::isFalse(GithubUpdaterService::isValidBranch('../main'));
        TestAssert::isFalse(GithubUpdaterService::isValidBranch('main;rm -rf /'));
    },

    'GithubUpdater: applyFromZipFile melindungi .env & storage serta menolak Zip-Slip' => static function (): void {
        if (!class_exists(ZipArchive::class)) {
            return;
        }

        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $db = new Database($config);
        $pdo = $db->appPdo();
        $guard = new SecurityGuard($pdo, 'kunci-uji-updater-2026', 'sqlite');

        $tmpRoot = sys_get_temp_dir() . '/adil_upd_test_' . bin2hex(random_bytes(5));
        mkdir($tmpRoot . '/public/assets', 0755, true);
        mkdir($tmpRoot . '/src', 0755, true);
        mkdir($tmpRoot . '/storage', 0755, true);

        file_put_contents($tmpRoot . '/.env', "APP_KEY=rahasia_asli_produksi_harus_tetap_aman\n");
        file_put_contents($tmpRoot . '/storage/data.txt', 'data-penting-tetap-utuh');
        file_put_contents($tmpRoot . '/public/assets/old-chunk.js', 'old');
        file_put_contents($tmpRoot . '/VERSION', "0.1.0-beta.1\n");

        $updater = new GithubUpdaterService(
            $tmpRoot,
            'riskykasmaja/adilpasanggau',
            'main',
            '',
            $guard
        );

        try {
            // 1. Arsip berbahaya (Zip-Slip) wajib ditolak.
            $badZip = $tmpRoot . '/bad.zip';
            $zBad = new ZipArchive();
            $zBad->open($badZip, ZipArchive::CREATE | ZipArchive::OVERWRITE);
            $zBad->addFromString('../../evil.php', '<?php echo 1;');
            $zBad->close();

            $rejected = false;
            try {
                $updater->applyFromZipFile($badZip, 'abc1234', 'bad', 'admin');
            } catch (RuntimeException $e) {
                $rejected = str_contains($e->getMessage(), 'Zip-Slip');
            }
            TestAssert::isTrue($rejected, 'Zip-Slip traversal wajib ditolak.');

            // 2. Arsip sah memperbarui public/ & VERSION tetapi TIDAK menimpa .env & storage/.
            $goodZip = $tmpRoot . '/good.zip';
            $zGood = new ZipArchive();
            $zGood->open($goodZip, ZipArchive::CREATE | ZipArchive::OVERWRITE);
            $zGood->addFromString('adilpasanggau-main/.env', 'APP_KEY=TERTIMPA_BERBAHAYA');
            $zGood->addFromString('adilpasanggau-main/storage/data.txt', 'TERTIMPA');
            $zGood->addFromString('adilpasanggau-main/VERSION', "0.1.0-beta.2\n");
            $zGood->addFromString('adilpasanggau-main/public/index.html', '<html>v2</html>');
            $zGood->addFromString('adilpasanggau-main/public/assets/new-chunk.js', 'new');
            $zGood->addFromString('adilpasanggau-main/src/ok.php', '<?php');
            $zGood->close();

            $res = $updater->applyFromZipFile($goodZip, 'def567890abcdef', 'chore: release beta 2', 'admin');
            TestAssert::isTrue((bool) $res['ok'], 'Pembaruan ZIP sah wajib sukses.');
            TestAssert::same("APP_KEY=rahasia_asli_produksi_harus_tetap_aman\n", (string) file_get_contents($tmpRoot . '/.env'), 'Berkas .env wajib 100% terlindungi.');
            TestAssert::same('data-penting-tetap-utuh', (string) file_get_contents($tmpRoot . '/storage/data.txt'), 'Folder storage/ wajib 100% terlindungi.');
            TestAssert::same("0.1.0-beta.2\n", (string) file_get_contents($tmpRoot . '/VERSION'), 'VERSION wajib diperbarui.');
            TestAssert::isFalse(is_file($tmpRoot . '/public/assets/old-chunk.js'), 'Aset hash lama di public/assets wajib dibersihkan.');
            TestAssert::isTrue(is_file($tmpRoot . '/public/assets/new-chunk.js'), 'Aset hash baru wajib terpasang.');
            TestAssert::same('def5678', (string) $res['diagnostics']['installed_short_sha']);
        } finally {
            $rm = static function (string $dir) use (&$rm): void {
                if (!is_dir($dir)) {
                    return;
                }
                foreach (scandir($dir) ?: [] as $f) {
                    if ($f === '.' || $f === '..') {
                        continue;
                    }
                    $p = $dir . '/' . $f;
                    is_dir($p) ? $rm($p) : @unlink($p);
                }
                @rmdir($dir);
            };
            $rm($tmpRoot);
        }
    },
];
