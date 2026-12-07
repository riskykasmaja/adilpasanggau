import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MapPin,
  Monitor,
  Scale,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, displayApi, queueApi, setStoredQueueToken } from '../../lib/api';
import { isPwaStandalone, requestCurrentPosition } from '../../lib/gps';
import type { DisplayRoom, LitigantEntry, QueueMetaResponse } from '../../types/queue';
import { BoardingPassTicket } from './boarding-pass-ticket';
import { PwaInstallBanner } from './pwa-install-banner';
import { QrScannerModal } from './qr-scanner-modal';
import { SatisfactionSurveyModal, SurveyStatusChip } from './satisfaction-survey-card';

interface LitigantPortalProps {
  onNavigateDisplay: () => void;
  onNavigateStaff: () => void;
  onOpenLegal: () => void;
}

export function LitigantPortal({
  onNavigateDisplay,
  onNavigateStaff,
  onOpenLegal,
}: LitigantPortalProps) {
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
          setInfoMsg(
            'Selamat datang di PA Sanggau! Kehadiran Anda otomatis terverifikasi (Auto Check-In Geofence).',
          );
        } else if (updated.auto_checkin_blocked_reason) {
          setErrorMsg(updated.auto_checkin_blocked_reason);
        }
      } catch {
        // Izin GPS belum diberikan saat buka ulang; tombol manual tetap tersedia.
      }
    })();
    return () => {
      alive = false;
    };
  }, [entry]);

  // Pop-up survei kepuasan otomatis muncul begitu kehadiran pihak terkonfirmasi (ARRIVED_VERIFIED).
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
            setInfoMsg('Anda memasuki area PA Sanggau — Auto Check-In berhasil!');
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
      setInfoMsg(
        res.auto_checked_in
          ? 'Identitas cocok & lokasi Anda sudah di PA Sanggau — Auto Check-In berhasil!'
          : 'Identitas cocok dengan jadwal sidang hari ini. Boarding pass antrean aktif.',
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
        setInfoMsg('Auto Check-In berhasil! Posisi Anda langsung naik ke prioritas hadir.');
      } else if (res.auto_checkin_blocked_reason) {
        setErrorMsg(res.auto_checkin_blocked_reason);
      } else {
        setInfoMsg('Lokasi perjalanan berhasil diperbarui.');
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
      setInfoMsg('Check-In QR berhasil! Urutan antrean disesuaikan otomatis.');
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const handleLeaveSession = async () => {
    setBusy(true);
    try {
      await queueApi.logoutSession();
      setEntry(null);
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
      <div className="flex min-h-screen items-center justify-center text-sm text-[var(--pa-ink-muted)]">
        Menyiapkan ADIL Check-In...
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col bg-[var(--pa-stone)] sm:py-6">
      {/* Frame Aplikasi Mobile Flagship (edge-to-edge di HP, kartu app elegan di desktop) */}
      <div className="flex flex-1 flex-col overflow-hidden bg-[var(--pa-stone)] sm:rounded-[32px] sm:border sm:border-[#d9d5cb] sm:shadow-[0_28px_70px_-20px_rgba(4,28,19,0.28)]">
        {/* Top App Bar Ringkas */}
        <header className="pa-heritage-bg flex items-center justify-between px-5 pb-3 pt-4 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--pa-gold-bright)]/70 bg-black/25">
              <Scale className="h-4 w-4 text-[var(--pa-gold-bright)]" />
            </span>
            <div>
              <p className="font-institutional text-sm font-bold leading-none">ADIL</p>
              <p className="mt-0.5 text-[10px] tracking-wider uppercase text-[#b9d7c9]">
                PA Sanggau
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onNavigateDisplay}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[11px] font-medium text-white/95 hover:bg-white/20"
            >
              <Monitor className="h-3.5 w-3.5" />
              TV
            </button>
            <button
              type="button"
              onClick={onNavigateStaff}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[11px] font-medium text-white/95 hover:bg-white/20"
            >
              <Shield className="h-3.5 w-3.5" />
              Petugas
            </button>
          </div>
        </header>

        {entry === null ? (
          <>
            {/* Radar Geofence Visual Canvas di atas Bottom Sheet */}
            <section className="pa-heritage-bg relative px-5 pb-12 pt-2 text-center text-white">
              <div className="mx-auto flex h-32 w-32 items-center justify-center">
                <svg viewBox="0 0 140 140" className="h-full w-full" aria-hidden="true">
                  <circle
                    cx="70"
                    cy="70"
                    r="58"
                    fill="none"
                    stroke="rgba(234,179,8,0.22)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r="40"
                    fill="none"
                    stroke="rgba(255,255,255,0.2)"
                    strokeWidth="1"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r="34"
                    fill="none"
                    stroke="rgba(234,179,8,0.55)"
                    strokeWidth="1.5"
                    className="pa-radar-wave"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r="34"
                    fill="none"
                    stroke="rgba(74,222,128,0.45)"
                    strokeWidth="1.5"
                    className="pa-radar-wave-delay"
                  />
                  <circle cx="70" cy="70" r="18" fill="#162644" stroke="#e5b84b" strokeWidth="2" />
                </svg>
                <MapPin className="absolute h-6 w-6 text-[var(--pa-gold-bright)]" />
              </div>

              <div className="mt-1 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-[11px] font-semibold">
                <span
                  className={`pa-live-dot ${meta?.operating.is_open ? 'text-[#4ade80]' : 'text-[#facc15]'}`}
                  aria-hidden="true"
                />
                {meta?.operating.is_open
                  ? `Buka ${meta.operating.open_time} – ${meta.operating.close_time} WIB`
                  : `Layanan ${meta?.operating.open_time ?? '06:00'} – ${meta?.operating.close_time ?? '14:00'} WIB`}
              </div>

              <h1 className="mt-3 text-2xl font-bold leading-tight text-white">
                Check-In Sidang Instan
              </h1>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-[#cce2d7]">
                Tanpa akun. Tiba lebih dahulu di pengadilan, mutlak menempati giliran terdepan.
              </p>
            </section>

            {/* Floating Bottom Sheet Check-In */}
            <main className="-mt-6 flex-1 rounded-t-[28px] bg-white px-5 pb-6 pt-5 shadow-[0_-10px_30px_rgba(4,28,19,0.16)]">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#d7e0db]" aria-hidden="true" />

              <PwaInstallBanner />

              {meta !== null && !meta.operating.is_open && (
                <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#f2d08a] bg-[#fffbeb] p-3.5 text-xs text-[var(--pa-ink)]">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pa-gold-text)]" />
                  <div>
                    <p className="font-bold text-[var(--pa-emerald-deep)]">
                      Antrean Online Dibuka {meta.operating.open_time} – {meta.operating.close_time}{' '}
                      WIB
                    </p>
                    <p className="mt-0.5 text-[var(--pa-ink-muted)]">
                      Meja antrean manual di pengadilan tetap melayani pada hari sidang.
                    </p>
                  </div>
                </div>
              )}

              {errorMsg !== null && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-[var(--pa-danger)]/40 bg-[var(--pa-danger-bg)] p-3.5 text-xs text-[var(--pa-danger)]"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{errorMsg}</p>
                </div>
              )}

              {infoMsg !== null && (
                <div
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2 rounded-2xl border border-[var(--pa-emerald)]/30 bg-[var(--pa-highlight)] p-3.5 text-xs text-[var(--pa-emerald-deep)]"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>{infoMsg}</p>
                </div>
              )}

              <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
                <div>
                  <label
                    htmlFor="litigant-nama"
                    className="mb-1.5 block text-[11px] font-bold tracking-[0.1em] uppercase text-[var(--pa-ink-muted)]"
                  >
                    Nama Utama (Tanpa Bin / Binti)
                  </label>
                  <input
                    id="litigant-nama"
                    type="text"
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="Contoh: Siti Aminah"
                    className="pa-input-tactile"
                    autoComplete="name"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="litigant-nik"
                    className="mb-1.5 block text-[11px] font-bold tracking-[0.1em] uppercase text-[var(--pa-ink-muted)]"
                  >
                    NIK KTP (16 Digit)
                  </label>
                  <input
                    id="litigant-nik"
                    type="text"
                    inputMode="numeric"
                    maxLength={16}
                    value={nik}
                    onChange={(e) => setNik(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="610301xxxxxxxxxx"
                    className="pa-input-tactile font-mono tracking-wider"
                    autoComplete="off"
                    required
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[#f5f4ef] p-3.5 text-xs leading-relaxed text-[var(--pa-ink-muted)]">
                  <input
                    type="checkbox"
                    checked={gpsConsent}
                    onChange={(e) => setGpsConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--pa-emerald-deep)]"
                  />
                  <span>
                    Izinkan GPS untuk jarak &amp; <strong>Auto Check-In</strong> di area PA
                    Sanggau. Koordinat dihapus otomatis tiap malam (UU PDP).
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || (meta !== null && !meta.operating.is_open)}
                  className="pa-btn-pill flex min-h-[54px] w-full items-center justify-center gap-2 px-6 py-3.5 text-base"
                >
                  <span>{busy ? 'Memverifikasi Identitas...' : 'Mulai Antrean Sekarang'}</span>
                  <ArrowRight className="h-4 w-4 text-[var(--pa-gold-bright)]" />
                </button>
              </form>

              {/* 3 Micro-Pill Keunggulan Ringkas */}
              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#ebeae4] pt-4 text-center text-[11px]">
                <div className="rounded-xl bg-[#f5f4ef] px-2 py-2.5">
                  <ShieldCheck className="mx-auto h-4 w-4 text-[var(--pa-emerald)]" />
                  <p className="mt-1 font-bold text-[var(--pa-ink)]">Cocok ≥80%</p>
                  <p className="text-[10px] text-[var(--pa-ink-muted)]">Verifikasi SIPP</p>
                </div>
                <div className="rounded-xl bg-[#f5f4ef] px-2 py-2.5">
                  <MapPin className="mx-auto h-4 w-4 text-[var(--pa-emerald)]" />
                  <p className="mt-1 font-bold text-[var(--pa-ink)]">Auto Check-In</p>
                  <p className="text-[10px] text-[var(--pa-ink-muted)]">Radius 150 m</p>
                </div>
                <div className="rounded-xl bg-[#f5f4ef] px-2 py-2.5">
                  <ArrowUpRight className="mx-auto h-4 w-4 text-[var(--pa-gold)]" />
                  <p className="mt-1 font-bold text-[var(--pa-ink)]">Dinamis #1</p>
                  <p className="text-[10px] text-[var(--pa-ink-muted)]">Tiba Duluan</p>
                </div>
              </div>
            </main>
          </>
        ) : (
          <main className="flex-1 space-y-4 px-4 pb-6 pt-4">
            <PwaInstallBanner />

            {errorMsg !== null && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[var(--pa-danger)]/40 bg-[var(--pa-danger-bg)] p-3 text-xs text-[var(--pa-danger)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{errorMsg}</p>
              </div>
            )}

            {infoMsg !== null && (
              <div
                aria-live="polite"
                className="flex items-start gap-2 rounded-2xl border border-[var(--pa-emerald)]/30 bg-[var(--pa-highlight)] p-3 text-xs text-[var(--pa-emerald-deep)]"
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
              onRefresh={() => void refreshStatus()}
              onLeaveSession={() => void handleLeaveSession()}
            />

            {/* Daftar Antrean Berjalan di Ruang Sidang Pihak (Transparan & Real-Time) */}
            {roomBoard !== null && (
              <section className="rounded-[20px] border border-[var(--pa-border)] bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#eceae4] pb-2.5">
                  <div>
                    <h2 className="text-sm font-bold text-[var(--pa-emerald-deep)]">
                      Daftar Antrean Berjalan
                    </h2>
                    <p className="text-[11px] text-[var(--pa-ink-muted)]">
                      {roomBoard.ruangan_nama} • Pihak tiba duluan menempati urutan terdepan
                    </p>
                  </div>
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
                    <ul className="mt-2.5 divide-y divide-[#f1f0ea] text-xs">
                      {combined.map((row, idx) => {
                        const isSelf = row.id === entry.id;
                        return (
                          <li
                            key={row.id}
                            className={`flex items-center justify-between gap-2 py-2.5 ${
                              isSelf ? 'rounded-xl bg-[#eef2f7] px-2.5 font-semibold' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                                  row.tier === 'HADIR'
                                    ? 'bg-[var(--pa-emerald-deep)] text-[var(--pa-gold-bright)]'
                                    : 'bg-[#f3f2ec] text-[var(--pa-ink-muted)]'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <div>
                                <p className="font-bold text-[var(--pa-ink)]">
                                  {row.nomor_perkara}{' '}
                                  {isSelf && (
                                    <span className="ml-1 rounded-full bg-[var(--pa-gold-bright)] px-1.5 py-0.5 text-[10px] font-extrabold text-[#070d1a]">
                                      ANDA
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-[var(--pa-ink-muted)]">
                                  {row.pihak_nama_masked}
                                </p>
                              </div>
                            </div>
                            {row.tier === 'HADIR' ? (
                              <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[10px] font-bold text-[#15803d]">
                                Hadir
                              </span>
                            ) : (
                              <span className="tabular-nums rounded-full bg-[#fef3c7] px-2 py-0.5 text-[10px] font-bold text-[#92400e]">
                                OTW {row.distance_km.toFixed(1)} km
                              </span>
                            )}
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
        )}

        {/* Footer Ringkas Hak Cipta */}
        <footer className="border-t border-[#e4e1d8] bg-[#f8f7f3] px-5 py-3 text-center text-[11px] text-[var(--pa-ink-muted)]">
          <p>&copy; 2026 PA Sanggau • Ahmad Mufid Bisri &amp; Tim Inovasi PA Sanggau</p>
          <button
            type="button"
            onClick={onOpenLegal}
            className="mt-1 inline-flex min-h-[36px] items-center font-semibold text-[var(--pa-emerald)] hover:underline"
          >
            Hak Cipta (DJKI) &amp; Privasi UU PDP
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
          setInfoMsg(`Terima kasih! Penilaian bintang ${rating}/5 Anda telah tercatat.`);
        }}
        onClose={() => setSurveyOpen(false)}
      />
    </div>
  );
}
