<?php
/**
 * Penyaji papan antrean dinamis untuk layar TV publik (`/display`) dan dasbor petugas (`/petugas`).
 * Dipisahkan dari QueueEngineService untuk menjaga modularitas (hard cap <= 800 baris).
 */
declare(strict_types=1);

namespace App\Services;

use PDO;

final class QueueBoardPresenter
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly DynamicQrService $qrService,
        private readonly string $satkerName
    ) {
    }

    /**
     * Mengembalikan daftar entri satu ruang sidang sesuai prioritas dinamis mutlak.
     *
     * @return array<int, array<string, mixed>>
     */
    public function orderedRoomEntries(string $today, int $ruanganId): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT id, status, verified_arrived_at, skipped_at, created_at
             FROM queue_entries
             WHERE sidang_date = :d AND ruangan_id = :rid
             ORDER BY
                CASE status
                    WHEN 'IN_SESSION' THEN 1
                    WHEN 'ARRIVED_VERIFIED' THEN 2
                    WHEN 'SKIPPED' THEN 3
                    WHEN 'PRE_QUEUE' THEN 4
                    WHEN 'COMPLETED' THEN 5
                    ELSE 6
                END ASC,
                COALESCE(verified_arrived_at, '9999-12-31 23:59:59') ASC,
                COALESCE(skipped_at, '9999-12-31 23:59:59') ASC,
                created_at ASC,
                id ASC"
        );
        $stmt->execute([':d' => $today, ':rid' => $ruanganId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Menyusun payload papan ruang tunggu publik tanpa koordinat GPS dan tanpa NIK (UU PDP).
     *
     * @return array<string, mixed>
     */
    public function buildDisplayBoard(string $today, ?int $nowTs = null): array
    {
        $rows = $this->orderedAllEntries($today);
        $rooms = [];
        $activeCall = null;

        foreach ($rows as $row) {
            $rid = (int) $row['ruangan_id'];
            if (!isset($rooms[$rid])) {
                $rooms[$rid] = [
                    'ruangan_id' => $rid,
                    'ruangan_nama' => (string) $row['ruangan_nama'],
                    'in_session' => null,
                    'arrived' => [],
                    'pre_queue' => [],
                    'completed_count' => 0,
                ];
            }

            if ($row['status'] === 'COMPLETED') {
                $rooms[$rid]['completed_count']++;
                continue;
            }
            if ($row['status'] === 'CANCELLED') {
                continue;
            }

            $publicItem = [
                'id' => (int) $row['id'],
                'nomor_perkara' => (string) $row['nomor_perkara'],
                'pihak_nama_masked' => (string) $row['pihak_nama_masked'],
                'pihak_role' => (string) $row['pihak_role'],
                'status' => (string) $row['status'],
                'verification_method' => $row['verification_method'],
                'distance_km' => round(((int) $row['last_distance_m']) / 1000, 1),
                'verified_arrived_at' => $row['verified_arrived_at'],
                'called_at' => $row['called_at'],
            ];

            if ($row['status'] === 'IN_SESSION') {
                $publicItem['queue_number'] = 1;
                $rooms[$rid]['in_session'] = $publicItem;
                if ($activeCall === null || ((string) $row['called_at'] > (string) ($activeCall['called_at'] ?? ''))) {
                    $activeCall = array_merge($publicItem, ['ruangan_nama' => (string) $row['ruangan_nama']]);
                }
            } elseif ($row['status'] === 'ARRIVED_VERIFIED') {
                $offset = $rooms[$rid]['in_session'] !== null ? 1 : 0;
                $publicItem['queue_number'] = $offset + count($rooms[$rid]['arrived']) + 1;
                $rooms[$rid]['arrived'][] = $publicItem;
            } elseif ($row['status'] === 'SKIPPED') {
                // Entri tertunda (SKIPPED) tidak bercampur dengan daftar Hadir aktif.
                continue;
            } else {
                $offset = ($rooms[$rid]['in_session'] !== null ? 1 : 0) + count($rooms[$rid]['arrived']);
                $publicItem['queue_number'] = $offset + count($rooms[$rid]['pre_queue']) + 1;
                $rooms[$rid]['pre_queue'][] = $publicItem;
            }
        }

        return [
            'ok' => true,
            'sidang_date' => $today,
            'satker' => $this->satkerName,
            'qr' => $this->qrService->generate($nowTs),
            'active_call' => $activeCall,
            'rooms' => array_values($rooms),
        ];
    }

    /**
     * Menyusun payload papan kontrol lengkap dan titik peta OTW khusus petugas terotentikasi.
     *
     * @return array<string, mixed>
     */
    public function buildStaffBoard(string $today): array
    {
        $rows = $this->orderedAllEntries($today);
        $roomRank = [];
        $items = [];
        $mapPoints = [];

        foreach ($rows as $row) {
            $rid = (int) $row['ruangan_id'];
            $isActive = !in_array($row['status'], ['COMPLETED', 'CANCELLED'], true);
            $rank = null;
            if ($isActive) {
                $roomRank[$rid] = ($roomRank[$rid] ?? 0) + 1;
                $rank = $roomRank[$rid];
            }

            $items[] = [
                'id' => (int) $row['id'],
                'queue_number' => $rank,
                'nomor_perkara' => (string) $row['nomor_perkara'],
                'jenis_perkara' => (string) $row['jenis_perkara'],
                'ruangan_id' => $rid,
                'ruangan_nama' => (string) $row['ruangan_nama'],
                'agenda' => (string) $row['agenda'],
                'pihak_role' => (string) $row['pihak_role'],
                'pihak_nama_label' => (string) $row['pihak_nama_label'],
                'pihak_nama_masked' => (string) $row['pihak_nama_masked'],
                'nik_masked' => (string) $row['nik_masked'],
                'match_score' => (float) $row['match_score'],
                'status' => (string) $row['status'],
                'verification_method' => $row['verification_method'],
                'initial_distance_m' => (int) $row['initial_distance_m'],
                'last_distance_m' => (int) $row['last_distance_m'],
                'last_accuracy_m' => $row['last_accuracy_m'] !== null ? (float) $row['last_accuracy_m'] : null,
                'last_ping_at' => $row['last_ping_at'],
                'gps_anomaly_flag' => (int) $row['gps_anomaly_flag'] === 1,
                'gps_anomaly_reason' => $row['gps_anomaly_reason'],
                'created_at' => (string) $row['created_at'],
                'verified_arrived_at' => $row['verified_arrived_at'],
                'called_at' => $row['called_at'],
                'in_session_at' => $row['in_session_at'],
                'completed_at' => $row['completed_at'],
                'manual_acc_requested_at' => $row['manual_acc_requested_at'] ?? null,
            ];

            if ($isActive && $row['last_lat'] !== null && $row['last_lng'] !== null) {
                $mapPoints[] = [
                    'id' => (int) $row['id'],
                    'nomor_perkara' => (string) $row['nomor_perkara'],
                    'pihak_nama_masked' => (string) $row['pihak_nama_masked'],
                    'ruangan_nama' => (string) $row['ruangan_nama'],
                    'status' => (string) $row['status'],
                    'lat' => (float) $row['last_lat'],
                    'lng' => (float) $row['last_lng'],
                    'distance_m' => (int) $row['last_distance_m'],
                    'gps_anomaly_flag' => (int) $row['gps_anomaly_flag'] === 1,
                ];
            }
        }

        return [
            'ok' => true,
            'sidang_date' => $today,
            'entries' => $items,
            'map_points' => $mapPoints,
        ];
    }

    /**
     * Mengambil seluruh entri hari ini terurut per ruang sidang dan prioritas dinamis mutlak.
     *
     * @return array<int, array<string, mixed>>
     */
    private function orderedAllEntries(string $today): array
    {
        $stmt = $this->pdo->prepare(
            "SELECT id, sidang_date, nomor_perkara, jenis_perkara, ruangan_id, ruangan_nama, agenda,
                    pihak_role, pihak_nama_masked, pihak_nama_label, nik_masked, match_score,
                    status, verification_method, initial_distance_m, last_distance_m,
                    last_lat, last_lng, last_accuracy_m, last_ping_at, gps_anomaly_flag,
                    gps_anomaly_reason, created_at, verified_arrived_at, called_at,
                    in_session_at, skipped_at, completed_at, manual_acc_requested_at
             FROM queue_entries
             WHERE sidang_date = :d
             ORDER BY
                ruangan_id ASC,
                CASE status
                    WHEN 'IN_SESSION' THEN 1
                    WHEN 'ARRIVED_VERIFIED' THEN 2
                    WHEN 'SKIPPED' THEN 3
                    WHEN 'PRE_QUEUE' THEN 4
                    WHEN 'COMPLETED' THEN 5
                    ELSE 6
                END ASC,
                COALESCE(verified_arrived_at, '9999-12-31 23:59:59') ASC,
                COALESCE(skipped_at, '9999-12-31 23:59:59') ASC,
                created_at ASC,
                id ASC"
        );
        $stmt->execute([':d' => $today]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
