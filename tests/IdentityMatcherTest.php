<?php
/**
 * Unit test pencocokan identitas Nama + NIK terhadap daftar jadwal SIPP (ambang ≥ 80%).
 */
declare(strict_types=1);

use App\Services\IdentityMatcher;

$sampleCandidates = [
    [
        'sipp_jadwal_id' => 101,
        'sipp_perkara_id' => 5001,
        'nomor_perkara' => '123/Pdt.G/2026/PA.Sgu',
        'jenis_perkara' => 'Cerai Gugat',
        'ruangan_id' => 1,
        'ruangan_nama' => 'Ruang Sidang 1',
        'agenda' => 'Sidang Pertama',
        'pihak_role' => 'pihak1',
        'pihak_nama' => 'Siti Aminah binti H. Abdullah',
        'pihak_nik' => '6103014502910001',
    ],
    [
        'sipp_jadwal_id' => 102,
        'sipp_perkara_id' => 5002,
        'nomor_perkara' => '124/Pdt.G/2026/PA.Sgu',
        'jenis_perkara' => 'Cerai Talak',
        'ruangan_id' => 1,
        'ruangan_nama' => 'Ruang Sidang 1',
        'agenda' => 'Pembuktian',
        'pihak_role' => 'pihak1',
        'pihak_nama' => 'Ahmad Fauzi bin Rahman',
        'pihak_nik' => '',
    ],
];

return [
    'IdentityMatcher: cocok exact NIK dan nama tanpa gelar bin/binti' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Siti Aminah', '6103014502910001', $sampleCandidates);
        TestAssert::isTrue($res['matched'], 'Harus lulus otomatis.');
        TestAssert::gte(0.99, $res['score'], 'Nama utama exact + NIK exact harus bernilai 1.0.');
        TestAssert::same(101, $res['candidate']['sipp_jadwal_id']);
    },

    'IdentityMatcher: abaikan nama orang tua setelah bin/binti sehingga tidak bisa dipakai mencocokkan' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Abdullah', '6103014502910001', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'Nama setelah bin/binti wajib diabaikan.');
    },

    'IdentityMatcher: toleransi 1 digit typo NIK dengan nama sesuai tetap >= 80%' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Siti Aminah', '6103014502910002', $sampleCandidates);
        TestAssert::isTrue($res['matched'], 'Typo 1 digit NIK + nama persis harus lulus >= 80%.');
        TestAssert::gte(0.80, $res['score']);
    },

    'IdentityMatcher: tolak jika NIK jauh berbeda walau nama identik' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Siti Aminah', '6109998887776665', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'NIK salah total tidak boleh lolos.');
    },

    'IdentityMatcher: tolak jika nama salah total walau NIK ditebak persis' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Orang Lain Sama Sekali', '6103014502910001', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'Nama yang sama sekali tidak cocok harus ditolak.');
    },

    'IdentityMatcher: tolak input NIK kurang dari 16 digit' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Siti Aminah', '610301', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'NIK kurang dari 16 digit wajib ditolak.');
        $zeros = $matcher->findBestMatch('Siti Aminah', '0000000000000000', $sampleCandidates);
        TestAssert::isFalse($zeros['matched'], 'NIK placeholder seluruh nol wajib ditolak.');
    },

    'IdentityMatcher: tolak autentikasi mandiri jika NIK di SIPP kosong' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Ahmad Fauzi', '6103011205880003', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'Kandidat tanpa NIK valid di SIPP wajib ditolak dan diarahkan ke petugas.');
    },

    'IdentityMatcher: tolak input nama melebihi 150 karakter (anti bypass levenshtein)' => static function () use ($sampleCandidates): void {
        $matcher = new IdentityMatcher(0.80);
        $longName = str_repeat('a', 3000);
        $res = $matcher->findBestMatch($longName, '6103014502910001', $sampleCandidates);
        TestAssert::isFalse($res['matched'], 'Input nama sangat panjang wajib ditolak.');
    },

    'IdentityMatcher: tolak jika NIK SIPP kosong dan terdapat 2 nama ambigu' => static function (): void {
        $ambiguous = [
            [
                'sipp_jadwal_id' => 201,
                'sipp_perkara_id' => 6001,
                'nomor_perkara' => '201/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Gugat',
                'ruangan_id' => 1,
                'ruangan_nama' => 'Ruang Sidang 1',
                'agenda' => 'Sidang Pertama',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Budi Santoso',
                'pihak_nik' => '',
            ],
            [
                'sipp_jadwal_id' => 202,
                'sipp_perkara_id' => 6002,
                'nomor_perkara' => '202/Pdt.G/2026/PA.Sgu',
                'jenis_perkara' => 'Cerai Talak',
                'ruangan_id' => 2,
                'ruangan_nama' => 'Ruang Sidang 2',
                'agenda' => 'Sidang Pertama',
                'pihak_role' => 'pihak1',
                'pihak_nama' => 'Budi Santoso',
                'pihak_nik' => '',
            ],
        ];
        $matcher = new IdentityMatcher(0.80);
        $res = $matcher->findBestMatch('Budi Santoso', '6103011205880099', $ambiguous);
        TestAssert::isFalse($res['matched'], 'Kandidat ganda tanpa NIK SIPP wajib ditolak demi keamanan.');
    },
];
