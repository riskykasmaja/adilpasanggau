<?php
/**
 * Layanan statistik & ekspor Eviden Zona Integritas (WBK/WBBM) tanpa PII/NIK.
 * Mencatat jumlah pengguna, adopsi PWA, efektivitas waktu tunggu, jarak tempuh, dan metode validasi.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Helpers;
use App\Core\SecurityGuard;
use PDO;

final class ZiMetricsService
{
    public function __construct(
        private readonly PDO $pdo,
        private readonly SecurityGuard $guard,
        private readonly string $driver = 'sqlite'
    ) {
    }

    /**
     * Mencatat kunjungan portal harian secara anonim (hash harian unlinkable sesuai UU PDP).
     */
    public function recordVisit(
        string $visitDate,
        string $pageType,
        bool $isPwaStandalone = false,
        ?string $ip = null,
        ?string $userAgent = null
    ): void {
        $allowedPages = ['litigant', 'display', 'staff'];
        $safePage = in_array($pageType, $allowedPages, true) ? $pageType : 'litigant';
        $visitorHash = $this->guard->dailyVisitorHash($visitDate, $ip, $userAgent);
        $now = Helpers::now();
        $pwaFlag = $isPwaStandalone ? 1 : 0;

        if ($this->driver === 'sqlite') {
            $sql = 'INSERT INTO portal_visits (visit_date, visitor_hash, page_type, is_pwa_standalone, hit_count, first_seen_at, last_seen_at)
                    VALUES (:d, :vh, :pt, :pwa, 1, :now1, :now2)
                    ON CONFLICT(visit_date, visitor_hash, page_type) DO UPDATE SET
                        hit_count = hit_count + 1,
                        is_pwa_standalone = CASE WHEN is_pwa_standalone = 1 THEN 1 ELSE excluded.is_pwa_standalone END,
                        last_seen_at = excluded.last_seen_at';
        } else {
            $sql = 'INSERT INTO portal_visits (visit_date, visitor_hash, page_type, is_pwa_standalone, hit_count, first_seen_at, last_seen_at)
                    VALUES (:d, :vh, :pt, :pwa, 1, :now1, :now2)
                    ON DUPLICATE KEY UPDATE
                        hit_count = hit_count + 1,
                        is_pwa_standalone = IF(is_pwa_standalone = 1, 1, VALUES(is_pwa_standalone)),
                        last_seen_at = VALUES(last_seen_at)';
        }

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            ':d' => $visitDate,
            ':vh' => $visitorHash,
            ':pt' => $safePage,
            ':pwa' => $pwaFlag,
            ':now1' => $now,
            ':now2' => $now,
        ]);
    }

    /**
     * Menyimpan penilaian Survei Kepuasan Layanan (bintang 1-5) untuk 1 sesi antrean pihak.
     * Mencegah duplikasi suara dari sesi yang sama dan tidak menyimpan PII.
     *
     * @return array{ok: bool, code?: string, message: string, rating?: int}
     */
    public function submitSurvey(
        int $queueEntryId,
        string $sidangDate,
        string $ruanganNama,
        int $rating,
        string $comment = ''
    ): array {
        if ($rating < 1 || $rating > 5) {
            return [
                'ok' => false,
                'code' => 'INVALID_RATING',
                'message' => 'Penilaian wajib berupa bintang 1 hingga 5.',
            ];
        }

        $cleanComment = Helpers::substr(trim((string) preg_replace('/\s+/', ' ', $comment)), 0, 400);

        $check = $this->pdo->prepare('SELECT id FROM satisfaction_surveys WHERE queue_entry_id = :eid LIMIT 1');
        $check->execute([':eid' => $queueEntryId]);
        if ($check->fetch(PDO::FETCH_ASSOC) !== false) {
            return [
                'ok' => false,
                'code' => 'ALREADY_SUBMITTED',
                'message' => 'Survei kepuasan untuk sesi sidang ini sudah tercatat. Terima kasih.',
            ];
        }

        $stmt = $this->pdo->prepare(
            'INSERT INTO satisfaction_surveys (sidang_date, queue_entry_id, ruangan_nama, rating, comment, created_at)
             VALUES (:d, :eid, :room, :rating, :comment, :ca)'
        );
        $stmt->execute([
            ':d' => $sidangDate,
            ':eid' => $queueEntryId,
            ':room' => $ruanganNama !== '' ? $ruanganNama : 'Ruang Sidang 1',
            ':rating' => $rating,
            ':comment' => $cleanComment,
            ':ca' => Helpers::now(),
        ]);

        $this->guard->audit('litigant', (string) $queueEntryId, 'SURVEY_SUBMITTED', 'satisfaction_survey', (string) $queueEntryId, [
            'rating' => $rating,
            'has_comment' => $cleanComment !== '',
        ]);

        return [
            'ok' => true,
            'message' => 'Terima kasih atas penilaian Anda untuk peningkatan pelayanan PA Sanggau.',
            'rating' => $rating,
        ];
    }

    /**
     * Menyusun laporan ringkasan, tren harian, ruang sidang, jenis perkara, dan SKM bintang 1-5.
     *
     * @return array<string, mixed>
     */
    public function getReport(string $startDate, string $endDate): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT sidang_date, sipp_perkara_id, jenis_perkara, ruangan_nama, status,
                    verification_method, initial_distance_m, gps_anomaly_flag, is_pwa_standalone,
                    verified_arrived_at, called_at, in_session_at, completed_at
             FROM queue_entries
             WHERE sidang_date BETWEEN :start AND :end
             ORDER BY sidang_date ASC, id ASC'
        );
        $stmt->execute([':start' => $startDate, ':end' => $endDate]);
        $entries = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $visitStmt = $this->pdo->prepare(
            "SELECT visit_date,
                    COUNT(*) AS unique_visits,
                    COALESCE(SUM(hit_count), 0) AS total_hits,
                    COALESCE(SUM(CASE WHEN is_pwa_standalone = 1 THEN 1 ELSE 0 END), 0) AS pwa_users
             FROM portal_visits
             WHERE visit_date BETWEEN :start AND :end AND page_type = 'litigant'
             GROUP BY visit_date"
        );
        $visitStmt->execute([':start' => $startDate, ':end' => $endDate]);
        $visits = $visitStmt->fetchAll(PDO::FETCH_ASSOC);

        $surveyStmt = $this->pdo->prepare(
            'SELECT id, sidang_date, ruangan_nama, rating, comment, created_at
             FROM satisfaction_surveys
             WHERE sidang_date BETWEEN :start AND :end
             ORDER BY id DESC'
        );
        $surveyStmt->execute([':start' => $startDate, ':end' => $endDate]);
        $surveys = $surveyStmt->fetchAll(PDO::FETCH_ASSOC);

        $perkaraSet = [];
        $totalPendaftar = 0;
        $totalHadir = 0;
        $totalSelesai = 0;
        $autoGeoCount = 0;
        $qrCount = 0;
        $manualCount = 0;
        $anomalyCount = 0;
        $distanceSumM = 0;
        $waitMinutesList = [];
        $sessionMinutesList = [];
        $daily = [];
        $byRoom = [];
        $byCaseType = [];

        foreach ($entries as $row) {
            $d = (string) $row['sidang_date'];
            $room = (string) ($row['ruangan_nama'] ?: 'Ruang Sidang 1');
            $caseType = (string) ($row['jenis_perkara'] ?: 'Lainnya');
            $status = (string) $row['status'];
            $method = (string) ($row['verification_method'] ?? '');

            $totalPendaftar++;
            $perkaraSet[(string) $row['sipp_perkara_id']] = true;
            $distanceSumM += (int) $row['initial_distance_m'];
            if ((int) $row['gps_anomaly_flag'] === 1) {
                $anomalyCount++;
            }

            if (!isset($daily[$d])) {
                $daily[$d] = [
                    'tanggal' => $d,
                    'total_pendaftar' => 0,
                    'hadir_terverifikasi' => 0,
                    'selesai_sidang' => 0,
                    'metode_qr_geofence' => 0,
                    'metode_manual_petugas' => 0,
                    'kunjungan_unik' => 0,
                    'pwa_standalone' => 0,
                    'responden_survei' => 0,
                    'rata_rata_bintang' => 0.0,
                ];
            }
            $daily[$d]['total_pendaftar']++;

            if (!isset($byRoom[$room])) {
                $byRoom[$room] = ['ruangan_nama' => $room, 'total_pendaftar' => 0, 'hadir_terverifikasi' => 0, 'selesai_sidang' => 0];
            }
            $byRoom[$room]['total_pendaftar']++;

            $byCaseType[$caseType] = ($byCaseType[$caseType] ?? 0) + 1;

            $isVerified = $row['verified_arrived_at'] !== null
                || in_array($status, ['ARRIVED_VERIFIED', 'IN_SESSION', 'COMPLETED'], true);
            if ($isVerified) {
                $totalHadir++;
                $daily[$d]['hadir_terverifikasi']++;
                $byRoom[$room]['hadir_terverifikasi']++;
            }

            if ($status === 'COMPLETED') {
                $totalSelesai++;
                $daily[$d]['selesai_sidang']++;
                $byRoom[$room]['selesai_sidang']++;
            }

            if ($method === 'auto_geofence') {
                $autoGeoCount++;
                $daily[$d]['metode_qr_geofence']++;
            } elseif ($method === 'qr_geofence') {
                $qrCount++;
                $daily[$d]['metode_qr_geofence']++;
            } elseif ($method === 'manual_staff') {
                $manualCount++;
                $daily[$d]['metode_manual_petugas']++;
            }

            if ($row['verified_arrived_at'] !== null) {
                $startRef = $row['in_session_at'] ?? $row['called_at'];
                if ($startRef !== null) {
                    $diffSec = (int) strtotime((string) $startRef) - (int) strtotime((string) $row['verified_arrived_at']);
                    if ($diffSec >= 0 && $diffSec <= 43200) {
                        $waitMinutesList[] = $diffSec / 60.0;
                    }
                }
            }

            if ($row['in_session_at'] !== null && $row['completed_at'] !== null) {
                $durSec = (int) strtotime((string) $row['completed_at']) - (int) strtotime((string) $row['in_session_at']);
                if ($durSec >= 0 && $durSec <= 28800) {
                    $sessionMinutesList[] = $durSec / 60.0;
                }
            }
        }

        $uniqueVisits = 0;
        $totalPageHits = 0;
        $pwaStandaloneUsers = 0;

        foreach ($visits as $v) {
            $d = (string) $v['visit_date'];
            $uCount = (int) $v['unique_visits'];
            $hCount = (int) $v['total_hits'];
            $pCount = (int) $v['pwa_users'];
            $uniqueVisits += $uCount;
            $totalPageHits += $hCount;
            $pwaStandaloneUsers += $pCount;
            if (!isset($daily[$d])) {
                $daily[$d] = [
                    'tanggal' => $d,
                    'total_pendaftar' => 0,
                    'hadir_terverifikasi' => 0,
                    'selesai_sidang' => 0,
                    'metode_qr_geofence' => 0,
                    'metode_manual_petugas' => 0,
                    'kunjungan_unik' => 0,
                    'pwa_standalone' => 0,
                    'responden_survei' => 0,
                    'rata_rata_bintang' => 0.0,
                ];
            }
            $daily[$d]['kunjungan_unik'] += $uCount;
            $daily[$d]['pwa_standalone'] += $pCount;
        }

        $starDist = ['5' => 0, '4' => 0, '3' => 0, '2' => 0, '1' => 0];
        $surveyTotal = 0;
        $surveyRatingSum = 0;
        $dailyRatingSums = [];
        $surveyFeedback = [];

        foreach ($surveys as $sv) {
            $d = (string) $sv['sidang_date'];
            $r = (int) $sv['rating'];
            if ($r < 1 || $r > 5) {
                continue;
            }
            $surveyTotal++;
            $surveyRatingSum += $r;
            $starDist[(string) $r]++;
            $dailyRatingSums[$d] = ($dailyRatingSums[$d] ?? 0) + $r;

            if (!isset($daily[$d])) {
                $daily[$d] = [
                    'tanggal' => $d,
                    'total_pendaftar' => 0,
                    'hadir_terverifikasi' => 0,
                    'selesai_sidang' => 0,
                    'metode_qr_geofence' => 0,
                    'metode_manual_petugas' => 0,
                    'kunjungan_unik' => 0,
                    'pwa_standalone' => 0,
                    'responden_survei' => 0,
                    'rata_rata_bintang' => 0.0,
                ];
            }
            $daily[$d]['responden_survei']++;

            if (count($surveyFeedback) < 20) {
                $surveyFeedback[] = [
                    'id' => (int) $sv['id'],
                    'tanggal' => $d,
                    'ruangan_nama' => (string) $sv['ruangan_nama'],
                    'rating' => $r,
                    'comment' => (string) $sv['comment'],
                    'created_at' => (string) $sv['created_at'],
                ];
            }
        }

        foreach ($daily as $d => &$dayRow) {
            if ($dayRow['responden_survei'] > 0) {
                $dayRow['rata_rata_bintang'] = round(
                    ($dailyRatingSums[$d] ?? 0) / $dayRow['responden_survei'],
                    2
                );
            }
        }
        unset($dayRow);

        ksort($daily);
        arsort($byCaseType);

        $caseTypesList = [];
        foreach ($byCaseType as $jenis => $jumlah) {
            $caseTypesList[] = ['jenis_perkara' => $jenis, 'jumlah' => $jumlah];
        }

        $avgStar = $surveyTotal > 0 ? round($surveyRatingSum / $surveyTotal, 2) : 0.0;

        return [
            'ok' => true,
            'period' => [
                'start_date' => $startDate,
                'end_date' => $endDate,
            ],
            'summary' => [
                'total_pendaftar' => $totalPendaftar,
                'total_perkara_terlayani' => count($perkaraSet),
                'total_hadir_terverifikasi' => $totalHadir,
                'total_selesai_sidang' => $totalSelesai,
                'tingkat_kehadiran_persen' => $totalPendaftar > 0 ? round(($totalHadir / $totalPendaftar) * 100.0, 1) : 0.0,
                'metode_auto_geofence' => $autoGeoCount,
                'metode_qr_geofence' => $qrCount,
                'metode_manual_petugas' => $manualCount,
                'rata_rata_jarak_km' => $totalPendaftar > 0 ? round(($distanceSumM / $totalPendaftar) / 1000.0, 2) : 0.0,
                'rata_rata_tunggu_menit' => count($waitMinutesList) > 0
                    ? round(array_sum($waitMinutesList) / count($waitMinutesList), 1)
                    : 0.0,
                'rata_rata_durasi_sidang_menit' => count($sessionMinutesList) > 0
                    ? round(array_sum($sessionMinutesList) / count($sessionMinutesList), 1)
                    : 0.0,
                'kunjungan_unik' => $uniqueVisits,
                'total_akses_halaman' => $totalPageHits,
                'pengguna_pwa_standalone' => $pwaStandaloneUsers,
                'anomali_gps_terdeteksi' => $anomalyCount,
                'total_responden_survei' => $surveyTotal,
                'rata_rata_bintang' => $avgStar,
                'indeks_kepuasan_persen' => $surveyTotal > 0 ? round(($avgStar / 5.0) * 100.0, 1) : 0.0,
                'distribusi_bintang' => $starDist,
            ],
            'daily' => array_values($daily),
            'by_room' => array_values($byRoom),
            'by_case_type' => $caseTypesList,
            'survey_feedback' => $surveyFeedback,
        ];
    }

    /**
     * Menghasilkan berkas CSV Eviden Zona Integritas tanpa PII/NIK siap unggah dokumen ZI.
     */
    public function exportCsv(string $startDate, string $endDate): string
    {
        $report = $this->getReport($startDate, $endDate);
        $lines = [
            'Tanggal,Total Pendaftar,Hadir Terverifikasi,Selesai Sidang,Validasi QR+Geofence,Validasi Manual Petugas,Pengunjung Unik Portal,Pengguna PWA Terpasang,Responden Survei,Rata-rata Bintang (1-5)',
        ];

        foreach ($report['daily'] as $day) {
            $lines[] = sprintf(
                '%s,%d,%d,%d,%d,%d,%d,%d,%d,%.2f',
                $day['tanggal'],
                $day['total_pendaftar'],
                $day['hadir_terverifikasi'],
                $day['selesai_sidang'],
                $day['metode_qr_geofence'],
                $day['metode_manual_petugas'],
                $day['kunjungan_unik'],
                $day['pwa_standalone'],
                $day['responden_survei'],
                $day['rata_rata_bintang']
            );
        }

        $s = $report['summary'];
        $lines[] = '';
        $lines[] = 'Ringkasan Periode,' . $startDate . ' s.d. ' . $endDate;
        $lines[] = 'Total Pendaftar Antrean,' . $s['total_pendaftar'];
        $lines[] = 'Total Perkara Terlayani,' . $s['total_perkara_terlayani'];
        $lines[] = 'Tingkat Kehadiran (%),' . $s['tingkat_kehadiran_persen'];
        $lines[] = 'Rata-rata Jarak Pendaftar (km),' . $s['rata_rata_jarak_km'];
        $lines[] = 'Rata-rata Waktu Tunggu di Pengadilan (menit),' . $s['rata_rata_tunggu_menit'];
        $lines[] = 'Total Pengunjung Unik Portal,' . $s['kunjungan_unik'];
        $lines[] = 'Pengguna PWA Terpasang (Standalone),' . $s['pengguna_pwa_standalone'];
        $lines[] = 'Total Responden Survei Kepuasan,' . $s['total_responden_survei'];
        $lines[] = 'Rata-rata Bintang Kepuasan (1-5),' . $s['rata_rata_bintang'];
        $lines[] = 'Indeks Kepuasan Layanan (%),' . $s['indeks_kepuasan_persen'];

        return implode("\r\n", $lines) . "\r\n";
    }
}
