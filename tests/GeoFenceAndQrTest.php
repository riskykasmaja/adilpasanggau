<?php
/**
 * Unit test Geofence Haversine, deteksi teleport GPS, dan QR Dinamis TOTP 45 detik.
 */
declare(strict_types=1);

use App\Services\DynamicQrService;
use App\Services\GeoFenceService;

return [
    'GeoFenceService: jarak tepat di titik PA Sanggau adalah 0 meter dan sah' => static function (): void {
        $geo = new GeoFenceService(0.130680, 110.587740, 150, 120);
        $check = $geo->evaluate(0.130680, 110.587740, 15.0);
        TestAssert::same(0, $check['distance_m']);
        TestAssert::isTrue($check['inside_geofence']);
        TestAssert::isTrue($check['accuracy_ok']);
    },

    'GeoFenceService: tolak akurasi GPS buruk walau koordinat di dalam radius' => static function (): void {
        $geo = new GeoFenceService(0.130680, 110.587740, 150, 120);
        $check = $geo->evaluate(0.130700, 110.587750, 350.0);
        TestAssert::isTrue($check['inside_geofence']);
        TestAssert::isFalse($check['accuracy_ok'], 'Akurasi 350m melebihi batas 120m.');
    },

    'GeoFenceService: deteksi anomali teleportasi antar ping GPS' => static function (): void {
        $geo = new GeoFenceService(0.130680, 110.587740, 150, 120);
        // Lompat sekitar 50 km dalam 15 detik (> 10.000 km/jam).
        $speedCheck = $geo->checkMovementSpeed(0.130680, 110.587740, 0.580000, 110.587740, 15);
        TestAssert::isTrue($speedCheck['anomaly'], 'Perpindahan mustahil harus ditandai anomali.');

        // Lompat kecil ~300m dalam 1 detik (> 1.000 km/jam — anti salami-teleport).
        $stepJump = $geo->checkMovementSpeed(0.130680, 110.587740, 0.133380, 110.587740, 1);
        TestAssert::isTrue($stepJump['anomaly'], 'Lompatan 300m dalam 1 detik wajib ditandai anomali.');

        // Berkendara normal ~35 km/jam (500m dalam 50 detik).
        $normalCheck = $geo->checkMovementSpeed(0.130680, 110.587740, 0.135180, 110.587740, 50);
        TestAssert::isFalse($normalCheck['anomaly'], 'Kecepatan normal tidak boleh ditandai anomali.');
    },

    'DynamicQrService: validasi token aktif, toleransi 1 slot mundur, dan tolak kadaluarsa/palsu' => static function (): void {
        $qr = new DynamicQrService('rahasia-uji-pa-sanggau-2026', 45);
        $t0 = 1796680000;
        $issued = $qr->generate($t0);
        TestAssert::isTrue($qr->verify($issued['code'], $t0), 'Kode pada waktu sama harus sah.');
        TestAssert::isTrue($qr->verify($issued['code'], $t0 + 45), 'Kode 1 jendela sebelumnya harus masih sah.');
        TestAssert::isFalse($qr->verify($issued['code'], $t0 + 180), 'Kode kadaluarsa wajib ditolak.');
        TestAssert::isFalse($qr->verify($issued['code'] . 'X', $t0), 'Kode termodifikasi wajib ditolak.');
    },
];
