import { AlertTriangle, Check, CheckCircle2, Compass } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, displayApi, queueApi, setStoredQueueToken } from '../../lib/api';
import { isPwaStandalone, requestCurrentPosition } from '../../lib/gps';
import type { DisplayRoom, LitigantEntry, QueueMetaResponse } from '../../types/queue';
import { BoardingPassTicket } from './boarding-pass-ticket';
import { QrScannerModal } from './qr-scanner-modal';
import { SatisfactionSurveyModal, SurveyStatusChip } from './satisfaction-survey-card';

interface LitigantPortalProps {
  onOpenLegal: () => void;
}

function AdilMark({ floating = false }: { floating?: boolean }) {
  return (
    <img
      src="/brand/adil-mark.svg"
      alt="Logo ADIL"
      className={
        floating
          ? 'h-14 w-14 shrink-0 rounded-[16px] ring-4 ring-[#f7f4ee] shadow-[0_10px_24px_-8px_rgba(18,35,29,0.34)]'
          : 'h-9 w-9 shrink-0 rounded-[10px]'
      }
    />
  );
}

export function LitigantPortal({ onOpenLegal }: LitigantPortalProps) {
  const [meta, setMeta] = useState<QueueMetaResponse | null>(null);
  const [entry, setEntry] = useState<LitigantEntry | null>(null);
  const [roomBoard, setRoomBoard] = useState<DisplayRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [nama, setNama] = useState('');
  const [nik, setNik] = useState('');
  const [gpsConsent, setGpsConsent] = useState(false);
  const [autoTrack, setAutoTrack] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [surveyOpen, setSurveyOpen] = useState(false);
  const autoCheckedOnOpenRef = useRef(false);
  const surveyAutoShownRef = useRef(false);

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
        const hashMatch = /^#ticket=([a-f0-9]{64})$/i.exec(window.location.hash);
        if (hashMatch && hashMatch[1]) {
          setStoredQueueToken(hashMatch[1]);
          window.history.replaceState({}, '', window.location.pathname);
        }

        const [metaRes, statusRes] = await Promise.all([
          queueApi.getMeta(isPwaStandalone()),
          queueApi.getStatus(),
        ]);
        if (!alive) {
          return;
        }
        setMeta(metaRes);
        setEntry(statusRes.entry);
        if (statusRes.entry !== null) {
          void loadRoomBoard(statusRes.entry.ruangan_id);
        }
      } catch (err) {
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
      } finally {
        if (alive) {
          setLoading(false);
        }
      }
    };
    void init();
    return () => {
      alive = false;
    };
  }, [loadRoomBoard]);

  useEffect(() => {
    if (entry === null || entry.status !== 'PRE_QUEUE' || autoCheckedOnOpenRef.current) {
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
  }, [entry]);

  useEffect(() => {
    if (
      entry !== null &&
      (entry.status === 'ARRIVED_VERIFIED' || entry.status === 'IN_SESSION') &&
      entry.survey_rating === null &&
      !surveyAutoShownRef.current
    ) {
      surveyAutoShownRef.current = true;
      const timer = window.setTimeout(() => {
        setSurveyOpen(true);
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [entry]);

  useEffect(() => {
    if (entry === null || entry.status === 'COMPLETED' || entry.status === 'CANCELLED') {
      return;
    }
    const timer = window.setInterval(() => {
      void refreshStatus();
    }, 5000);
    return () => {
      window.clearInterval(timer);
    };
  }, [entry, refreshStatus]);

  useEffect(() => {
    if (!autoTrack || entry === null || entry.status !== 'PRE_QUEUE') {
      return;
    }
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const reading = await requestCurrentPosition();
          const updated = await queueApi.updateLocation(reading);
          setEntry(updated.entry);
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
  }, [autoTrack, entry]);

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
      });
      if (res.session_token) {
        setStoredQueueToken(res.session_token);
      }
      setEntry(res.entry);
      if (res.entry !== null) {
        void loadRoomBoard(res.entry.ruangan_id);
      }
      setInfoMsg(
        res.auto_checked_in
          ? 'Identitas cocok & Anda sudah berada di pengadilan — kehadiran langsung sah.'
          : 'Identitas cocok dengan jadwal sidang hari ini.',
      );
    } catch (err) {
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

  const handleQrDetected = useCallback(async (qrCode: string) => {
    setQrOpen(false);
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const gps = await requestCurrentPosition();
      const res = await queueApi.checkInQr(gps, qrCode);
      setEntry(res.entry);
      setAutoTrack(false);
      setInfoMsg('Check-In QR berhasil.');
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const handleRequestAcc = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await queueApi.requestStaffAcc();
      setEntry(res.entry);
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
      setAutoTrack(false);
      setSurveyOpen(false);
      autoCheckedOnOpenRef.current = false;
      surveyAutoShownRef.current = false;
      setInfoMsg(null);
      setErrorMsg(null);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--pa-canvas)] text-sm text-[var(--pa-ink-muted)]">
        Memuat ADIL...
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[var(--pa-canvas)]">
      <div className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col bg-[var(--pa-canvas)]">
        {entry === null ? (
          <>
            {/* Fasad 3/4 PA Sanggau utuh tanpa fog putih dan tanpa teks di atas foto */}
            <header className="relative h-60 w-full overflow-hidden bg-[#12231d] sm:h-72">
              <motion.img
                initial={{ scale: 1.04, opacity: 0.92 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                src="/brand/hero-pa-sanggau-mobile.jpg"
                alt="Fasad Gedung Pengadilan Agama Sanggau"
                className="h-full w-full object-cover object-center"
              />
            </header>

            {/* Lembar pargamen melengkung naik ala Aman / Airbnb / iOS native */}
            <motion.main
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 -mt-7 flex-1 rounded-t-[28px] bg-[#f7f4ee] px-6 pb-8"
            >
              {/* Emblem squircle ADIL melayang pas di ambang foto & lembar */}
              <div className="-mt-7 mb-4 flex items-end justify-between">
                <AdilMark floating />
              </div>

              {/* Lockup identitas satu baris tenang + Judul editorial 2 baris Newsreader */}
              <div className="space-y-1.5">
                <p className="flex items-center gap-2 text-[12.5px] leading-none">
                  <span className="font-semibold tracking-[0.04em] text-[#12231d]">ADIL</span>
                  <span className="text-[#c5beb0]" aria-hidden="true">
                    /
                  </span>
                  <span className="font-medium text-[#6e6960]">Pengadilan Agama Sanggau</span>
                </p>

                <h1 className="font-editorial text-[32px] font-normal leading-[1.12] tracking-[-0.02em] text-[#1e1d1a]">
                  Antrean Dinamis
                  <span className="block italic text-[#6e6960]">&amp; Integrasi Lokasi</span>
                </h1>
              </div>

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-[12px] bg-[#fdf2f2] px-3.5 py-3 text-xs text-[#a61c1c]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {infoMsg !== null && (
                <div
                  aria-live="polite"
                  className="mt-5 flex items-start gap-2.5 rounded-[12px] bg-[#edf7f0] px-3.5 py-3 text-xs text-[#166534]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{infoMsg}</p>
                </div>
              )}

              <form onSubmit={(e) => void handleRegister(e)} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="litigant-nama"
                    className="mb-1.5 block text-[12px] font-medium text-[#5f5a51]"
                  >
                    Nama
                  </label>
                  <input
                    id="litigant-nama"
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    className="pa-soft-field"
                    autoComplete="name"
                    required
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <label
                      htmlFor="litigant-nik"
                      className="text-[12px] font-medium text-[#5f5a51]"
                    >
                      NIK
                    </label>
                    {nik.length > 0 && (
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          nik.length === 16 ? 'text-[#166534]' : 'text-[#6e6960]'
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
                    onChange={(e) => setNik(e.target.value.replace(/[^0-9]/g, ''))}
                    className="pa-soft-field font-mono tracking-[0.06em]"
                    autoComplete="off"
                    required
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-3 pt-1 text-[12.5px] leading-snug text-[#6e6960]">
                  <input
                    type="checkbox"
                    checked={gpsConsent}
                    onChange={(e) => setGpsConsent(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                      gpsConsent
                        ? 'border-[#12231d] bg-[#12231d] text-[#faf8f3]'
                        : 'border-[#c4bdb0] bg-transparent'
                    }`}
                  >
                    {gpsConsent && <Check className="h-3 w-3 stroke-[2.5]" />}
                  </span>
                  <span>Aktifkan lokasi untuk verifikasi kehadiran di pengadilan.</span>
                </label>

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.985 }}
                  disabled={busy || (meta !== null && !meta.operating.is_open)}
                  className="pa-btn-primary mt-1 flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-[14.5px]"
                >
                  <Compass className="h-4 w-4 text-[#d4b475]" />
                  {busy ? 'Memverifikasi...' : 'Ambil Nomor Antrean'}
                </motion.button>
              </form>

              <div className="mt-5 space-y-1 text-[11.5px] leading-relaxed text-[#6e6960]">
                <p>Nomor antrean menyesuaikan otomatis saat Anda tiba di pengadilan.</p>
                <p className="text-[11px] text-[#928c80]">
                  Layanan antrean {meta?.operating.open_time ?? '06:00'}–
                  {meta?.operating.close_time ?? '14:00'} WIB
                  {meta !== null && !meta.operating.is_open ? ' · Tutup' : ''}
                </p>
              </div>
            </motion.main>
          </>
        ) : (
          <>
            {/* Header Murni Pihak saat Tiket Aktif */}
            <header className="flex items-center border-b border-[#e3ddd1] px-6 py-4">
              <div className="flex items-center gap-3">
                <AdilMark />
                <div>
                  <p className="text-[13.5px] font-semibold leading-none tracking-[0.02em] text-[#12231d]">
                    ADIL
                  </p>
                  <p className="mt-1 text-[11px] text-[#6e6960]">Pengadilan Agama Sanggau</p>
                </div>
              </div>
            </header>

            <main className="flex-1 space-y-6 px-6 pb-8 pt-6">
              {errorMsg !== null && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border-l-2 border-[#a61c1c] bg-[#fdf2f2] px-3.5 py-2.5 text-xs text-[#a61c1c]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {infoMsg !== null && (
                <div
                  aria-live="polite"
                  className="flex items-start gap-2.5 border-l-2 border-[#166534] bg-[#f1f8f3] px-3.5 py-2.5 text-xs text-[#166534]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{infoMsg}</p>
                </div>
              )}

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

              {roomBoard !== null && (
                <section className="pa-animate-enter mt-2 border-t border-[#e2ded4] pt-6">
                  <div className="flex items-baseline justify-between pb-3">
                    <h2 className="text-[12px] font-medium text-[#141311]">Antrean Berjalan</h2>
                    <span className="font-mono text-[11px] text-[var(--pa-ink-muted)]">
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
                    return (
                      <ul className="divide-y divide-[#e8e4da] border-t border-[#e8e4da] text-[13px]">
                        {combined.map((row, idx) => {
                          const isSelf = row.id === entry.id;
                          return (
                            <li
                              key={row.id}
                              className={`flex items-center justify-between gap-3 py-3 ${
                                isSelf ? 'border-l-2 border-[#141311] pl-3' : ''
                              }`}
                            >
                              <div className="flex items-baseline gap-3.5">
                                <span
                                  className={`tabular-nums w-6 font-mono text-[13px] ${
                                    isSelf
                                      ? 'font-semibold text-[#141311]'
                                      : 'text-[var(--pa-ink-muted)]'
                                  }`}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div>
                                  <p className="font-medium text-[#141311]">
                                    {row.nomor_perkara}
                                    {isSelf && (
                                      <span className="ml-2 text-[11px] font-normal text-[#855e24]">
                                        &middot; Anda
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[12px] text-[var(--pa-ink-muted)]">
                                    {row.pihak_nama_masked}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`tabular-nums text-[12px] ${
                                  row.tier === 'HADIR'
                                    ? 'font-medium text-[#166534]'
                                    : 'font-mono text-[var(--pa-ink-muted)]'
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
                <SurveyStatusChip
                  rating={entry.survey_rating}
                  onOpenPopup={() => setSurveyOpen(true)}
                />
              )}
            </main>
          </>
        )}

        <footer className="flex flex-col gap-2 border-t border-[#e2ded4] px-6 py-4 text-[11px] leading-relaxed text-[var(--pa-ink-muted)] sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[#2c2925]">&copy; 2026 Pengadilan Agama Sanggau</p>
            <p className="text-[10.5px] text-[#7a7468]">
              Ahmad Mufid Bisri &amp; Tim Inovasi Pengadilan Agama Sanggau
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenLegal}
            className="w-fit shrink-0 py-0.5 text-[11px] text-[#2c2925] underline underline-offset-4"
          >
            Hak Cipta &amp; Privasi
          </button>
        </footer>
      </div>

      <QrScannerModal
        open={qrOpen}
        submitting={busy}
        onDetected={(code) => void handleQrDetected(code)}
        onClose={() => setQrOpen(false)}
      />

      <SatisfactionSurveyModal
        open={surveyOpen}
        onSubmitted={(rating) => {
          setSurveyOpen(false);
          if (entry !== null) {
            setEntry({ ...entry, survey_rating: rating });
          }
          setInfoMsg(`Terima kasih — penilaian bintang ${rating}/5 Anda tercatat.`);
        }}
        onClose={() => setSurveyOpen(false)}
      />
    </div>
  );
}
