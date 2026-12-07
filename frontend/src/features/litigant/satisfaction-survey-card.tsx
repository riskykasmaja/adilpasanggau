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
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#141311]/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Survei Kepuasan Layanan Sidang"
    >
      <div className="pa-animate-sheet w-full max-w-[420px] overflow-hidden rounded-t-[24px] border border-[#ddd8cb] bg-[#faf8f4] shadow-[0_28px_70px_-20px_rgba(20,19,17,0.45)] sm:rounded-[20px]">
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[#d8d3c6]" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-[#ece7dc] px-6 pb-4 pt-4 sm:pt-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.04em] text-[#166534]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Kehadiran Terkonfirmasi
            </p>
            <h2 className="font-editorial mt-1 text-[23px] font-semibold leading-tight text-[#141311]">
              Nilai pengalaman <span className="italic font-medium text-[#855e24]">check-in</span>{' '}
              Anda
            </h2>
            <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
              Penilaian anonim untuk peningkatan mutu layanan PA Sanggau.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[var(--pa-ink-muted)] transition-colors hover:bg-[#ece7dc]"
            aria-label="Tutup survei kepuasan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 bg-white px-6 pb-6 pt-5">
          {errorMsg !== null && (
            <div className="rounded-[10px] border border-[#fecaca] bg-[#fdf2f2] p-3 text-xs text-[#a61c1c]">
              {errorMsg}
            </div>
          )}

          <div className="rounded-[14px] border border-[#ece8de] bg-[#faf8f4] px-4 py-4 text-center">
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
                  className="rounded-[10px] p-1.5 transition-transform duration-150 hover:scale-110 active:scale-95"
                >
                  <Star
                    className={`h-9 w-9 transition-colors duration-150 ${
                      star <= displayStar
                        ? 'fill-[#c9a55c] text-[#a67c37]'
                        : 'text-[#d8d3c6]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-xs font-semibold text-[#141311]">
              {displayStar > 0 ? (
                <span>
                  <span className="font-mono text-[#855e24]">{displayStar}/5</span> &middot;{' '}
                  {STAR_LABELS[displayStar]}
                </span>
              ) : (
                <span className="font-normal text-[var(--pa-ink-muted)]">
                  Ketuk bintang 1 hingga 5
                </span>
              )}
            </p>
          </div>

          <div>
            <label
              htmlFor="survey-popup-comment"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pa-ink-muted)]"
            >
              Saran singkat (opsional)
            </label>
            <textarea
              id="survey-popup-comment"
              rows={2}
              maxLength={400}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Contoh: Sangat praktis, langsung dapat urutan saat tiba."
              className="pa-input text-sm"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting || selected < 1}
              className="pa-btn-primary min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {submitting ? 'Mengirim...' : 'Kirim Penilaian'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] w-full text-xs font-medium text-[var(--pa-ink-muted)] transition-colors hover:text-[#141311]"
            >
              Nanti saja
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
      <div className="flex items-center justify-between rounded-[14px] border border-[#cce5d4] bg-[#f1f8f3] px-4 py-3 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#166534]">
          <CheckCircle2 className="h-4 w-4" />
          Penilaian layanan tercatat
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#855e24]">
          <Star className="h-3.5 w-3.5 fill-[#c9a55c] text-[#a67c37]" />
          {rating}/5
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenPopup}
      className="flex min-h-[50px] w-full items-center justify-between rounded-[14px] border border-[#e5d5b0] bg-[#fdf8ec] px-4 py-3 text-left text-xs transition-colors hover:bg-[#f8efd9]"
    >
      <span className="font-semibold text-[#141311]">Beri Penilaian Layanan (1–5)</span>
      <span className="inline-flex items-center gap-0.5 text-[#a67c37]">
        <Star className="h-3.5 w-3.5 fill-[#c9a55c]" />
        <Star className="h-3.5 w-3.5 fill-[#c9a55c]" />
        <Star className="h-3.5 w-3.5 fill-[#c9a55c]" />
      </span>
    </button>
  );
}
