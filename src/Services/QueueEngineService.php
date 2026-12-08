<?php
/**
 * Mesin antrean sidang dinamis: pendaftaran pra-antrean GPS, pembaruan lokasi,
 * validasi kehadiran Hybrid (Geofence+QR / Manual Petugas), dan penggeseran prioritas mutlak.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Helpers;
use App\Core\SecurityGuard;
use InvalidArgumentException;
use PDO;
use Throwable;

final class QueueEngineService
{
    private readonly QueueBoardPresenter $presenter;

    /**
     * @param array<string, mixed> $config
     */
    public function __construct(
        private readonly PDO $pdo,
        private readonly SecurityGuard $guard,
        private readonly SippScheduleRepository $sippRepo,
        private readonly IdentityMatcher $matcher,
        private readonly GeoFenceService $geoFence,
        private readonly DynamicQrService $qrService,
        private readonly array $config
    ) {
        $satker = (string) ($this->config['app']['satker'] ?? 'Pengadilan Agama Sanggau');
        $this->presenter = new QueueBoardPresenter($this->pdo, $this->qrService, $satker);
    }

    /**
     * Mendaftarkan pihak ke pra-antrean berdasarkan Nama + NIK (kecocokan >= 80% di SIPP) dan GPS awal.
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function registerPreQueue(array $input, ?string $sidangDate = null, ?string $nowStr = null): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        $now = $nowStr ?? Helpers::now($tz);

        $this->lazyPurgePreviousDaysGps($today, $now);

        $nama = trim((string) ($input['nama'] ?? ''));
        $nik = trim((string) ($input['nik'] ?? ''));
        $lat = isset($input['lat']) ? (float) $input['lat'] : null;
        $lng = isset($input['lng']) ? (float) $input['lng'] : null;
        $accuracyM = isset($input['accuracy_m']) ? (float) $input['accuracy_m'] : 0.0;
        $isPwa = !empty($input['is_pwa_standalone']) ? 1 : 0;

        if ($lat === null || $lng === null || $accuracyM <= 0.0) {
            return [
                'ok' => false,
                'code' => 'GPS_REQUIRED',
                'message' => 'Akses lokasi GPS dan nilai akurasi wajib tersedia untuk memulai antrean.',
            ];
        }

        try {
            $geo = $this->geoFence->evaluate($lat, $lng, $accuracyM);
        } catch (InvalidArgumentException $e) {
            return [
                'ok' => false,
                'code' => 'INVALID_GPS',
                'message' => $e->getMessage(),
            ];
        }

        $candidates = $this->sippRepo->getTodayLitigantSchedules($today);
        $match = $this->matcher->findBestMatch($nama, $nik, $candidates);
        if (!$match['matched'] || !is_array($match['candidate'])) {
            $this->guard->audit('litigant', 'unverified', 'PRE_QUEUE_REJECTED', 'sipp_lookup', $today, [
                'reason' => $match['reason'],
                'distance_m' => $geo['distance_m'],
            ]);
            return [
                'ok' => false,
                'code' => 'IDENTITY_NOT_MATCHED',
                'message' => $match['reason'],
            ];
        }

        $cand = $match['candidate'];
        $cleanNik = Helpers::normalizeNik($nik);
        $nikHash = $this->guard->hmac($cleanNik, 'pihak_nik');
        $nikMasked = Helpers::maskNik($cleanNik);
        $tokenPair = $this->guard->issueLitigantToken();
        $autoCheckIn = $geo['inside_geofence'] && $geo['accuracy_ok'];

        $this->pdo->beginTransaction();
        try {
            $existingStmt = $this->pdo->prepare(
                'SELECT id, status, last_lat, last_lng, last_ping_at, gps_anomaly_flag
                 FROM queue_entries
                 WHERE sidang_date = :d AND sipp_jadwal_id = :jid AND pihak_role = :role AND nik_hash = :nh'
            );
            $existingStmt->execute([
                ':d' => $today,
                ':jid' => (int) $cand['sipp_jadwal_id'],
                ':role' => (string) $cand['pihak_role'],
                ':nh' => $nikHash,
            ]);
            $existing = $existingStmt->fetch(PDO::FETCH_ASSOC);

            if (is_array($existing)) {
                $existingStatus = (string) $existing['status'];
                if ($existingStatus === 'CANCELLED') {
                    $this->pdo->rollBack();
                    return [
                        'ok' => false,
                        'code' => 'ENTRY_CANCELLED',
                        'message' => 'Sesi antrean untuk jadwal sidang ini telah dibatalkan. Silakan hubungi petugas sidang.',
                    ];
                }
                $entryId = (int) $existing['id'];
                $canPromoteExisting = $autoCheckIn
                    && $existingStatus === 'PRE_QUEUE'
                    && (int) $existing['gps_anomaly_flag'] === 0;
                $upd = $this->pdo->prepare(
                    'UPDATE queue_entries
                     SET session_token_hash = :sth,
                         status = CASE WHEN :promote = 1 THEN \'ARRIVED_VERIFIED\' ELSE status END,
                         verification_method = CASE WHEN :promote2 = 1 THEN \'auto_geofence\' ELSE verification_method END,
                         verified_arrived_at = CASE WHEN :promote3 = 1 THEN COALESCE(verified_arrived_at, :arrived_at) ELSE verified_arrived_at END,
                         last_distance_m = :dist,
                         last_lat = :lat,
                         last_lng = :lng,
                         last_accuracy_m = :acc,
                         last_ping_at = :ping,
                         is_pwa_standalone = CASE WHEN is_pwa_standalone = 1 THEN 1 ELSE :pwa END
                     WHERE id = :id'
                );
                $upd->execute([
                    ':sth' => $tokenPair['hash'],
                    ':promote' => $canPromoteExisting ? 1 : 0,
                    ':promote2' => $canPromoteExisting ? 1 : 0,
                    ':promote3' => $canPromoteExisting ? 1 : 0,
                    ':arrived_at' => $now,
                    ':dist' => $geo['distance_m'],
                    ':lat' => $lat,
                    ':lng' => $lng,
                    ':acc' => $accuracyM,
                    ':ping' => $now,
                    ':pwa' => $isPwa,
                    ':id' => $entryId,
                ]);
                $autoCheckIn = $canPromoteExisting;
            } else {
                $fullName = (string) $cand['pihak_nama'];
                $initialStatus = $autoCheckIn ? 'ARRIVED_VERIFIED' : 'PRE_QUEUE';
                $initialMethod = $autoCheckIn ? 'auto_geofence' : null;
                $initialArrivedAt = $autoCheckIn ? $now : null;

                $ins = $this->pdo->prepare(
                    'INSERT INTO queue_entries (
                        sidang_date, sipp_jadwal_id, sipp_perkara_id, nomor_perkara, jenis_perkara,
                        ruangan_id, ruangan_nama, agenda, pihak_role, pihak_nama_masked, pihak_nama_label,
                        nik_hash, nik_masked, match_score, session_token_hash, status, verification_method,
                        initial_distance_m, last_distance_m, last_lat, last_lng, last_accuracy_m,
                        last_ping_at, is_pwa_standalone, created_at, verified_arrived_at
                    ) VALUES (
                        :sidang_date, :jadwal_id, :perkara_id, :nomor_perkara, :jenis_perkara,
                        :ruangan_id, :ruangan_nama, :agenda, :pihak_role, :nama_masked, :nama_label,
                        :nik_hash, :nik_masked, :match_score, :session_hash, :status, :ver_method,
                        :init_dist, :last_dist, :lat, :lng, :acc,
                        :ping_at, :is_pwa, :created_at, :arrived_at
                    )'
                );
                $ins->execute([
                    ':sidang_date' => $today,
                    ':jadwal_id' => (int) $cand['sipp_jadwal_id'],
                    ':perkara_id' => (int) $cand['sipp_perkara_id'],
                    ':nomor_perkara' => (string) $cand['nomor_perkara'],
                    ':jenis_perkara' => (string) ($cand['jenis_perkara'] ?? ''),
                    ':ruangan_id' => (int) ($cand['ruangan_id'] ?? 1),
                    ':ruangan_nama' => (string) ($cand['ruangan_nama'] ?? 'Ruang Sidang 1'),
                    ':agenda' => (string) ($cand['agenda'] ?? ''),
                    ':pihak_role' => (string) $cand['pihak_role'],
                    ':nama_masked' => Helpers::maskPublicName($fullName),
                    ':nama_label' => $fullName,
                    ':nik_hash' => $nikHash,
                    ':nik_masked' => $nikMasked,
                    ':match_score' => $match['score'],
                    ':session_hash' => $tokenPair['hash'],
                    ':status' => $initialStatus,
                    ':ver_method' => $initialMethod,
                    ':init_dist' => $geo['distance_m'],
                    ':last_dist' => $geo['distance_m'],
                    ':lat' => $lat,
                    ':lng' => $lng,
                    ':acc' => $accuracyM,
                    ':ping_at' => $now,
                    ':is_pwa' => $isPwa,
                    ':created_at' => $now,
                    ':arrived_at' => $initialArrivedAt,
                ]);
                $entryId = (int) $this->pdo->lastInsertId();
            }

            $this->insertPing($entryId, $today, $lat, $lng, $accuracyM, $geo['distance_m'], null, 0, $now);
            $this->guard->audit(
                'litigant',
                (string) $entryId,
                $autoCheckIn ? 'ARRIVAL_AUTO_GEOFENCE' : 'PRE_QUEUE_REGISTERED',
                'queue_entry',
                (string) $entryId,
                [
                    'match_score' => $match['score'],
                    'distance_m' => $geo['distance_m'],
                    'ruangan_id' => (int) ($cand['ruangan_id'] ?? 1),
                    'auto_checked_in' => $autoCheckIn,
                ]
            );
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        $statusRes = $this->getLitigantStatus($tokenPair['hash'], $today);
        $statusRes['session_token'] = $tokenPair['raw'];
        $statusRes['session_token_hash'] = $tokenPair['hash'];
        $statusRes['auto_checked_in'] = $autoCheckIn;
        return $statusRes;
    }

    /**
     * Memperbarui lokasi GPS pihak selama perjalanan sekaligus mengecek anomali kecepatan.
     *
     * @return array<string, mixed>
     */
    public function updateLocation(
        string $tokenHash,
        float $lat,
        float $lng,
        float $accuracyM,
        ?string $sidangDate = null,
        ?string $nowStr = null
    ): array {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        $now = $nowStr ?? Helpers::now($tz);

        $entry = $this->findByTokenHash($tokenHash, $today);
        if ($entry === null) {
            return ['ok' => false, 'code' => 'SESSION_NOT_FOUND', 'message' => 'Sesi antrean hari ini tidak ditemukan.'];
        }

        try {
            $geo = $this->geoFence->evaluate($lat, $lng, $accuracyM);
        } catch (InvalidArgumentException $e) {
            return ['ok' => false, 'code' => 'INVALID_GPS', 'message' => $e->getMessage()];
        }

        $speedKmh = null;
        $anomalyFlag = (int) $entry['gps_anomaly_flag'];
        $anomalyReason = $entry['gps_anomaly_reason'] !== null ? (string) $entry['gps_anomaly_reason'] : null;

        if ($entry['last_lat'] !== null && $entry['last_lng'] !== null && $entry['last_ping_at'] !== null) {
            $elapsed = (int) strtotime($now) - (int) strtotime((string) $entry['last_ping_at']);
            if ($elapsed >= 0) {
                $speedCheck = $this->geoFence->checkMovementSpeed(
                    (float) $entry['last_lat'],
                    (float) $entry['last_lng'],
                    $lat,
                    $lng,
                    max(1, $elapsed)
                );
                $speedKmh = $speedCheck['speed_kmh'];
                if ($speedCheck['anomaly']) {
                    $anomalyFlag = 1;
                    $anomalyReason = $speedCheck['reason'];
                }
            }
        }

        $canAutoCheckIn = (string) $entry['status'] === 'PRE_QUEUE'
            && $geo['inside_geofence']
            && $geo['accuracy_ok']
            && $anomalyFlag === 0;

        $this->pdo->beginTransaction();
        try {
            $upd = $this->pdo->prepare(
                'UPDATE queue_entries
                 SET status = CASE WHEN :auto_ci = 1 THEN \'ARRIVED_VERIFIED\' ELSE status END,
                     verification_method = CASE WHEN :auto_ci2 = 1 THEN \'auto_geofence\' ELSE verification_method END,
                     verified_arrived_at = CASE WHEN :auto_ci3 = 1 THEN COALESCE(verified_arrived_at, :arrived_at) ELSE verified_arrived_at END,
                     last_distance_m = :dist,
                     last_lat = :lat,
                     last_lng = :lng,
                     last_accuracy_m = :acc,
                     last_ping_at = :ping,
                     gps_anomaly_flag = :af,
                     gps_anomaly_reason = :ar
                 WHERE id = :id'
            );
            $upd->execute([
                ':auto_ci' => $canAutoCheckIn ? 1 : 0,
                ':auto_ci2' => $canAutoCheckIn ? 1 : 0,
                ':auto_ci3' => $canAutoCheckIn ? 1 : 0,
                ':arrived_at' => $now,
                ':dist' => $geo['distance_m'],
                ':lat' => $lat,
                ':lng' => $lng,
                ':acc' => $accuracyM,
                ':ping' => $now,
                ':af' => $anomalyFlag,
                ':ar' => $anomalyReason,
                ':id' => (int) $entry['id'],
            ]);

            $this->insertPing((int) $entry['id'], $today, $lat, $lng, $accuracyM, $geo['distance_m'], $speedKmh, $anomalyFlag, $now);
            if ($canAutoCheckIn) {
                $this->guard->audit('litigant', (string) $entry['id'], 'ARRIVAL_AUTO_GEOFENCE', 'queue_entry', (string) $entry['id'], [
                    'distance_m' => $geo['distance_m'],
                    'accuracy_m' => $accuracyM,
                ]);
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        $res = $this->getLitigantStatus($tokenHash, $today);
        $res['geofence'] = $geo;
        $res['auto_checked_in'] = $canAutoCheckIn;
        if ((string) $entry['status'] === 'PRE_QUEUE' && $geo['inside_geofence'] && $anomalyFlag === 1) {
            $res['auto_checkin_blocked_reason'] = 'Anomali perpindahan GPS terdeteksi. Silakan check-in fisik melalui QR Dinamis ruang tunggu atau petugas sidang.';
        }
        return $res;
    }

    /**
     * Mengesahkan kedatangan pihak di pengadilan menggunakan Hybrid Geofence GPS + QR Dinamis TOTP.
     * Pihak yang sah tiba mutlak bergeser di atas seluruh pihak yang masih PRE_QUEUE/OTW.
     *
     * @return array<string, mixed>
     */
    public function verifyArrivalByQr(
        string $tokenHash,
        float $lat,
        float $lng,
        float $accuracyM,
        string $qrCode,
        ?string $sidangDate = null,
        ?string $nowStr = null,
        ?int $nowTs = null
    ): array {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        $now = $nowStr ?? Helpers::now($tz);

        $entry = $this->findByTokenHash($tokenHash, $today);
        if ($entry === null) {
            return ['ok' => false, 'code' => 'SESSION_NOT_FOUND', 'message' => 'Sesi antrean hari ini tidak ditemukan.'];
        }

        if ((string) $entry['status'] === 'CANCELLED') {
            return ['ok' => false, 'code' => 'ENTRY_CANCELLED', 'message' => 'Antrean ini telah dibatalkan oleh petugas.'];
        }
        if (in_array((string) $entry['status'], ['ARRIVED_VERIFIED', 'IN_SESSION', 'COMPLETED'], true)) {
            return $this->getLitigantStatus($tokenHash, $today);
        }

        if (!$this->qrService->verify($qrCode, $nowTs)) {
            $this->guard->audit('litigant', (string) $entry['id'], 'QR_CHECKIN_FAILED', 'queue_entry', (string) $entry['id'], [
                'reason' => 'QR dinamis tidak valid atau sudah kadaluarsa',
            ]);
            return [
                'ok' => false,
                'code' => 'INVALID_QR',
                'message' => 'Kode QR ruang tunggu tidak valid atau sudah berganti. Silakan pindai ulang QR di layar ruang tunggu.',
            ];
        }

        try {
            $geo = $this->geoFence->evaluate($lat, $lng, $accuracyM);
        } catch (InvalidArgumentException $e) {
            return ['ok' => false, 'code' => 'INVALID_GPS', 'message' => $e->getMessage()];
        }

        if (!$geo['inside_geofence']) {
            return [
                'ok' => false,
                'code' => 'OUTSIDE_GEOFENCE',
                'message' => sprintf(
                    'Lokasi Anda masih %d meter dari Pengadilan Agama (maksimal %d meter untuk check-in).',
                    $geo['distance_m'],
                    $geo['radius_m']
                ),
            ];
        }

        if (!$geo['accuracy_ok']) {
            return [
                'ok' => false,
                'code' => 'LOW_GPS_ACCURACY',
                'message' => sprintf(
                    'Akurasi GPS belum memadai (%.0f m, maksimal %d m). Mohon tunggu sinyal GPS stabil atau melapor ke petugas.',
                    $accuracyM,
                    $geo['max_accuracy_m']
                ),
            ];
        }

        $this->pdo->beginTransaction();
        try {
            $upd = $this->pdo->prepare(
                'UPDATE queue_entries
                 SET status = :status,
                     verification_method = :method,
                     verified_arrived_at = :arrived_at,
                     last_distance_m = :dist,
                     last_lat = :lat,
                     last_lng = :lng,
                     last_accuracy_m = :acc,
                     last_ping_at = :ping
                 WHERE id = :id'
            );
            $upd->execute([
                ':status' => 'ARRIVED_VERIFIED',
                ':method' => 'qr_geofence',
                ':arrived_at' => $now,
                ':dist' => $geo['distance_m'],
                ':lat' => $lat,
                ':lng' => $lng,
                ':acc' => $accuracyM,
                ':ping' => $now,
                ':id' => (int) $entry['id'],
            ]);

            $this->insertPing((int) $entry['id'], $today, $lat, $lng, $accuracyM, $geo['distance_m'], null, 0, $now);
            $this->guard->audit('litigant', (string) $entry['id'], 'ARRIVAL_VERIFIED_QR', 'queue_entry', (string) $entry['id'], [
                'distance_m' => $geo['distance_m'],
                'accuracy_m' => $accuracyM,
            ]);
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return $this->getLitigantStatus($tokenHash, $today);
    }

    /**
     * Mengembalikan status antrean live milik pihak (termasuk nomor urut dinamis terbaru di ruang sidangnya).
     *
     * @return array<string, mixed>
     */
    public function getLitigantStatus(string $tokenHash, ?string $sidangDate = null): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);

        $entry = $this->findByTokenHash($tokenHash, $today);
        if ($entry === null) {
            return ['ok' => false, 'code' => 'SESSION_NOT_FOUND', 'message' => 'Belum ada sesi antrean aktif hari ini.'];
        }

        $roomEntries = $this->presenter->orderedRoomEntries($today, (int) $entry['ruangan_id']);
        $queueNumber = null;
        $arrivedAhead = 0;
        $totalActive = 0;

        foreach ($roomEntries as $item) {
            if (in_array($item['status'], ['COMPLETED', 'CANCELLED'], true)) {
                continue;
            }
            $totalActive++;
            if ((int) $item['id'] === (int) $entry['id']) {
                $queueNumber = $totalActive;
            } elseif ($queueNumber === null && in_array($item['status'], ['IN_SESSION', 'ARRIVED_VERIFIED'], true)) {
                $arrivedAhead++;
            }
        }

        $radiusM = (int) ($this->config['defaults']['court_radius_meters'] ?? 150);

        $surveyStmt = $this->pdo->prepare(
            'SELECT rating FROM satisfaction_surveys WHERE queue_entry_id = :eid LIMIT 1'
        );
        $surveyStmt->execute([':eid' => (int) $entry['id']]);
        $surveyRow = $surveyStmt->fetch(PDO::FETCH_ASSOC);
        $surveyRating = is_array($surveyRow) ? (int) $surveyRow['rating'] : null;

        return [
            'ok' => true,
            'entry' => [
                'id' => (int) $entry['id'],
                'sidang_date' => (string) $entry['sidang_date'],
                'nomor_perkara' => (string) $entry['nomor_perkara'],
                'jenis_perkara' => (string) $entry['jenis_perkara'],
                'ruangan_id' => (int) $entry['ruangan_id'],
                'ruangan_nama' => (string) $entry['ruangan_nama'],
                'agenda' => (string) $entry['agenda'],
                'pihak_role' => (string) $entry['pihak_role'],
                'pihak_nama_masked' => (string) $entry['pihak_nama_masked'],
                'nik_masked' => (string) $entry['nik_masked'],
                'match_score' => (float) $entry['match_score'],
                'status' => (string) $entry['status'],
                'verification_method' => $entry['verification_method'],
                'queue_number' => $queueNumber,
                'arrived_ahead_count' => $arrivedAhead,
                'total_room_active' => $totalActive,
                'last_distance_m' => (int) $entry['last_distance_m'],
                'inside_geofence' => ((int) $entry['last_distance_m']) <= $radiusM,
                'last_ping_at' => $entry['last_ping_at'],
                'verified_arrived_at' => $entry['verified_arrived_at'],
                'called_at' => $entry['called_at'],
                'created_at' => (string) $entry['created_at'],
                'manual_acc_requested_at' => $entry['manual_acc_requested_at'] ?? null,
                'survey_rating' => $surveyRating,
            ],
        ];
    }

    /**
     * Mencatat permintaan ACC kehadiran manual dari pihak kepada petugas sidang.
     *
     * @return array<string, mixed>
     */
    public function requestStaffAcc(string $tokenHash, ?string $sidangDate = null, ?string $nowStr = null): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        $now = $nowStr ?? Helpers::now($tz);

        $entry = $this->findByTokenHash($tokenHash, $today);
        if ($entry === null) {
            return ['ok' => false, 'code' => 'SESSION_NOT_FOUND', 'message' => 'Sesi antrean hari ini tidak ditemukan.'];
        }
        if ((string) $entry['status'] === 'CANCELLED') {
            return ['ok' => false, 'code' => 'ENTRY_CANCELLED', 'message' => 'Antrean ini telah dibatalkan oleh petugas.'];
        }
        if ((string) $entry['status'] !== 'PRE_QUEUE') {
            return $this->getLitigantStatus($tokenHash, $today);
        }

        $upd = $this->pdo->prepare(
            'UPDATE queue_entries SET manual_acc_requested_at = COALESCE(manual_acc_requested_at, :now) WHERE id = :id'
        );
        $upd->execute([':now' => $now, ':id' => (int) $entry['id']]);
        $this->guard->audit('litigant', (string) $entry['id'], 'STAFF_ACC_REQUESTED', 'queue_entry', (string) $entry['id'], [
            'distance_m' => (int) $entry['last_distance_m'],
        ]);

        return $this->getLitigantStatus($tokenHash, $today);
    }

    /**
     * Mengembalikan papan antrean publik untuk layar TV ruang tunggu (`/display`) tanpa PII/koordinat GPS.
     *
     * @return array<string, mixed>
     */
    public function getDisplayBoard(?string $sidangDate = null, ?int $nowTs = null): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        return $this->presenter->buildDisplayBoard($today, $nowTs);
    }

    /**
     * Mengembalikan papan kontrol lengkap khusus petugas sidang terotentikasi.
     *
     * @return array<string, mixed>
     */
    public function getStaffBoard(?string $sidangDate = null): array
    {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        return $this->presenter->buildStaffBoard($today);
    }

    /**
     * Transisi status antrean oleh petugas sidang (konfirmasi hadir manual, panggil, mulai sidang, tunda, selesai).
     *
     * @return array<string, mixed>
     */
    public function staffTransition(
        int $entryId,
        string $action,
        string $staffUsername,
        ?string $sidangDate = null,
        ?string $nowStr = null
    ): array {
        $tz = (string) ($this->config['app']['timezone'] ?? 'Asia/Jakarta');
        $today = $sidangDate ?? Helpers::today($tz);
        $now = $nowStr ?? Helpers::now($tz);

        $stmt = $this->pdo->prepare(
            'SELECT id, status, verified_arrived_at, called_at, ruangan_id
             FROM queue_entries
             WHERE id = :id AND sidang_date = :d'
        );
        $stmt->execute([':id' => $entryId, ':d' => $today]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!is_array($row)) {
            return ['ok' => false, 'code' => 'NOT_FOUND', 'message' => 'Entri antrean tidak ditemukan.'];
        }

        $actionUpper = strtoupper(trim($action));
        $sql = '';
        $params = [':id' => $entryId];

        switch ($actionUpper) {
            case 'VERIFY_ARRIVAL':
                $sql = "UPDATE queue_entries
                        SET status = 'ARRIVED_VERIFIED',
                            verification_method = COALESCE(verification_method, 'manual_staff'),
                            verified_arrived_at = COALESCE(verified_arrived_at, :now)
                        WHERE id = :id";
                $params[':now'] = $now;
                break;

            case 'CALL':
                $sql = "UPDATE queue_entries
                        SET called_at = :now,
                            status = CASE WHEN status = 'PRE_QUEUE' THEN 'ARRIVED_VERIFIED' ELSE status END,
                            verification_method = COALESCE(verification_method, 'manual_staff'),
                            verified_arrived_at = COALESCE(verified_arrived_at, :now2)
                        WHERE id = :id";
                $params[':now'] = $now;
                $params[':now2'] = $now;
                break;

            case 'START_SESSION':
                $sql = "UPDATE queue_entries
                        SET status = 'IN_SESSION',
                            verification_method = COALESCE(verification_method, 'manual_staff'),
                            verified_arrived_at = COALESCE(verified_arrived_at, :now1),
                            called_at = COALESCE(called_at, :now2),
                            in_session_at = :now3
                        WHERE id = :id";
                $params[':now1'] = $now;
                $params[':now2'] = $now;
                $params[':now3'] = $now;
                break;

            case 'SKIP':
                $sql = "UPDATE queue_entries SET status = 'SKIPPED', skipped_at = :now WHERE id = :id";
                $params[':now'] = $now;
                break;

            case 'COMPLETE':
                $sql = "UPDATE queue_entries SET status = 'COMPLETED', completed_at = :now WHERE id = :id";
                $params[':now'] = $now;
                break;

            case 'CANCEL':
                $sql = "UPDATE queue_entries SET status = 'CANCELLED' WHERE id = :id";
                break;

            default:
                return ['ok' => false, 'code' => 'INVALID_ACTION', 'message' => 'Aksi transisi antrean tidak dikenal.'];
        }

        $this->pdo->beginTransaction();
        try {
            $upd = $this->pdo->prepare($sql);
            $upd->execute($params);
            $this->guard->audit('staff', $staffUsername, 'STAFF_' . $actionUpper, 'queue_entry', (string) $entryId, [
                'previous_status' => (string) $row['status'],
                'ruangan_id' => (int) $row['ruangan_id'],
            ]);
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        return ['ok' => true, 'entry_id' => $entryId, 'action' => $actionUpper];
    }

    /**
     * Pembersihan malas koordinat GPS hari sebelumnya (UU PDP) apabila cron belum sempat dieksekusi.
     */
    public function lazyPurgePreviousDaysGps(string $today, string $now): void
    {
        $del = $this->pdo->prepare('DELETE FROM location_pings WHERE sidang_date < :today');
        $del->execute([':today' => $today]);

        $upd = $this->pdo->prepare(
            'UPDATE queue_entries
             SET last_lat = NULL, last_lng = NULL, last_accuracy_m = NULL, gps_purged_at = :now
             WHERE sidang_date < :today AND (last_lat IS NOT NULL OR last_lng IS NOT NULL)'
        );
        $upd->execute([':now' => $now, ':today' => $today]);
    }

    /**
     * Mengambil entri berdasarkan hash token sesi harian pihak.
     *
     * @return array<string, mixed>|null
     */
    private function findByTokenHash(string $tokenHash, string $today): ?array
    {
        $stmt = $this->pdo->prepare(
            'SELECT id, sidang_date, sipp_jadwal_id, sipp_perkara_id, nomor_perkara, jenis_perkara,
                    ruangan_id, ruangan_nama, agenda, pihak_role, pihak_nama_masked, nik_masked,
                    match_score, status, verification_method, initial_distance_m, last_distance_m,
                    last_lat, last_lng, last_accuracy_m, last_ping_at, gps_anomaly_flag,
                    gps_anomaly_reason, created_at, verified_arrived_at, called_at, in_session_at,
                    manual_acc_requested_at
             FROM queue_entries
             WHERE session_token_hash = :sth AND sidang_date = :d
             LIMIT 1'
        );
        $stmt->execute([':sth' => $tokenHash, ':d' => $today]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return is_array($row) ? $row : null;
    }

    private function insertPing(
        int $entryId,
        string $today,
        float $lat,
        float $lng,
        float $accuracyM,
        int $distanceM,
        ?float $speedKmh,
        int $anomalyFlag,
        string $now
    ): void {
        $stmt = $this->pdo->prepare(
            'INSERT INTO location_pings (queue_entry_id, sidang_date, lat, lng, accuracy_m, distance_m, speed_kmh, anomaly_flag, recorded_at)
             VALUES (:eid, :d, :lat, :lng, :acc, :dist, :spd, :af, :rec)'
        );
        $stmt->execute([
            ':eid' => $entryId,
            ':d' => $today,
            ':lat' => $lat,
            ':lng' => $lng,
            ':acc' => $accuracyM,
            ':dist' => $distanceM,
            ':spd' => $speedKmh,
            ':af' => $anomalyFlag,
            ':rec' => $now,
        ]);
    }
}
