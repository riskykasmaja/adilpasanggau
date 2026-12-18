<?php
/**
 * Endpoint healthcheck ringan tanpa PII untuk probe uptime monitor dan cloudflared.
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');

http_response_code(200);
echo json_encode(['ok' => true, 'service' => 'adil-pa-sanggau']);
