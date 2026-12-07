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
      <div className="pa-animate-sheet w-full max-w-[420px] overflow-hidden rounded-t-[10px] border-t border-[#e2ded4] bg-[#faf9f6] sm:rounded-[6px] sm:border">
        <div className="flex items-start justify-between gap-3 border-b border-[#e8e4da] px-6 pb-4 pt-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#166534]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Kehadiran Terkonfirmasi
            </p>
            <h2 className="mt-1 text-[20px] font-medium leading-tight tracking-[-0.025em] text-[#141311]">
              Nilai pengalaman check-in Anda
            </h2>
            <p className="mt-1 text-[12.5px] text-[var(--pa-ink-muted)]">
              Penilaian anonim untuk peningkatan mutu layanan PA Sanggau.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--pa-ink-muted)] transition-colors hover:text-[#141311]"
            aria-label="Tutup survei kepuasan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 px-6 pb-6 pt-5">
          {errorMsg !== null && (
            <div className="border-l-2 border-[#a61c1c] bg-[#fdf2f2] px-3 py-2 text-xs text-[#a61c1c]">
              {errorMsg}
            </div>
          )}

          <div className="border-b border-[#e8e4da] pb-5 text-center">
            <div
              className="flex items-center justify-center gap-2"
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
                  className="p-1.5 transition-transform duration-150 hover:scale-110 active:scale-95"
                >
                  <Star
                    className={`h-8 w-8 transition-colors duration-150 ${
                      star <= displayStar
                        ? 'fill-[#b48a3c] text-[#946e26]'
                        : 'text-[#d4cfc3]'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[12.5px] font-medium text-[#141311]">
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
              className="block text-[12px] font-medium text-[var(--pa-ink-muted)]"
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
              className="pa-field-line text-[13.5px]"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting || selected < 1}
              className="pa-btn-primary min-h-[48px] w-full px-5 py-3 text-[14px]"
            >
              {submitting ? 'Mengirim...' : 'Kirim Penilaian'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] w-full text-[12.5px] text-[var(--pa-ink-muted)] transition-colors hover:text-[#141311]"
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
      <div className="flex items-center justify-between border-t border-[#e2ded4] pt-4 text-[12.5px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#166534]">
          <CheckCircle2 className="h-4 w-4" />
          Penilaian layanan tercatat
        </span>
        <span className="inline-flex items-center gap-1 font-mono font-medium text-[#855e24]">
          <Star className="h-3.5 w-3.5 fill-[#b48a3c] text-[#946e26]" />
          {rating}/5
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenPopup}
      className="flex min-h-[46px] w-full items-center justify-between border-y border-[#e2ded4] py-3 text-left text-[13px] transition-opacity hover:opacity-75"
    >
      <span className="font-medium text-[#141311]">Beri penilaian layanan (1–5)</span>
      <span className="inline-flex items-center gap-0.5 text-[#946e26]">
        <Star className="h-3.5 w-3.5 fill-[#b48a3c]" />
        <Star className="h-3.5 w-3.5 fill-[#b48a3c]" />
        <Star className="h-3.5 w-3.5 fill-[#b48a3c]" />
      </span>
    </button>
  );
}
