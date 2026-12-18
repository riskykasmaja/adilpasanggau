import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { IconCheck, IconClose, IconStar } from '../../components/adil-icons';
import { queueApi } from '../../lib/api';
import { useDialogA11y } from '../../lib/use-dialog-a11y';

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
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y(open, onClose, dialogRef);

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
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Survei Kepuasan Layanan Sidang"
    >
      <button
        type="button"
        aria-label="Tutup survei kepuasan"
        onClick={onClose}
        className="fixed inset-0 bg-[#070d0a]/65"
      />
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, y: 28 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 max-h-[92dvh] w-full max-w-[420px] overflow-y-auto border-t-2 border-[#c9a252] bg-white shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] sm:rounded-[3px] sm:border"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#eceeed] px-5 pb-3.5 pt-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#166534]">
              <IconCheck className="h-3.5 w-3.5" />
              Kehadiran Terkonfirmasi
            </p>
            <h2 className="font-brand mt-1 text-[22px] font-medium leading-tight tracking-[-0.015em] text-[#0e1a15]">
              Beri penilaian layanan
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#595e5c]">Masukan Anda bersifat anonim.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] text-[#595e5c] transition-colors hover:bg-[#f2f3f2] hover:text-[#0e1a15]"
            aria-label="Tutup survei kepuasan"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5 px-6 pb-6 pt-5">
          {errorMsg !== null && (
            <div role="alert" className="border-l-2 border-[#b42318] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]">
              {errorMsg}
            </div>
          )}

          <div className="border-b border-[#eceeed] pb-5 text-center">
            <div
              className="flex items-center justify-center gap-1.5"
              role="radiogroup"
              aria-label="Penilaian bintang 1 sampai 5"
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <motion.button
                  key={star}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  whileHover={{ scale: 1.1 }}
                  role="radio"
                  aria-checked={selected === star}
                  tabIndex={selected === star || (selected === 0 && star === 1) ? 0 : -1}
                  aria-label={`${star} bintang - ${STAR_LABELS[star]}`}
                  onMouseEnter={() => setHovered(star)}
                  onMouseLeave={() => setHovered(0)}
                  onClick={() => setSelected(star)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelected(Math.min(5, (selected || star) + 1));
                    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSelected(Math.max(1, (selected || star) - 1));
                    }
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
                >
                  <IconStar
                    filled={star <= displayStar}
                    className={`h-8 w-8 transition-colors duration-150 ${
                      star <= displayStar ? 'text-[#c9a252]' : 'text-[#cfd4d2]'
                    }`}
                  />
                </motion.button>
              ))}
            </div>
            <p className="mt-2.5 text-[12.5px] font-medium text-[#0e1a15]">
              {displayStar > 0 ? (
                <span>
                  <span className="font-mono text-[#866224]">{displayStar}/5</span> &middot;{' '}
                  {STAR_LABELS[displayStar]}
                </span>
              ) : (
                <span className="font-normal text-[#676b69]">Ketuk bintang 1 hingga 5</span>
              )}
            </p>
          </div>

          <div>
            <label
              htmlFor="survey-popup-comment"
              className="mb-1.5 block text-[12px] font-medium text-[#2d3330]"
            >
              Catatan
            </label>
            <textarea
              id="survey-popup-comment"
              rows={2}
              maxLength={400}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="pa-sheet-input text-[13.5px]"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <motion.button
              type="submit"
              whileTap={{ scale: 0.99 }}
              disabled={submitting || selected < 1}
              className="pa-btn-primary min-h-[50px] w-full px-5 py-3 text-[14px]"
            >
              {submitting ? 'Mengirim...' : 'Kirim Penilaian'}
            </motion.button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] w-full text-[12.5px] text-[#676b69] transition-colors hover:text-[#0e1a15]"
            >
              Nanti saja
            </button>
          </div>
        </form>
      </motion.div>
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
      <div className="flex items-center justify-between border-t border-[#e2e4e3] pt-4 text-[12.5px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#166534]">
          <IconCheck className="h-4 w-4" />
          Penilaian layanan tercatat
        </span>
        <span className="inline-flex items-center gap-1 font-mono font-medium text-[#866224]">
          <IconStar filled className="h-3.5 w-3.5 text-[#c9a252]" />
          {rating}/5
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenPopup}
      className="flex min-h-[46px] w-full items-center justify-between border-y border-[#e2e4e3] py-3 text-left text-[13px] transition-opacity hover:opacity-75"
    >
      <span className="font-medium text-[#0e1a15]">Beri penilaian layanan (1–5)</span>
      <span className="inline-flex items-center gap-0.5 text-[#c9a252]">
        <IconStar filled className="h-3.5 w-3.5" />
        <IconStar filled className="h-3.5 w-3.5" />
        <IconStar filled className="h-3.5 w-3.5" />
      </span>
    </button>
  );
}
