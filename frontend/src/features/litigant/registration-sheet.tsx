import { AnimatePresence, motion } from 'motion/react';
import { useRef } from 'react';
import { IconAlert, IconCheck, IconClose, IconLocate } from '../../components/adil-icons';
import { TurnstileWidget } from '../../components/turnstile-widget';
import { useDialogA11y } from '../../lib/use-dialog-a11y';
import type { QueueMetaResponse } from '../../types/queue';

interface RegistrationSheetProps {
  open: boolean;
  meta: QueueMetaResponse | null;
  nama: string;
  nik: string;
  gpsConsent: boolean;
  busy: boolean;
  errorMsg: string | null;
  turnstileSiteKey: string;
  turnstileToken: string;
  turnstileResetKey: number;
  onTurnstileToken: (token: string) => void;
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
  turnstileSiteKey,
  turnstileToken,
  turnstileResetKey,
  onTurnstileToken,
  onNamaChange,
  onNikChange,
  onGpsConsentChange,
  onSubmit,
  onClose,
}: RegistrationSheetProps) {
  const isClosed = meta !== null && !meta.operating.is_open;
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y(open, onClose, dialogRef);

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
            className="fixed inset-0 bg-[#070d0a]/70"
          />

          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            transition={{ type: 'spring', damping: 32, stiffness: 360 }}
            className="relative z-10 max-h-[92dvh] w-full max-w-[460px] overflow-y-auto border-t-2 border-[#c9a252] bg-white shadow-[0_-20px_50px_-14px_rgba(0,0,0,0.45)] sm:rounded-[3px] sm:border"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#eceeed] px-5 pb-3.5 pt-4">
              <div>
                <h2 className="font-brand text-[20px] font-medium leading-tight tracking-[-0.015em] text-[#0e1a15]">
                  Ambil Nomor Antrean
                </h2>
                <p className="mt-0.5 text-[12px] text-[#595e5c]">
                  Verifikasi identitas terjadwal sidang hari ini.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] text-[#595e5c] transition-colors hover:bg-[#f2f3f2] hover:text-[#0e1a15]"
                aria-label="Tutup"
              >
                <IconClose className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-3.5 px-5 pb-5 pt-4">
              {isClosed && (
                <div className="border-l-2 border-[#a67c32] pl-3 text-[12px] text-[#5e5c56]">
                  Layanan antrean dibuka pukul {meta.operating.open_time}–
                  {meta.operating.close_time} WIB.
                </div>
              )}

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border-l-2 border-[#b42318] bg-[#fef3f2] px-3.5 py-2.5 text-[12px] text-[#b42318]"
                >
                  <IconAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              <div>
                <label
                  htmlFor="litigant-nama"
                  className="mb-1.5 block text-[12.5px] font-medium text-[#2d3330]"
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
                    className="text-[12.5px] font-medium text-[#2d3330]"
                  >
                    NIK
                  </label>
                  {nik.length > 0 && (
                    <span
                      className={`font-mono text-[11px] font-medium ${
                        nik.length === 16 ? 'text-[#166534]' : 'text-[#676b69]'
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

              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 pt-1 text-[12.5px] leading-snug text-[#454a48]">
                <input
                  type="checkbox"
                  checked={gpsConsent}
                  onChange={(e) => onGpsConsentChange(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#c9a252] ${
                    gpsConsent
                      ? 'border-[#0e1a15] bg-[#0e1a15] text-white'
                      : 'border-[#949a97] bg-white'
                  }`}
                >
                  {gpsConsent && <IconCheck className="h-3 w-3" />}
                </span>
                <span>Aktifkan lokasi untuk verifikasi kehadiran di pengadilan.</span>
              </label>

              <TurnstileWidget
                siteKey={turnstileSiteKey}
                action="litigant_register"
                resetKey={turnstileResetKey}
                onToken={onTurnstileToken}
              />

              <motion.button
                type="submit"
                whileTap={gpsConsent ? { scale: 0.99 } : undefined}
                disabled={
                  busy || isClosed || !gpsConsent || (turnstileSiteKey !== '' && turnstileToken === '')
                }
                className="pa-btn-primary mt-1 flex min-h-[50px] w-full items-center justify-center gap-2.5 px-5 py-3 text-[14.5px]"
              >
                <IconLocate
                  className={`h-4.5 w-4.5 ${gpsConsent ? 'text-[#c9a252]' : 'text-[#8d9490]'}`}
                />
                {busy ? 'Memverifikasi...' : 'Ambil Nomor Antrean'}
              </motion.button>

              <p className="text-[11px] text-[#595e5c]">
                {gpsConsent
                  ? 'Status Sah Tiba aktif setelah memindai QR dinamis di ruang tunggu atau verifikasi petugas.'
                  : 'Centang izin lokasi di atas untuk mengaktifkan tombol ambil antrean.'}
              </p>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
