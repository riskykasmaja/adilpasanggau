<?php
/**
 * Integration test penggeseran antrean dinamis mutlak, kepatuhan UU PDP, dan eviden Zona Integritas.
 */
declare(strict_types=1);

use App\Core\Database;
use App\Core\SecurityGuard;
use App\Services\ConnectionHealthService;
use App\Services\DynamicQrService;
use App\Services\GeoFenceService;
use App\Services\IdentityMatcher;
use App\Services\QueueEngineService;
use App\Services\SippScheduleRepository;
use App\Services\ZiMetricsService;

return [
    'QueueEngine: pihak B tiba duluan mutlak bergeser ke #1 dan pihak A turun' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $config['sipp']['mode'] = 'mock';

        $db = new Database($config);
        $pdo = $db->appPdo();
        $guard = new SecurityGuard($pdo, 'kunci-uji-integrasi-2026', 'sqlite');
        $sipp = new SippScheduleRepository($db, $config);
        $matcher = new IdentityMatcher(0.80);
        $geo = new GeoFenceService(0.130680, 110.587740, 150, 120);
        $qr = new DynamicQrService('qr-secret-test-2026', 45);
        $engine = new QueueEngineService($pdo, $guard, $sipp, $matcher, $geo, $qr, $config);

        $today = '2026-12-08';

        // 1. Pihak A mendaftar pra-antrean pukul 06:30 dari jarak ~9 km.
        $regA = $engine->registerPreQueue([
            'nama' => 'Siti Aminah',
            'nik' => '6103014502910001',
            'lat' => 0.210000,
            'lng' => 110.587740,
            'accuracy_m' => 25.0,
            'is_pwa_standalone' => true,
        ], $today, '2026-12-08 06:30:00');
        TestAssert::isTrue($regA['ok'], 'Pihak A harus berhasil mendaftar.');
        TestAssert::same(1, $regA['entry']['queue_number'], 'Awalnya Pihak A di urutan #1.');

        // 2. Pihak B mendaftar pra-antrean pukul 07:00 dari jarak ~2 km (ruang sidang sama: Ruang Sidang 1).
        $regB = $engine->registerPreQueue([
            'nama' => 'Rahmat Hidayat',
            'nik' => '6103011808890002',
            'lat' => 0.148000,
            'lng' => 110.587740,
            'accuracy_m' => 20.0,
            'is_pwa_standalone' => false,
        ], $today, '2026-12-08 07:00:00');
        TestAssert::isTrue($regB['ok'], 'Pihak B harus berhasil mendaftar.');
        TestAssert::same(2, $regB['entry']['queue_number'], 'Awalnya Pihak B di urutan #2.');

        // 3. Pihak B sampai di PA Sanggau pukul 07:35 dan check-in menggunakan GPS + QR Dinamis sah.
        $nowTs = strtotime('2026-12-08 07:35:00');
        $qrPayload = $qr->generate($nowTs);
        $checkInB = $engine->verifyArrivalByQr(
            $regB['session_token_hash'],
            0.130700,
            110.587750,
            12.0,
            $qrPayload['code'],
            $today,
            '2026-12-08 07:35:00',
            $nowTs
        );
        TestAssert::isTrue($checkInB['ok'], 'Check-in QR+Geofence Pihak B harus sah.');
        TestAssert::same('ARRIVED_VERIFIED', $checkInB['entry']['status']);
        TestAssert::same(1, $checkInB['entry']['queue_number'], 'Pihak B wajib mutlak naik ke urutan #1.');

        // 4. Cek urutan Pihak A: harus turun menjadi #2 karena masih PRE_QUEUE.
        $statusA = $engine->getLitigantStatus($regA['session_token_hash'], $today);
        TestAssert::same(2, $statusA['entry']['queue_number'], 'Pihak A wajib turun ke urutan #2.');

        // 5. Pastikan tidak ada NIK plaintext tersimpan di database (kepatuhan UU PDP).
        $rawNikCheck = (int) $pdo->query(
            "SELECT COUNT(*) FROM queue_entries WHERE nik_masked LIKE '%610301450291%'"
        )->fetchColumn();
        TestAssert::same(0, $rawNikCheck, 'NIK plaintext dilarang tersimpan di basis data.');

        // 6. Pastikan layar publik /display tidak membocorkan koordinat GPS maupun NIK.
        $display = $engine->getDisplayBoard($today, $nowTs);
        $encodedDisplay = json_encode($display);
        TestAssert::notContains('6103014502910001', (string) $encodedDisplay, 'Display publik tidak boleh memuat NIK.');
        TestAssert::notContains('last_lat', (string) $encodedDisplay, 'Display publik tidak boleh memuat koordinat GPS.');

        // 7. Petugas memanggil & menyelesaikan sidang Pihak B, lalu cek statistik Eviden Zona Integritas.
        $engine->staffTransition((int) $regB['entry']['id'], 'START_SESSION', 'petugas_1', $today, '2026-12-08 07:50:00');
        $engine->staffTransition((int) $regB['entry']['id'], 'COMPLETE', 'petugas_1', $today, '2026-12-08 08:15:00');

        $zi = new ZiMetricsService($pdo, $guard, 'sqlite');
        $zi->recordVisit($today, 'litigant', true, '10.0.0.1', 'MobileBrowser/1.0');
        $zi->recordVisit($today, 'litigant', false, '10.0.0.2', 'DesktopBrowser/1.0');

        // 8. Uji Survei Kepuasan Bintang 1-5: validasi rentang, anti-duplikat, & agregasi ZI.
        $badSurvey = $zi->submitSurvey((int) $regB['entry']['id'], $today, 'Ruang Sidang 1', 6, 'Di luar skala');
        TestAssert::isFalse($badSurvey['ok'], 'Rating > 5 wajib ditolak.');

        $svB = $zi->submitSurvey((int) $regB['entry']['id'], $today, 'Ruang Sidang 1', 5, 'Pelayanan cepat dan transparan.');
        TestAssert::isTrue($svB['ok'], 'Survei bintang 5 harus tersimpan.');

        $dupSurvey = $zi->submitSurvey((int) $regB['entry']['id'], $today, 'Ruang Sidang 1', 4, 'Coba kirim ulang');
        TestAssert::isFalse($dupSurvey['ok'], 'Duplikasi survei dari sesi sama wajib ditolak.');

        $svA = $zi->submitSurvey((int) $regA['entry']['id'], $today, 'Ruang Sidang 1', 4, 'Sangat membantu memantau giliran.');
        TestAssert::isTrue($svA['ok'], 'Survei bintang 4 harus tersimpan.');

        $report = $zi->getReport($today, $today);

        TestAssert::same(2, $report['summary']['total_pendaftar'], 'Total pendaftar hari ini = 2.');
        TestAssert::same(1, $report['summary']['total_hadir_terverifikasi'], 'Total hadir sah = 1.');
        TestAssert::same(1, $report['summary']['total_selesai_sidang'], 'Total selesai sidang = 1.');
        TestAssert::same(1, $report['summary']['metode_qr_geofence'], 'Validasi QR+Geofence = 1.');
        TestAssert::same(15.0, $report['summary']['rata_rata_tunggu_menit'], 'Waktu tunggu 07:35 -> 07:50 = 15 menit.');
        TestAssert::same(2, $report['summary']['kunjungan_unik'], 'Pengunjung portal unik = 2.');
        TestAssert::same(1, $report['summary']['pengguna_pwa_standalone'], 'Pengguna PWA terpasang = 1.');
        TestAssert::same(2, $report['summary']['total_responden_survei'], 'Total responden survei = 2.');
        TestAssert::same(4.5, $report['summary']['rata_rata_bintang'], 'Rata-rata bintang (5+4)/2 = 4.5.');
        TestAssert::same(90.0, $report['summary']['indeks_kepuasan_persen'], 'Indeks kepuasan = 90%.');

        $csv = $zi->exportCsv($today, $today);
        TestAssert::contains('Tanggal,Total Pendaftar', $csv, 'Header CSV eviden ZI harus lengkap.');
        TestAssert::contains('Rata-rata Bintang Kepuasan (1-5),4.5', $csv, 'CSV harus memuat rata-rata bintang.');
        TestAssert::notContains('6103014502910001', $csv, 'CSV eviden ZI tidak boleh memuat NIK.');
    },

    'QueueEngine: auto check-in geofence saat tiba normal dan blokir saat anomali teleport' => static function (): void {
        $config = antrian_config();
        $config['db']['driver'] = 'sqlite';
        $config['db']['sqlite_path'] = ':memory:';
        $config['sipp']['mode'] = 'mock';

        $db = new Database($config);
        $pdo = $db->appPdo();
        $guard = new SecurityGuard($pdo, 'kunci-uji-auto-checkin-2026', 'sqlite');
        $sipp = new SippScheduleRepository($db, $config);
        $matcher = new IdentityMatcher(0.80);
        $geo = new GeoFenceService(0.130680, 110.587740, 150, 120);
        $qr = new DynamicQrService('qr-secret-auto-2026', 45);
        $engine = new QueueEngineService($pdo, $guard, $sipp, $matcher, $geo, $qr, $config);
        $today = '2026-12-08';

        // 1. Pihak daftar langsung di titik PA Sanggau -> langsung auto check-in ARRIVED_VERIFIED.
        $atCourt = $engine->registerPreQueue([
            'nama' => 'Hendra Wijaya',
            'nik' => '6103012104850003',
            'lat' => 0.130690,
            'lng' => 110.587750,
            'accuracy_m' => 18.0,
        ], $today, '2026-12-08 07:10:00');
        TestAssert::isTrue($atCourt['ok'], 'Pendaftaran di area pengadilan harus sukses.');
        TestAssert::isTrue((bool) $atCourt['auto_checked_in'], 'Harus auto check-in.');
        TestAssert::same('ARRIVED_VERIFIED', $atCourt['entry']['status']);
        TestAssert::same('auto_geofence', $atCourt['entry']['verification_method']);

        // 2. Pihak daftar dari 50 km jauh lalu teleport dalam 10 detik ke pengadilan -> auto check-in WAJIB diblokir.
        $farReg = $engine->registerPreQueue([
            'nama' => 'Siti Aminah',
            'nik' => '6103014502910001',
            'lat' => 0.580000,
            'lng' => 110.587740,
            'accuracy_m' => 20.0,
        ], $today, '2026-12-08 07:15:00');
        TestAssert::same('PRE_QUEUE', $farReg['entry']['status']);

        $teleport = $engine->updateLocation(
            $farReg['session_token_hash'],
            0.130690,
            110.587750,
            15.0,
            $today,
            '2026-12-08 07:15:10'
        );
        TestAssert::isFalse((bool) $teleport['auto_checked_in'], 'Teleport GPS wajib memblokir auto check-in.');
        TestAssert::same('PRE_QUEUE', $teleport['entry']['status'], 'Tetap PRE_QUEUE hingga verifikasi QR/petugas.');

        // 3. Pihak meminta ACC konfirmasi kehadiran ke petugas -> tercatat dan tampil di dasbor petugas.
        $accReq = $engine->requestStaffAcc($farReg['session_token_hash'], $today, '2026-12-08 07:16:00');
        TestAssert::isTrue($accReq['ok'], 'Permintaan ACC ke petugas harus berhasil dicatat.');
        TestAssert::same('2026-12-08 07:16:00', $accReq['entry']['manual_acc_requested_at']);

        // 4. Pembatalan oleh petugas wajib memblokir check-in QR / permintaan ACC pada entri tersebut.
        $engine->staffTransition((int) $farReg['entry']['id'], 'CANCEL', 'petugas_1', $today, '2026-12-08 07:17:00');
        $blockedQr = $engine->verifyArrivalByQr(
            $farReg['session_token_hash'],
            0.130690,
            110.587750,
            15.0,
            $qr->generate(strtotime('2026-12-08 07:18:00'))['code'],
            $today,
            '2026-12-08 07:18:00',
            strtotime('2026-12-08 07:18:00')
        );
        TestAssert::isFalse($blockedQr['ok'], 'Entri berstatus CANCELLED dilarang check-in ulang.');

        // 5. ConnectionHealthService menguji DB lokal & SIPP mock + audit log admin.
        $health = new ConnectionHealthService(APP_ROOT, $db, $sipp, $guard, $config);
        $diag = $health->runAll('admin');
        TestAssert::isTrue((bool) $diag['ok']);
        TestAssert::isTrue((bool) $diag['checks']['app_db']['ok']);
        TestAssert::isTrue((bool) $diag['checks']['sipp']['ok']);
    },
];
