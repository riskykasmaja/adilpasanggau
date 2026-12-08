<?php
/**
 * Layanan perhitungan jarak Haversine, validasi Geofence pengadilan, dan deteksi anomali Fake GPS.
 */
declare(strict_types=1);

namespace App\Services;

use InvalidArgumentException;

final class GeoFenceService
{
    private const EARTH_RADIUS_METERS = 6371000.0;
    private const MAX_REASONABLE_SPEED_KMH = 180.0;

    public function __construct(
        private readonly float $courtLat,
        private readonly float $courtLng,
        private readonly int $radiusMeters = 150,
        private readonly int $maxAccuracyMeters = 120
    ) {
    }

    /**
     * Memvalidasi koordinat dan mengevaluasi jarak terhadap radius Geofence PA Sanggau.
     *
     * @return array{distance_m: int, inside_geofence: bool, accuracy_ok: bool, radius_m: int, max_accuracy_m: int}
     */
    public function evaluate(float $lat, float $lng, float $accuracyMeters): array
    {
        $this->assertValidCoordinates($lat, $lng);
        $distanceM = (int) round($this->haversineMeters($lat, $lng, $this->courtLat, $this->courtLng));
        $accuracyOk = $accuracyMeters > 0.0 && $accuracyMeters <= (float) $this->maxAccuracyMeters;

        return [
            'distance_m' => $distanceM,
            'inside_geofence' => $distanceM <= $this->radiusMeters,
            'accuracy_ok' => $accuracyOk,
            'radius_m' => $this->radiusMeters,
            'max_accuracy_m' => $this->maxAccuracyMeters,
        ];
    }

    /**
     * Mendeteksi kecepatan perpindahan mustahil (teleportasi GPS) antar dua pembaruan lokasi.
     *
     * @return array{moved_m: int, speed_kmh: float, anomaly: bool, reason: string|null}
     */
    public function checkMovementSpeed(
        float $prevLat,
        float $prevLng,
        float $newLat,
        float $newLng,
        int $elapsedSeconds
    ): array {
        $this->assertValidCoordinates($prevLat, $prevLng);
        $this->assertValidCoordinates($newLat, $newLng);

        $movedM = (int) round($this->haversineMeters($prevLat, $prevLng, $newLat, $newLng));
        $seconds = max(1, $elapsedSeconds);
        $speedKmh = round(($movedM / $seconds) * 3.6, 2);

        // Abaikan perpindahan kecil < 250m agar noise GPS dalam ruangan tidak menimbulkan false positive.
        $isAnomaly = $movedM >= 250 && $speedKmh > self::MAX_REASONABLE_SPEED_KMH;

        return [
            'moved_m' => $movedM,
            'speed_kmh' => $speedKmh,
            'anomaly' => $isAnomaly,
            'reason' => $isAnomaly
                ? sprintf('Perpindahan anomali %d meter dalam %d detik (%.1f km/jam).', $movedM, $seconds, $speedKmh)
                : null,
        ];
    }

    /**
     * Menghitung jarak permukaan bumi antara dua titik koordinat (meter) memakai rumus Haversine.
     */
    public function haversineMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2.0) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * (sin($dLng / 2.0) ** 2);
        $c = 2.0 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));
        return self::EARTH_RADIUS_METERS * $c;
    }

    private function assertValidCoordinates(float $lat, float $lng): void
    {
        if (!is_finite($lat) || !is_finite($lng) || $lat < -90.0 || $lat > 90.0 || $lng < -180.0 || $lng > 180.0) {
            throw new InvalidArgumentException('Koordinat GPS berada di luar rentang geografis yang sah.');
        }
        if (abs($lat) < 0.00001 && abs($lng) < 0.00001) {
            throw new InvalidArgumentException('Koordinat GPS kosong (0, 0) tidak diterima.');
        }
    }
}
