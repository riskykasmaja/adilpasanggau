import { CheckCircle2, Star, X } from 'lucide-react';
import { useState } from 'react';
import { queueApi } from '../../lib/api';

interface SatisfactionSurveyModalProps {
  open: boolean;
  onSubmitted: (rating: number) => void;
  onClose: () => void;
}

const STAR_LABELS: Record<number, string> = {
  1: 'Sangat Kurang',
  2: 'Kurang Memuaskan',
  3: 'Cukup Baik',
  4: 'Memuaskan',
  5: 'Sangat Memuaskan',
};

export function SatisfactionSurveyModal({
  open,
  onSubmitted,
  onClose,
}: SatisfactionSurveyModalProps) {
  const [selected, setSelected] = useState<number>(0);
  const [hovered, setHovered] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const displayStar = hovered > 0 ? hovered : selected;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected < 1 || selected > 5) {
      setErrorMsg('Pilih penilaian bintang 1 sampai 5 terlebih dahulu.');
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#070d1a]/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Survei Kepuasan Layanan Sidang"
    >
      <div className="w-full max-w-[430px] overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[24px]">
        <div className="pa-heritage-bg flex items-start justify-between gap-3 px-6 pb-5 pt-5 text-white">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#052e16] px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-[#4ade80]">
              <CheckCircle2 className="h-3 w-3" />
              Kehadiran Terkonfirmasi
            </span>
            <h2 className="mt-2 text-lg font-bold leading-snug text-white">
              Bagaimana Pengalaman Check-In Anda?
            </h2>
            <p className="mt-0.5 text-xs text-[#cbd5e1]">
              Penilaian anonim Anda membantu peningkatan pelayanan Pengadilan Agama Sanggau.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-white/80 hover:bg-white/20"
            aria-label="Tutup survei kepuasan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-6 pb-6 pt-5">
          {errorMsg !== null && (
            <div className="rounded-xl border border-[var(--pa-danger)]/40 bg-[var(--pa-danger-bg)] p-3 text-xs text-[var(--pa-danger)]">
              {errorMsg}
            </div>
          )}

          <div className="text-center">
            <div
              className="flex items-center justify-center gap-1.5"
              role="radiogroup"
              aria-label="Penilaian bintang 1 sampai 5"
            >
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
                  className="rounded-xl p-1.5 transition-transform hover:scale-110 focus:outline-2 focus:outline-[var(--pa-emerald)]"
                >
                  <Star
                    className={`h-10 w-10 transition-colors ${
                      star <= displayStar
                        ? 'fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]'
                        : 'text-[#cfd6e0]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs font-bold text-[var(--pa-emerald-deep)]">
              {displayStar > 0
                ? `${displayStar}/5 — ${STAR_LABELS[displayStar]}`
                : 'Ketuk bintang 1 hingga 5'}
            </p>
          </div>

          <div>
            <label
              htmlFor="survey-popup-comment"
              className="mb-1.5 block text-[11px] font-bold tracking-[0.08em] uppercase text-[var(--pa-ink-muted)]"
            >
              Saran Singkat (Opsional)
            </label>
            <textarea
              id="survey-popup-comment"
              rows={2}
              maxLength={400}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Contoh: Sangat praktis, langsung dapat urutan saat tiba."
              className="pa-input-tactile text-sm"
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              disabled={submitting || selected < 1}
              className="pa-btn-pill min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {submitting ? 'Mengirim Penilaian...' : 'Kirim Penilaian'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] w-full text-xs font-medium text-[var(--pa-ink-muted)] hover:text-[var(--pa-ink)]"
            >
              Nanti Saja
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SurveyStatusChipProps {
  rating: number | null;
  onOpenPopup: () => void;
}

export function SurveyStatusChip({ rating, onOpenPopup }: SurveyStatusChipProps) {
  if (rating !== null) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#15803d]">
          <CheckCircle2 className="h-4 w-4" />
          Survei Kepuasan Tercatat
        </span>
        <span className="inline-flex items-center gap-0.5 font-extrabold text-[var(--pa-gold-text)]">
          <Star className="h-3.5 w-3.5 fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]" />
          {rating}/5
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenPopup}
      className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[var(--pa-gold-bright)]/60 bg-[#fffbeb] px-4 py-3 text-left text-xs transition-colors hover:bg-[#fef3c7]"
    >
      <span className="font-bold text-[var(--pa-emerald-deep)]">
        Beri Penilaian Layanan (Bintang 1–5)
      </span>
      <span className="inline-flex items-center gap-0.5 text-[var(--pa-gold)]">
        <Star className="h-4 w-4 fill-[var(--pa-gold-bright)]" />
        <Star className="h-4 w-4 fill-[var(--pa-gold-bright)]" />
        <Star className="h-4 w-4 fill-[var(--pa-gold-bright)]" />
      </span>
    </button>
  );
}
