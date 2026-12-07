import { AlertTriangle, Check, CheckCircle2, Compass } from 'lucide-react';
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

/**
 * Monogram arsitektural tipis khusus identitas ADIL PA Sanggau.
 */
function AdilCrest() {
  return (
    <svg viewBox="0 0 28 28" className="h-7 w-7 shrink-0" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="6"
        fill="#111110"
        stroke="#c9a55c"
        strokeWidth="1.2"
      />
      <path
        d="M14 6.5V21.5M9 10.5H19M9.5 10.5L7.5 15.5H11.5L9.5 10.5ZM18.5 10.5L16.5 15.5H20.5L18.5 10.5ZM10.5 21.5H17.5"
        stroke="#f7f4ec"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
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
      setErrorMsg('Tuliskan nama utama Anda minimal 3 karakter (tanpa bin/binti).');
      return;
    }
    if (digitsNik.length !== 16) {
      setErrorMsg('NIK wajib tepat 16 digit angka sesuai KTP.');
      return;
    }
    if (!gpsConsent) {
      setErrorMsg('Centang persetujuan GPS agar jarak dan auto check-in dapat berjalan.');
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
            {/* Foto Arsitektural Fasad Asli PA Sanggau — Editorial Luxury (HP & Tablet) */}
            <header className="relative h-64 w-full overflow-hidden bg-[#181715] sm:h-72">
              <img
                src="/hero-atrium.jpg"
                alt="Fasad Gedung Pengadilan Agama Sanggau"
                className="h-full w-full object-cover object-center"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(20,19,17,0.58) 0%, rgba(20,19,17,0.14) 48%, rgba(249,247,242,0.72) 86%, rgba(249,247,242,1) 100%)',
                }}
              />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-4 text-white sm:px-6 sm:pt-5">
                <div className="flex items-center gap-2.5">
                  <AdilCrest />
                  <div>
                    <p className="text-sm font-bold leading-none tracking-tight">ADIL</p>
                    <p className="mt-0.5 text-[10px] tracking-[0.14em] uppercase text-white/85">
                      Pengadilan Agama Sanggau
                    </p>
                  </div>
                </div>
                <span className="rounded-full border border-white/20 bg-black/25 px-2.5 py-1 font-mono text-[10px] font-medium text-white/95">
                  {meta?.app.sidang_date ?? ''}
                </span>
              </div>

              <div className="absolute bottom-3 left-5 sm:left-6">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#e2ded4] bg-[#faf8f4]/95 px-3 py-1 text-[11px] font-medium text-[#141311] shadow-xs">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      meta?.operating.is_open ? 'bg-[#166534]' : 'bg-[#a67c37]'
                    }`}
                  />
                  {meta?.operating.is_open
                    ? `Buka hingga ${meta.operating.close_time} WIB`
                    : `Jam layanan ${meta?.operating.open_time ?? '06:00'}–${meta?.operating.close_time ?? '14:00'} WIB`}
                </span>
              </div>
            </header>

            <main className="pa-animate-enter flex-1 px-5 pb-6 pt-2 sm:px-6">

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-[11px] border border-[#fecaca] bg-[#fdf2f2] p-3 text-xs text-[#a61c1c]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {infoMsg !== null && (
                <div
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2 rounded-[11px] border border-[#cce5d4] bg-[#f1f8f3] p-3 text-xs text-[#166534]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{infoMsg}</p>
                </div>
              )}

              <h1 className="font-editorial text-[34px] font-semibold leading-[1.06] text-[#141311]">
                Ambil antrean <span className="italic font-medium text-[#855e24]">sidang.</span>
              </h1>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-[var(--pa-ink-muted)]">
                Masukkan nama utama dan NIK Anda. Nomor antrean menyesuaikan otomatis saat Anda tiba
                di pengadilan.
              </p>

              <form onSubmit={(e) => void handleRegister(e)} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="litigant-nama"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pa-ink-muted)]"
                  >
                    Nama utama (tanpa bin / binti)
                  </label>
                  <input
                    id="litigant-nama"
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Siti Aminah"
                    className="pa-input"
                    autoComplete="name"
                    required
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <label
                      htmlFor="litigant-nik"
                      className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--pa-ink-muted)]"
                    >
                      NIK (16 digit KTP)
                    </label>
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        nik.length === 16 ? 'text-[#166534]' : 'text-[var(--pa-ink-muted)]'
                      }`}
                    >
                      {nik.length}/16
                    </span>
                  </div>
                  <input
                    id="litigant-nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={nik}
                    onChange={(e) => setNik(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="610301xxxxxxxxxx"
                    className="pa-input font-mono tracking-[0.08em]"
                    autoComplete="off"
                    required
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-[11px] border border-[#e6e2d8] bg-white px-3.5 py-3 text-xs leading-relaxed text-[var(--pa-ink-muted)] transition-colors hover:border-[#cfc9bc]">
                  <input
                    type="checkbox"
                    checked={gpsConsent}
                    onChange={(e) => setGpsConsent(e.target.checked)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                      gpsConsent
                        ? 'border-[#141311] bg-[#141311] text-[#faf8f3]'
                        : 'border-[#c8c3b6] bg-[#faf8f4]'
                    }`}
                  >
                    {gpsConsent && <Check className="h-3 w-3 stroke-[2.5]" />}
                  </span>
                  <span>
                    Izinkan GPS untuk memantau jarak dan auto check-in di area PA Sanggau. Koordinat
                    dihapus otomatis setiap malam.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || (meta !== null && !meta.operating.is_open)}
                  className="pa-btn-primary mt-1 flex min-h-[52px] w-full items-center justify-center gap-2 px-5 py-3 text-sm"
                >
                  <Compass className="h-4 w-4 text-[#c9a55c]" />
                  {busy ? 'Memverifikasi...' : 'Lanjutkan dengan GPS'}
                </button>
              </form>

              <p className="mt-5 border-t border-[#e8e4da] pt-4 text-[11.5px] leading-relaxed text-[var(--pa-ink-muted)]">
                Pihak yang tiba lebih dahulu di pengadilan otomatis menempati urutan terdepan.
                Antrean manual di meja pengadilan tetap melayani seperti biasa.
              </p>
            </main>
          </>
        ) : (
          <>
            {/* Header Murni Pihak saat Tiket Aktif (tanpa tautan petugas/TV) */}
            <header className="flex items-center justify-between border-b border-[#e8e4da] bg-[#faf8f4] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <AdilCrest />
                <div>
                  <p className="text-sm font-bold leading-none text-[#141311]">ADIL</p>
                  <p className="mt-0.5 text-[10px] tracking-[0.14em] uppercase text-[var(--pa-ink-muted)]">
                    PA Sanggau
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-[#e2ded4] bg-white px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--pa-ink-muted)]">
                {entry.sidang_date}
              </span>
            </header>

            <main className="flex-1 space-y-4 px-5 pb-6 pt-5 sm:px-6">

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[11px] border border-[#fecaca] bg-[#fdf2f2] p-3 text-xs text-[#a61c1c]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {infoMsg !== null && (
                <div
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-[11px] border border-[#cce5d4] bg-[#f1f8f3] p-3 text-xs text-[#166534]"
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
                <section className="pa-animate-enter rounded-[16px] border border-[#ded9cc] bg-white px-5 py-4 shadow-[0_6px_20px_-14px_rgba(20,19,17,0.14)]">
                  <div className="flex items-center justify-between border-b border-[#efece3] pb-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#166534]" />
                      <h2 className="font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-[#141311]">
                        Antrean Berjalan
                      </h2>
                    </div>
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
                      <ul className="divide-y divide-[#efece3] text-xs">
                        {combined.map((row, idx) => {
                          const isSelf = row.id === entry.id;
                          return (
                            <li
                              key={row.id}
                              className={`flex items-center justify-between gap-3 py-2.5 ${
                                isSelf
                                  ? '-mx-2.5 rounded-[10px] bg-[#f5f2ea] px-2.5 ring-1 ring-[#e2dcd0]'
                                  : ''
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <span
                                  className={`tabular-nums w-6 font-mono text-sm font-bold ${
                                    isSelf ? 'text-[#855e24]' : 'text-[#141311]'
                                  }`}
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div>
                                  <p className="font-semibold text-[#141311]">
                                    {row.nomor_perkara}
                                    {isSelf && (
                                      <span className="ml-1.5 rounded-[4px] bg-[#141311] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#faf8f3]">
                                        ANDA
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-[var(--pa-ink-muted)]">
                                    {row.pihak_nama_masked}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`tabular-nums rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                  row.tier === 'HADIR'
                                    ? 'bg-[#f1f8f3] text-[#166534]'
                                    : 'bg-[#fdf8ec] font-mono text-[#855e24]'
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

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e4da] bg-[#faf8f4] px-5 py-3.5 text-[11px] text-[var(--pa-ink-muted)]">
          <span>&copy; 2026 PA Sanggau &middot; Ahmad Mufid Bisri &amp; Tim</span>
          <button
            type="button"
            onClick={onOpenLegal}
            className="min-h-[36px] font-medium text-[#141311] underline underline-offset-2"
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
