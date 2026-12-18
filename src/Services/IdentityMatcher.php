<?php
/**
 * Layanan pencocokan identitas pihak (Nama + NIK) terhadap jadwal sidang SIPP hari ini.
 * Pencocokan berjalan sepenuhnya di backend tanpa mengekspos daftar pihak SIPP ke klien publik.
 */
declare(strict_types=1);

namespace App\Services;

use App\Core\Helpers;

final class IdentityMatcher
{
    private const HONORIFIC_PATTERN = '/\b(h|hj|dr|drs|dra|ir|prof|sh|s\.h|s\.ag|s\.pd|s\.kom|mh|m\.h|alm|almarhum|almarhumah)\b/iu';

    public function __construct(
        private readonly float $minScore = 0.80
    ) {
    }

    /**
     * Mencari kandidat jadwal sidang terbaik dengan kecocokan Nama + NIK minimal ambang baku (>= 80%).
     *
     * @param array<int, array<string, mixed>> $candidates
     * @return array{matched: bool, score: float, reason: string, candidate: array<string, mixed>|null}
     */
    public function findBestMatch(string $inputName, string $inputNik, array $candidates): array
    {
        $cleanNik = Helpers::normalizeNik($inputNik);
        if (strlen($cleanNik) !== 16 || preg_match('/^0+$/', $cleanNik) === 1) {
            return [
                'matched' => false,
                'score' => 0.0,
                'reason' => 'NIK wajib terdiri dari tepat 16 digit angka sesuai KTP.',
                'candidate' => null,
            ];
        }

        $normInputName = $this->normalizeName($inputName);
        $inputLen = Helpers::strLen($normInputName);
        if ($inputLen < 3) {
            return [
                'matched' => false,
                'score' => 0.0,
                'reason' => 'Nama lengkap minimal 3 karakter.',
                'candidate' => null,
            ];
        }
        if ($inputLen > 150) {
            return [
                'matched' => false,
                'score' => 0.0,
                'reason' => 'Nama lengkap terlalu panjang (maksimal 150 karakter).',
                'candidate' => null,
            ];
        }

        $scored = [];
        $hasEmptyNikCandidate = false;

        foreach ($candidates as $cand) {
            $candNameRaw = (string) ($cand['pihak_nama'] ?? '');
            $candNik = Helpers::normalizeNik((string) ($cand['pihak_nik'] ?? ''));

            $nameSim = $this->nameSimilarity($normInputName, $candNameRaw);

            if (strlen($candNik) >= 12) {
                $nikSim = $this->nikSimilarity($cleanNik, $candNik);
                // Penjaga keamanan: cegah lolos hanya karena nama umum atau tebakan NIK acak.
                if ($nikSim < 0.875 || $nameSim < 0.50) {
                    continue;
                }
                $total = round((0.60 * $nikSim) + (0.40 * $nameSim), 4);
                if ($total >= $this->minScore) {
                    $scored[] = [
                        'score' => $total,
                        'has_nik' => true,
                        'candidate' => $cand,
                    ];
                }
                continue;
            }

            // Jangan mengautentikasi mandiri hanya bermodal nama bila NIK SIPP belum valid.
            if ($nameSim >= 0.85) {
                $hasEmptyNikCandidate = true;
            }
        }

        if ($scored !== []) {
            usort($scored, static fn(array $a, array $b): int => $b['score'] <=> $a['score']);
            return [
                'matched' => true,
                'score' => $scored[0]['score'],
                'reason' => 'Identitas cocok dengan jadwal sidang hari ini.',
                'candidate' => $scored[0]['candidate'],
            ];
        }

        if ($hasEmptyNikCandidate) {
            return [
                'matched' => false,
                'score' => 0.0,
                'reason' => 'NIK pada data perkara SIPP belum lengkap. Silakan mendaftar melalui Petugas PTSP / meja informasi.',
                'candidate' => null,
            ];
        }

        return [
            'matched' => false,
            'score' => 0.0,
            'reason' => 'Data Nama dan NIK tidak mencapai kecocokan minimal 80% dengan jadwal sidang hari ini. Silakan gunakan antrean manual di pengadilan.',
            'candidate' => null,
        ];
    }

    /**
     * Menghitung kemiripan nama utama (0.0 - 1.0) dengan mengabaikan bagian bin/binti dan setelahnya.
     * Jika tidak terdapat bin/binti, seluruh string dianggap sebagai nama asli utama.
     */
    private function nameSimilarity(string $normInput, string $candidateRaw): float
    {
        $candPrimary = $this->normalizeName($this->stripLineage($candidateRaw));
        $inputPrimary = $this->normalizeName($this->stripLineage($normInput));

        return $this->pairSimilarity($inputPrimary, $candPrimary);
    }

    /**
     * Menggabungkan jarak Levenshtein ternormalisasi dan irisan token kata.
     */
    private function pairSimilarity(string $a, string $b): float
    {
        if ($a === '' || $b === '') {
            return 0.0;
        }
        if ($a === $b) {
            return 1.0;
        }

        $sliceA = function_exists('mb_strcut') ? mb_strcut($a, 0, 255, 'UTF-8') : substr($a, 0, 255);
        $sliceB = function_exists('mb_strcut') ? mb_strcut($b, 0, 255, 'UTF-8') : substr($b, 0, 255);
        $maxLen = max(strlen($sliceA), strlen($sliceB));
        $levSim = $maxLen > 0 ? max(0.0, 1.0 - (levenshtein($sliceA, $sliceB) / $maxLen)) : 0.0;

        $tokensA = array_values(array_unique(array_filter(explode(' ', $a))));
        $tokensB = array_values(array_unique(array_filter(explode(' ', $b))));
        $union = array_unique(array_merge($tokensA, $tokensB));
        $intersect = array_intersect($tokensA, $tokensB);
        $jaccard = count($union) > 0 ? (count($intersect) / count($union)) : 0.0;

        $blended = (0.65 * $levSim) + (0.35 * $jaccard);
        return max($levSim, $blended);
    }

    /**
     * Menghitung kemiripan digit NIK menggunakan jarak Levenshtein ketat.
     */
    private function nikSimilarity(string $inputNik, string $candNik): float
    {
        if ($inputNik === $candNik) {
            return 1.0;
        }
        $maxLen = max(strlen($inputNik), strlen($candNik));
        if ($maxLen === 0) {
            return 0.0;
        }
        return max(0.0, 1.0 - (levenshtein($inputNik, $candNik) / $maxLen));
    }

    /**
     * Menghapus imbuhan nasab (bin/binti) yang sering tidak diketik ulang oleh pihak.
     */
    private function stripLineage(string $name): string
    {
        $parts = preg_split('/\s+(?:bin|binti|bt\.?)\s+/iu', $name);
        return is_array($parts) && isset($parts[0]) ? $parts[0] : $name;
    }

    /**
     * Menormalisasi nama: huruf kecil, tanpa gelar umum, tanpa tanda baca, spasi tunggal.
     */
    private function normalizeName(string $name): string
    {
        $lower = Helpers::lower($name);
        $withoutTitles = preg_replace(self::HONORIFIC_PATTERN, ' ', $lower);
        $alphaOnly = preg_replace('/[^a-z0-9\s]/u', ' ', is_string($withoutTitles) ? $withoutTitles : $lower);
        $collapsed = preg_replace('/\s+/', ' ', trim(is_string($alphaOnly) ? $alphaOnly : ''));
        return is_string($collapsed) ? $collapsed : '';
    }
}
