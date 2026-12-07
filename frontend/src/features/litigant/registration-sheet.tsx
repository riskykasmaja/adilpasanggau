import { AlertTriangle, Check, Compass, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { QueueMetaResponse } from '../../types/queue';

interface RegistrationSheetProps {
  open: boolean;
  meta: QueueMetaResponse | null;
  nama: string;
  nik: string;
  gpsConsent: boolean;
  busy: boolean;
  errorMsg: string | null;
  onNamaChange: (value: string) => void;
  onNikChange: (value: string) => void;
  onGpsConsentChange: (checked: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export function RegistrationSheet({
  open,
  meta,
  nama,
  nik,
  gpsConsent,
  busy,
  errorMsg,
  onNamaChange,
  onNikChange,
  onGpsConsentChange,
  onSubmit,
  onClose,
}: RegistrationSheetProps) {
  const isClosed = meta !== null && !meta.operating.is_open;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ambil Nomor Antrean Sidang"
        >
          <motion.button
            type="button"
            aria-label="Tutup lembar pendaftaran"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#070d0a]/65"
          />

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className="relative z-10 w-full max-w-[480px] overflow-hidden rounded-t-[26px] bg-white shadow-[0_-16px_50px_-12px_rgba(0,0,0,0.4)] sm:rounded-[22px]"
          >
            <div className="flex justify-center pt-3 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-[#e2e2e6]" />
            </div>

            <div className="flex items-start justify-between gap-3 px-6 pb-2 pt-4 sm:pt-6">
              <div>
                <h2 className="text-[20px] font-semibold leading-tight tracking-[-0.025em] text-[#111312]">
                  Ambil Nomor Antrean
                </h2>
                <p className="mt-1 text-[12.5px] text-[#6e7170]">
                  Verifikasi identitas terjadwal sidang hari ini.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1.5 text-[#6e7170] transition-colors hover:bg-[#f2f3f2] hover:text-[#111312]"
                aria-label="Tutup"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-4 px-6 pb-7 pt-4">
              {isClosed && (
                <div className="rounded-[12px] bg-[#fdf6e7] px-3.5 py-2.5 text-[12px] text-[#866224]">
                  Layanan antrean dibuka pukul {meta.operating.open_time}–
                  {meta.operating.close_time} WIB.
                </div>
              )}

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[12px] bg-[#fdf2f2] px-3.5 py-2.5 text-[12px] text-[#a61c1c]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              <div>
                <label
                  htmlFor="litigant-nama"
                  className="mb-1.5 block text-[12.5px] font-medium text-[#3b3e3d]"
                >
                  Nama
                </label>
                <input
                  id="litigant-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => onNamaChange(e.target.value)}
                  className="pa-sheet-input"
                  autoComplete="name"
                  autoFocus
                  required
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <label
                    htmlFor="litigant-nik"
                    className="text-[12.5px] font-medium text-[#3b3e3d]"
                  >
                    NIK
                  </label>
                  {nik.length > 0 && (
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        nik.length === 16 ? 'text-[#166534]' : 'text-[#6e7170]'
                      }`}
                    >
                      {nik.length}/16
                    </span>
                  )}
                </div>
                <input
                  id="litigant-nik"
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  value={nik}
                  onChange={(e) => onNikChange(e.target.value.replace(/[^0-9]/g, ''))}
                  className="pa-sheet-input font-mono tracking-[0.06em]"
                  autoComplete="off"
                  required
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 pt-1 text-[12.5px] leading-snug text-[#5b5e5d]">
                <input
                  type="checkbox"
                  checked={gpsConsent}
                  onChange={(e) => onGpsConsentChange(e.target.checked)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                    gpsConsent
                      ? 'border-[#12231d] bg-[#12231d] text-white'
                      : 'border-[#c7cac9] bg-white'
                  }`}
                >
                  {gpsConsent && <Check className="h-3 w-3 stroke-[2.5]" />}
                </span>
                <span>Aktifkan lokasi untuk verifikasi kehadiran di pengadilan.</span>
              </label>

              <motion.button
                type="submit"
                whileTap={{ scale: 0.985 }}
                disabled={busy || isClosed}
                className="pa-btn-primary mt-2 flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-[14.5px]"
              >
                <Compass className="h-4 w-4 text-[#d4b475]" />
                {busy ? 'Memverifikasi...' : 'Ambil Nomor Antrean'}
              </motion.button>

              <p className="text-center text-[11.5px] text-[#7c807e]">
                Nomor antrean menyesuaikan otomatis saat Anda tiba di pengadilan.
              </p>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
