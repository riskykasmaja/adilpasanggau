import { CheckCircle2, Star } from 'lucide-react';
import { useState } from 'react';
import { queueApi } from '../../lib/api';

interface SatisfactionSurveyCardProps {
  existingRating: number | null;
  onSubmitted: (rating: number) => void;
}

const STAR_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang Memuaskan',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan',
};

export function SatisfactionSurveyCard({
  existingRating,
  onSubmitted,
}: SatisfactionSurveyCardProps) {
  const [selected, setSelected] = useState<number>(existingRating ?? 0);
  const [hovered, setHovered] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (existingRating !== null) {
    return (
      <section className="pa-card border-l-4 border-l-[var(--pa-emerald)] p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[var(--pa-emerald-deep)]">
          <CheckCircle2 className="h-4 w-4 text-[var(--pa-emerald)]" />
          Survei Kepuasan Layanan Tercatat
        </div>
        <div className="mt-2 flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              className={`h-5 w-5 ${
                star <= existingRating
                  ? 'fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]'
                  : 'text-[var(--pa-border)]'
              }`}
            />
          ))}
          <span className="ml-2 text-xs font-semibold text-[var(--pa-ink-muted)]">
            {existingRating}/5 — {STAR_LABELS[existingRating] ?? ''}
          </span>
        </div>
        <p className="mt-1.5 text-xs text-[var(--pa-ink-muted)]">
          Terima kasih atas partisipasi Anda dalam peningkatan mutu pelayanan Pengadilan Agama
          Sanggau.
        </p>
      </section>
    );
  }

  const displayStar = hovered > 0 ? hovered : selected;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected < 1 || selected > 5) {
      setErrorMsg('Silakan pilih penilaian bintang 1 sampai 5 terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await queueApi.submitSurvey(selected, comment.trim());
      onSubmitted(res.rating);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="pa-card border-l-4 border-l-[var(--pa-gold)] p-5">
      <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
        Survei Kepuasan Layanan Sidang
      </h2>
      <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
        Nilai kemudahan dan transparansi antrean sidang PA Sanggau hari ini (anonim, tanpa nama
        atau NIK).
      </p>

      {errorMsg !== null && (
        <div className="mt-3 rounded-[3px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-2.5 text-xs text-[var(--pa-danger)]">
          {errorMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Penilaian bintang 1 sampai 5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                role="radio"
                aria-checked={selected === star}
                aria-label={`${star} bintang - ${STAR_LABELS[star]}`}
                onMouseEnter={() => setHovered(star)}
                onMouseLeave={() => setHovered(0)}
                onClick={() => setSelected(star)}
                className="rounded-[3px] p-1 focus:outline-2 focus:outline-[var(--pa-emerald)]"
              >
                <Star
                  className={`h-8 w-8 transition-colors ${
                    star <= displayStar
                      ? 'fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]'
                      : 'text-[#b9ccc2]'
                  }`}
                />
              </button>
            ))}
          </div>
          <span className="text-xs font-semibold text-[var(--pa-emerald-deep)]">
            {displayStar > 0 ? `${displayStar}/5 — ${STAR_LABELS[displayStar]}` : 'Pilih bintang 1–5'}
          </span>
        </div>

        <div>
          <label htmlFor="survey-comment" className="mb-1 block text-xs font-semibold text-[var(--pa-ink-muted)]">
            Saran atau Masukan Singkat (Opsional)
          </label>
          <textarea
            id="survey-comment"
            rows={2}
            maxLength={400}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Contoh: Informasi nomor antrean jelas dan cepat dipanggil."
            className="pa-input text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || selected < 1}
          className="pa-btn-primary px-4 py-2 text-xs"
        >
          {submitting ? 'Mengirim Penilaian...' : 'Kirim Penilaian Kepuasan'}
        </button>
      </form>
    </section>
  );
}
