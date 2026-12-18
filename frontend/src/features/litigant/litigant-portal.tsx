import { motion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { IconAlert, IconArrowRight, IconCheck, IconClose, IconWhatsApp } from '../../components/adil-icons';

const PA_SANGGAU_WA_URL = 'https://wa.me/628115660040';

const HERO_SLIDES = [
  {
    src: '/hero-atrium.webp',
    alt: 'Gedung Pengadilan Agama Sanggau',
    pos: 'object-[54%_38%]',
  },
  {
    src: '/hero-func-arrival.webp',
    alt: 'Pihak pencari keadilan memantau antrean sidang lewat ponsel di halaman PA Sanggau',
    pos: 'object-[46%_28%]',
  },
  {
    src: '/hero-func-qr.webp',
    alt: 'Check-in kehadiran sidang dengan pindai QR di Pengadilan Agama Sanggau',
    pos: 'object-[55%_42%]',
  },
  {
    src: '/hero-slide-3.webp',
    alt: 'Suasana senja gedung Pengadilan Agama Sanggau',
    pos: 'object-[54%_38%]',
  },
] as const;
import { ApiError, displayApi, queueApi, setStoredQueueToken } from '../../lib/api';
import { isPwaStandalone, requestCurrentPosition } from '../../lib/gps';
import { ensureMonoFont } from '../../lib/load-fonts';
import type { DisplayRoom, LitigantEntry, QueueMetaResponse } from '../../types/queue';
import { BoardingPassTicket } from './boarding-pass-ticket';
import { RegistrationSheet } from './registration-sheet';
import { SurveyStatusChip } from './satisfaction-survey-card';

const QrScannerModal = lazy(() =>
  import('./qr-scanner-modal').then((m) => ({ default: m.QrScannerModal })),
);
const SatisfactionSurveyModal = lazy(() =>
  import('./satisfaction-survey-card').then((m) => ({ default: m.SatisfactionSurveyModal })),
);

interface LitigantPortalProps {
  onOpenLegal: () => void;
}

function AdilMark({ variant = 'dark' }: { variant?: 'dark' | 'light' }) {
  const size = variant === 'dark' ? 48 : 36;
  return (
    <img
      src={variant === 'dark' ? '/brand/adil-mark-icon.png' : '/brand/adil-mark-light.svg'}
      alt="Logo ADIL"
      width={size}
      height={size}
      className={variant === 'dark' ? 'h-12 w-12 shrink-0 object-contain' : 'h-9 w-9 shrink-0'}
    />
  );
}

export function LitigantPortal({ onOpenLegal }: LitigantPortalProps) {
  const [meta, setMeta] = useState<QueueMetaResponse | null>(null);
  const [entry, setEntry] = useState<LitigantEntry | null>(null);
  const [roomBoard, setRoomBoard] = useState<DisplayRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [nama, setNama] = useState('');
  const [nik, setNik] = useState('');
  const [gpsConsent, setGpsConsent] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [autoTrack, setAutoTrack] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [slidesReady, setSlidesReady] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const autoCheckedOnOpenRef = useRef(false);
  const surveyShownForIdRef = useRef<number | null>(null);

  const entryId = entry?.id ?? null;
  const entryStatus = entry?.status ?? null;
  const entrySurveyRating = entry?.survey_rating ?? null;

  const loadRoomBoard = useCallback(async (ruanganId: number) => {
    try {
      const board = await displayApi.getBoard();
      const found = board.rooms.find((r) => r.ruangan_id === ruanganId) ?? null;
      setRoomBoard(found);
    } catch (err) {
      if (err instanceof ApiError && err.status === 304) {
        return;
      }
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await queueApi.getStatus();
      setEntry(res.entry);
      setSheetOpen(false);
      if (res.entry !== null) {
        void loadRoomBoard(res.entry.ruangan_id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 304) {
        return;
      }
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    }
  }, [loadRoomBoard]);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      try {
        const [metaRes, statusRes] = await Promise.all([
          queueApi.getMeta(isPwaStandalone()),
          queueApi.getStatus().catch((err: unknown) => {
            if (err instanceof ApiError && err.status === 304) {
              return null;
            }
            throw err;
          }),
        ]);
        if (!alive) {
          return;
        }
        setMeta(metaRes);
        if (statusRes !== null) {
          setEntry(statusRes.entry);
          if (statusRes.entry !== null) {
            void loadRoomBoard(statusRes.entry.ruangan_id);
          }
        }
      } catch (err) {
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
      }
    };
    void init();
    return () => {
      alive = false;
    };
  }, [loadRoomBoard]);

  useEffect(() => {
    if (entryId === null || entryStatus !== 'PRE_QUEUE' || autoCheckedOnOpenRef.current) {
      return;
    }
    autoCheckedOnOpenRef.current = true;
    let alive = true;
    void (async () => {
      try {
        const gps = await requestCurrentPosition();
        const updated = await queueApi.updateLocation(gps);
        if (!alive) {
          return;
        }
        setEntry(updated.entry);
        if (updated.entry !== null) {
          void loadRoomBoard(updated.entry.ruangan_id);
        }
        if (updated.auto_checked_in) {
          setInfoMsg('Kehadiran Anda otomatis terkonfirmasi di area PA Sanggau.');
        } else if (updated.auto_checkin_blocked_reason) {
          setErrorMsg(updated.auto_checkin_blocked_reason);
        }
      } catch {
        // Izin GPS belum diberikan saat buka ulang; tombol deteksi manual tetap tersedia.
      }
    })();
    return () => {
      alive = false;
    };
  }, [entryId, entryStatus, loadRoomBoard]);

  useEffect(() => {
    if (
      entryId === null ||
      (entryStatus !== 'ARRIVED_VERIFIED' && entryStatus !== 'IN_SESSION') ||
      entrySurveyRating !== null ||
      surveyShownForIdRef.current === entryId
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      surveyShownForIdRef.current = entryId;
      setSurveyOpen(true);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [entryId, entryStatus, entrySurveyRating]);

  useEffect(() => {
    if (entryId !== null || sheetOpen || qrOpen || surveyOpen) {
      ensureMonoFont();
    }
  }, [entryId, sheetOpen, qrOpen, surveyOpen]);

  useEffect(() => {
    if (entryId !== null) {
      return;
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduced) {
      return;
    }
    const readyTimer = window.setTimeout(() => {
      setSlidesReady(true);
    }, 3000);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
      }
    }, 6000);
    return () => {
      window.clearTimeout(readyTimer);
      window.clearInterval(timer);
    };
  }, [entryId]);

  useEffect(() => {
    if (entryId === null || entryStatus === 'COMPLETED' || entryStatus === 'CANCELLED') {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshStatus();
      }
    }, 5000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshStatus();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [entryId, entryStatus, refreshStatus]);

  useEffect(() => {
    if (!autoTrack || entryId === null || entryStatus !== 'PRE_QUEUE') {
      return;
    }
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const reading = await requestCurrentPosition();
          const updated = await queueApi.updateLocation(reading);
          setEntry(updated.entry);
          if (updated.entry !== null) {
            void loadRoomBoard(updated.entry.ruangan_id);
          }
          if (updated.auto_checked_in) {
            setAutoTrack(false);
            setInfoMsg('Auto Check-In berhasil saat tiba di Pengadilan Agama Sanggau.');
          } else if (updated.auto_checkin_blocked_reason) {
            setErrorMsg(updated.auto_checkin_blocked_reason);
          }
        } catch {
          // Kegagalan GPS berkala sementara diabaikan.
        }
      })();
    }, 30000);
    return () => {
      window.clearInterval(timer);
    };
  }, [autoTrack, entryId, entryStatus, loadRoomBoard]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const digitsNik = nik.replace(/[^0-9]/g, '');
    if (nama.trim().length < 3) {
      setErrorMsg('Tuliskan nama lengkap Anda tanpa bin/binti (minimal 3 karakter).');
      return;
    }
    if (digitsNik.length !== 16) {
      setErrorMsg('NIK harus terdiri dari 16 digit angka sesuai KTP.');
      return;
    }
    if (!gpsConsent) {
      setErrorMsg('Aktifkan izin lokasi terlebih dahulu untuk mengambil nomor antrean.');
      return;
    }

    setBusy(true);
    try {
      const gps = await requestCurrentPosition();
      const res = await queueApi.register({
        nama: nama.trim(),
        nik: digitsNik,
        lat: gps.lat,
        lng: gps.lng,
        accuracy_m: gps.accuracy_m,
        is_pwa_standalone: isPwaStandalone(),
        ...(turnstileToken !== '' ? { turnstile_token: turnstileToken } : {}),
      });
      if (res.session_token) {
        setStoredQueueToken(res.session_token);
      }
      setTurnstileToken('');
      setNama('');
      setNik('');
      setGpsConsent(false);
      setEntry(res.entry);
      setSheetOpen(false);
      if (res.entry !== null) {
        void loadRoomBoard(res.entry.ruangan_id);
      }
      setInfoMsg('Identitas cocok. Setibanya di ruang tunggu, pindai QR dinamis atau temui petugas untuk status Sah Tiba.');
    } catch (err) {
      setTurnstileResetKey((k) => k + 1);
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateLocation = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const gps = await requestCurrentPosition();
      const res = await queueApi.updateLocation(gps);
      setEntry(res.entry);
      if (res.entry !== null) {
        void loadRoomBoard(res.entry.ruangan_id);
      }
      if (res.auto_checked_in) {
        setAutoTrack(false);
        setInfoMsg('Auto Check-In berhasil — posisi Anda langsung naik ke prioritas hadir.');
      } else if (res.auto_checkin_blocked_reason) {
        setErrorMsg(res.auto_checkin_blocked_reason);
      } else {
        setInfoMsg('Lokasi perjalanan diperbarui.');
      }
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleQrDetected = useCallback(
    async (qrCode: string) => {
      setQrOpen(false);
      setErrorMsg(null);
      setInfoMsg(null);
      setBusy(true);
      try {
        const gps = await requestCurrentPosition();
        const res = await queueApi.checkInQr(gps, qrCode);
        setEntry(res.entry);
        if (res.entry !== null) {
          void loadRoomBoard(res.entry.ruangan_id);
        }
        setAutoTrack(false);
        setInfoMsg('Check-In QR berhasil.');
      } catch (err) {
        if (err instanceof Error) {
          setErrorMsg(err.message);
        }
      } finally {
        setBusy(false);
      }
    },
    [loadRoomBoard],
  );

  const handleRequestAcc = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await queueApi.requestStaffAcc();
      setEntry(res.entry);
      if (res.entry !== null) {
        void loadRoomBoard(res.entry.ruangan_id);
      }
      setInfoMsg(
        'Permintaan konfirmasi hadir telah dikirim ke petugas. Mohon tunggu persetujuan petugas.',
      );
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveSession = async () => {
    setBusy(true);
    try {
      await queueApi.logoutSession();
      setEntry(null);
      setRoomBoard(null);
      setNama('');
      setNik('');
      setGpsConsent(false);
      setAutoTrack(false);
      setSurveyOpen(false);
      autoCheckedOnOpenRef.current = false;
      surveyShownForIdRef.current = null;
      setInfoMsg(null);
      setErrorMsg(null);
    } finally {
      setBusy(false);
    }
  };

  if (entry === null) {
    return (
      <div className="pa-gadget-welcome bg-[#0b120f] text-[#faf9f6] sm:border-x sm:border-white/10">
        {/* Galeri seamless bergaya video: crossfade 2.4s + Ken Burns halus tanpa penanda slide */}
        <div className="pa-welcome-hero">
          {HERO_SLIDES.map((slide, idx) => {
            if (idx > 0 && !slidesReady) {
              return null;
            }
            const active = idx === heroIndex;
            return (
              <img
                key={slide.src}
                src={slide.src}
                alt={slide.alt}
                width={1376}
                height={768}
                loading={idx === 0 ? 'eager' : 'lazy'}
                fetchPriority={idx === 0 ? 'high' : 'low'}
                decoding="async"
                aria-hidden={!active}
                className={`pa-welcome-hero-img absolute inset-0 h-full w-full object-cover transition-opacity duration-[2400ms] ease-in-out ${slide.pos} ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              />
            );
          })}
          <div className="pa-welcome-sheen" aria-hidden="true" />
          <div className="pa-welcome-overlay" />
        </div>

        {/* Zona Identitas + Judul Tenang + 1 Tombol Utama + Footer Hukum */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="pa-welcome-body"
        >
          <div className="inline-flex items-center gap-3">
            <AdilMark variant="dark" />
            <span
              className="h-7 w-px shrink-0 bg-gradient-to-b from-[#c9a252] via-[#c9a252]/45 to-transparent"
              aria-hidden="true"
            />
            <div className="flex flex-col justify-center">
              <p className="text-[9px] font-semibold uppercase leading-none tracking-[0.26em] text-[#c9a252]">
                PA Sanggau
              </p>
              <p className="font-brand mt-1 text-[21px] font-semibold leading-none tracking-[0.04em] text-[#faf9f6]">
                ADIL
              </p>
            </div>
          </div>

          <h1 className="font-brand mt-3 text-[30px] font-medium leading-[1.05] tracking-[-0.02em] text-[#faf9f6] sm:text-[34px]">
            Antrean Dinamis
            <span className="block font-normal text-[#b3b8b5]">&amp; Integrasi Lokasi</span>
          </h1>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              if (meta === null) {
                return;
              }
              setErrorMsg(null);
              setSheetOpen(true);
            }}
            className="mt-4 flex min-h-[48px] w-full touch-manipulation select-none items-center justify-between rounded-[2px] bg-[#faf9f6] px-5 py-2.5 text-[14.5px] font-semibold tracking-[-0.005em] text-[#0e1a15] transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
          >
            <span>Ambil Nomor Antrean</span>
            <IconArrowRight className="h-4.5 w-4.5 text-[#0e1a15]" />
          </motion.button>

          <div className="mt-3 space-y-1 text-[11px] leading-snug text-[#a2a8a5]">
            <p>Status Sah Tiba aktif setelah memindai QR dinamis di ruang tunggu atau verifikasi petugas.</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10.5px] text-[#7c8380]">
              <span className="min-h-[16px]">
                Layanan {meta?.operating.open_time ?? '06:00'}–{meta?.operating.close_time ?? '14:00'}{' '}
                WIB
                {meta !== null && !meta.operating.is_open ? ' · Tutup' : ''}
              </span>
              <a
                href={PA_SANGGAU_WA_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] touch-manipulation select-none items-center gap-1.5 text-[#c9a252] transition-[color,transform,opacity] duration-150 hover:text-[#faf9f6] active:scale-[0.98] active:opacity-80"
              >
                <IconWhatsApp className="h-3.5 w-3.5" />
                Bantuan WhatsApp
              </a>
            </div>
          </div>

          <footer className="pa-welcome-footer mt-3.5 flex items-end justify-between gap-3 border-t border-white/10 pt-2.5 text-[10px] leading-snug text-[#8d9490]">
            <div>
              <p className="text-[#c8cdca]">&copy; 2026 Pengadilan Agama Sanggau</p>
              <p>Risky Kasmaja &amp; Tim Inovasi PA Sanggau</p>
            </div>
            <button
              type="button"
              onClick={onOpenLegal}
              className="inline-flex min-h-[44px] shrink-0 touch-manipulation select-none items-center text-[10.5px] text-[#d6dbd8] underline underline-offset-4 transition-[color,transform,opacity] duration-150 hover:text-white active:scale-[0.98] active:opacity-80"
            >
              Hak Cipta &amp; Privasi
            </button>
          </footer>
        </motion.div>

        <RegistrationSheet
          open={sheetOpen}
          meta={meta}
          nama={nama}
          nik={nik}
          gpsConsent={gpsConsent}
          busy={busy}
          errorMsg={errorMsg}
          turnstileSiteKey={meta?.security?.turnstile_site_key ?? ''}
          turnstileToken={turnstileToken}
          turnstileResetKey={turnstileResetKey}
          onTurnstileToken={setTurnstileToken}
          onNamaChange={setNama}
          onNikChange={setNik}
          onGpsConsentChange={setGpsConsent}
          onSubmit={(e) => void handleRegister(e)}
          onClose={() => setSheetOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full justify-center overflow-hidden overscroll-none bg-[#0b120f]">
      <div className="pa-gadget-active bg-[#fafafa] sm:border-x sm:border-white/10">
        {/* Header Murni Pihak saat Tiket Aktif */}
        <header className="flex shrink-0 items-center justify-between border-b border-[#e5e7e6] bg-white px-5 py-2.5">
          <div className="flex items-center gap-2.5">
            <AdilMark variant="light" />
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#866224]">
                PA Sanggau
              </p>
              <p className="font-brand mt-0.5 text-[14.5px] font-semibold leading-none tracking-[-0.01em] text-[#0e1a15]">
                ADIL
              </p>
            </div>
          </div>
          <a
            href={PA_SANGGAU_WA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0e1a15] transition-opacity hover:opacity-70"
            aria-label="Hubungi WhatsApp Pengadilan Agama Sanggau"
          >
            <IconWhatsApp className="h-4 w-4 text-[#a67c32]" />
            <span>Bantuan</span>
          </a>
        </header>

        <main className="pa-active-main">
          {errorMsg !== null && (
            <div
              role="alert"
              className="pa-active-alert flex shrink-0 items-start justify-between gap-2 border-l-2 border-[#b42318] bg-[#fef3f2] px-3 py-2 text-[11.5px] text-[#b42318]"
            >
              <div className="flex items-start gap-2">
                <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p className="leading-snug">{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                aria-label="Tutup pesan kesalahan"
                className="shrink-0 p-0.5 text-[#b42318] hover:opacity-75"
              >
                <IconClose className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {infoMsg !== null && (
            <div
              aria-live="polite"
              className="pa-active-alert flex shrink-0 items-start justify-between gap-2 border-l-2 border-[#166534] bg-[#edf7f0] px-3 py-2 text-[11.5px] text-[#166534]"
            >
              <div className="flex items-start gap-2">
                <IconCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p className="leading-snug">{infoMsg}</p>
              </div>
              <button
                type="button"
                onClick={() => setInfoMsg(null)}
                aria-label="Tutup pesan informasi"
                className="shrink-0 p-0.5 text-[#166534] hover:opacity-75"
              >
                <IconClose className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="pa-active-ticket">
            <BoardingPassTicket
              entry={entry}
              busy={busy}
              autoTrack={autoTrack}
              onToggleAutoTrack={setAutoTrack}
              onUpdateLocation={() => void handleUpdateLocation()}
              onOpenQr={() => setQrOpen(true)}
              onRequestAcc={() => void handleRequestAcc()}
              onRefresh={() => void refreshStatus()}
              onLeaveSession={() => void handleLeaveSession()}
            />
          </div>

          {roomBoard !== null && (
            <section className="pa-active-board">
              <div className="flex shrink-0 items-baseline justify-between pb-2">
                <h2 className="text-[12px] font-semibold text-[#111312]">Antrean Berjalan</h2>
                <span className="font-mono text-[10.5px] text-[#676b69]">
                  {roomBoard.ruangan_nama}
                </span>
              </div>

              {(() => {
                const arrivedAll = [
                  ...(roomBoard.in_session !== null ? [roomBoard.in_session] : []),
                  ...roomBoard.arrived,
                ];
                const combined = [
                  ...arrivedAll.map((item) => ({ ...item, tier: 'HADIR' as const })),
                  ...roomBoard.pre_queue.map((item) => ({ ...item, tier: 'OTW' as const })),
                ];
                return combined.length === 0 ? (
                  <p className="border-t border-[#eceeed] py-4 text-center text-[12px] text-[#595e5c]">
                    Belum ada antrean aktif pada ruang ini.
                  </p>
                ) : (
                  <ul className="min-h-0 flex-1 divide-y divide-[#eceeed] overflow-y-auto overscroll-contain border-t border-[#eceeed] pr-0.5 text-[12.5px]">
                    {combined.map((row, idx) => {
                      const isSelf = row.id === entry.id;
                      return (
                        <li
                          key={row.id}
                          className={`flex items-center justify-between gap-3 py-2 ${
                            isSelf ? 'border-l-2 border-[#12231d] pl-2.5' : ''
                          }`}
                        >
                          <div className="flex items-baseline gap-3">
                            <span
                              className={`tabular-nums w-5 font-mono text-[12px] ${
                                isSelf ? 'font-semibold text-[#12231d]' : 'text-[#595e5c]'
                              }`}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div>
                              <p className="font-mono text-[12px] font-medium leading-tight tabular-nums text-[#111312]">
                                {row.nomor_perkara}
                                {isSelf && (
                                  <span className="ml-2 font-sans text-[10.5px] font-semibold text-[#866224]">
                                    &middot; Anda
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#595e5c]">
                                {row.pihak_nama_masked}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`tabular-nums text-[11.5px] ${
                              row.tier === 'HADIR'
                                ? 'font-semibold text-[#166534]'
                                : 'font-mono text-[#595e5c]'
                            }`}
                          >
                            {row.tier === 'HADIR'
                              ? 'Hadir'
                              : `${row.distance_km.toFixed(1)} km`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                );
              })()}
            </section>
          )}

          {(entry.status === 'ARRIVED_VERIFIED' || entry.status === 'IN_SESSION') && (
            <div className="pa-active-survey">
              <SurveyStatusChip
                rating={entry.survey_rating}
                onOpenPopup={() => setSurveyOpen(true)}
              />
            </div>
          )}
        </main>

        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-[#e5e7e6] bg-[#fafafa] px-5 py-1 text-[10.5px] leading-tight text-[#595e5c]">
          <div className="min-w-0 truncate">
            <span className="font-medium text-[#111312]">&copy; 2026 PA Sanggau</span>
            <span className="hidden sm:inline"> &middot; Tim Inovasi</span>
          </div>
          <button
            type="button"
            onClick={onOpenLegal}
            className="inline-flex min-h-[44px] shrink-0 items-center text-[10.5px] text-[#111312] underline underline-offset-4"
          >
            Hak Cipta &amp; Privasi
          </button>
        </footer>
      </div>

      {qrOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            open={qrOpen}
            submitting={busy}
            onDetected={(code) => void handleQrDetected(code)}
            onClose={() => setQrOpen(false)}
          />
        </Suspense>
      )}

      {surveyOpen && (
        <Suspense fallback={null}>
          <SatisfactionSurveyModal
            open={surveyOpen}
            onSubmitted={(rating) => {
              setSurveyOpen(false);
              setEntry({ ...entry, survey_rating: rating });
              setInfoMsg(`Terima kasih — penilaian bintang ${rating}/5 Anda tercatat.`);
            }}
            onClose={() => setSurveyOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
