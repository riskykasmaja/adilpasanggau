<?php
/**
 * Router khusus PHP built-in server lokal (`php -S 127.0.0.1:8090 -t public public/router.php`).
 * Meniru perilaku mod_rewrite cPanel untuk endpoint API dan rute SPA React.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli-server') {
    http_response_code(403);
    exit;
}

$uriPath = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
$publicDir = __DIR__;
$targetFile = realpath($publicDir . $uriPath);

if ($uriPath === '/sw.js') {
    $swFile = $publicDir . '/sw.js';
    if (is_file($swFile)) {
        header('Content-Type: application/javascript; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        readfile($swFile);
        return true;
    }
}

if ($uriPath !== '/' && $targetFile !== false && str_starts_with($targetFile, $publicDir) && is_file($targetFile)) {
    return false;
}

$indexHtml = $publicDir . '/index.html';
if (is_file($indexHtml)) {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    readfile($indexHtml);
    return true;
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo 'Aset frontend belum dibuild. Jalankan npm run build di folder frontend.';
return true;
