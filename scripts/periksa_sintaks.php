<?php
/**
 * Pemeriksa sintaks otomatis seluruh berkas PHP proyek (zero error gate sebelum commit).
 */
declare(strict_types=1);

$root = dirname(__DIR__);
$dirs = ['bootstrap', 'config', 'src', 'public/api/v1', 'scripts', 'tests'];
$checked = 0;
$failed = [];

foreach ($dirs as $relDir) {
    $absDir = $root . '/' . $relDir;
    if (!is_dir($absDir)) {
        continue;
    }
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($absDir));
    foreach ($iterator as $file) {
        if (!$file instanceof SplFileInfo || $file->getExtension() !== 'php') {
            continue;
        }
        $path = $file->getPathname();
        $checked++;
        $cmd = escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($path) . ' 2>&1';
        $output = [];
        $code = 0;
        exec($cmd, $output, $code);
        if ($code !== 0) {
            $failed[] = $path . ': ' . implode(' | ', $output);
        }
    }
}

echo sprintf("Pemeriksaan sintaks PHP selesai: %d berkas diperiksa, %d bermasalah.\n", $checked, count($failed));
if ($failed !== []) {
    foreach ($failed as $err) {
        fwrite(STDERR, "[GAGAL] {$err}\n");
    }
    exit(1);
}
exit(0);
