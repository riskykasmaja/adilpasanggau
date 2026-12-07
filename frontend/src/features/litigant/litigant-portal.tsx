import { AlertTriangle, CheckCircle2, Clock, Navigation, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, queueApi, setStoredQueueToken } from '../../lib/api';
import { isPwaStandalone, requestCurrentPosition } from '../../lib/gps';
import type { LitigantEntry, QueueMetaResponse } from '../../types/queue';
import { BoardingPassTicket } from './boarding-pass-ticket';
import { PwaInstallBanner } from './pwa-install-banner';
import { QrScannerModal } from './qr-scanner-modal';
import { SatisfactionSurveyCard } from './satisfaction-survey-card';

export function LitigantPortal() {
  const [meta, setMeta] = useState<QueueMetaResponse | null>(null);
  const [entry, setEntry] = useState<LitigantEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [nama, setNama] = useState('');
  const [nik, setNik] = useState('');
  const [gpsConsent, setGpsConsent] = useState(false);
  const [autoTrack, setAutoTrack] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const autoCheckedOnOpenRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await queueApi.getStatus();
      setEntry(res.entry);
    } catch (err) {
      if (err instanceof ApiError && err.status === 304) {
        return;
      }
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    }
  }, []);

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
  }, []);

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
            'Selamat datang di Pengadilan Agama Sanggau! Kehadiran Anda otomatis terverifikasi (Auto Check-In Geofence).',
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
            setInfoMsg(
              'Anda telah memasuki area Pengadilan Agama Sanggau — Auto Check-In berhasil!',
            );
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
      setErrorMsg('Mohon centang persetujuan penggunaan lokasi GPS untuk antrean hari ini.');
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
          ? 'Identitas cocok dan lokasi Anda sudah di PA Sanggau — Auto Check-In berhasil!'
          : 'Identitas cocok dengan jadwal sidang hari ini. Tiket antrean dinamis aktif.',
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
        setInfoMsg(
          'Anda telah berada di area Pengadilan — Auto Check-In berhasil dan posisi naik ke prioritas hadir!',
        );
      } else if (res.auto_checkin_blocked_reason) {
        setErrorMsg(res.auto_checkin_blocked_reason);
      } else {
        setInfoMsg('Lokasi perjalanan Anda berhasil diperbarui.');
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
      setInfoMsg('Check-In QR berhasil! Urutan antrean Anda disesuaikan otomatis.');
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
      autoCheckedOnOpenRef.current = false;
      setInfoMsg(null);
      setErrorMsg(null);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-[var(--pa-ink-muted)]">
        Memuat layanan antrean sidang...
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Hero Band ala LifeSG / KAI Access ketika belum memiliki tiket aktif */}
      {entry === null && (
        <section className="pa-heritage-bg border-b-2 border-[var(--pa-gold-bright)] px-4 pb-12 pt-6 text-white">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-black/20 px-2.5 py-1 text-[11px] font-semibold">
                <span
                  className={`pa-live-dot ${meta?.operating.is_open ? 'text-[#4ade80]' : 'text-[#ffb300]'}`}
                  aria-hidden="true"
                />
                {meta?.operating.is_open
                  ? `Layanan Dibuka (${meta.operating.open_time} – ${meta.operating.close_time} WIB)`
                  : `Jam Layanan Online: ${meta?.operating.open_time ?? '06:00'} – ${meta?.operating.close_time ?? '14:00'} WIB`}
              </div>
              <h1 className="mt-2.5 text-2xl font-bold leading-snug sm:text-3xl">
                Antrean Sidang Dinamis Berbasis Lokasi
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#d4eae0] sm:text-sm">
                Daftar tanpa akun cukup dengan Nama utama &amp; NIK. Tiba sah lebih dahulu di
                Pengadilan Agama Sanggau, mutlak menempati giliran terdepan.
              </p>
            </div>
            <div className="hidden items-center gap-2 rounded-[4px] border border-white/15 bg-black/20 px-4 py-2.5 text-xs lg:flex">
              <Clock className="h-4 w-4 text-[var(--pa-gold-bright)]" />
              <div>
                <p className="text-[11px] text-[#b9d9ca]">Tanggal Sidang</p>
                <p className="tabular-nums font-bold">{meta?.app.sidang_date ?? '-'}</p>
              </div>
            </div>
          </div>
        </section>
      )}

      <div
        className={`mx-auto w-full max-w-6xl px-4 pb-8 ${entry === null ? '-mt-7' : 'pt-6'}`}
      >
        <PwaInstallBanner />

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {meta !== null && !meta.operating.is_open && entry === null && (
              <div className="mb-3 rounded-[4px] border border-[var(--pa-gold)] bg-[#fffbeb] p-3.5 text-xs text-[var(--pa-ink)] shadow-sm">
                <p className="font-bold text-[var(--pa-emerald-deep)]">
                  Pendaftaran Antrean Online Sedang Ditutup
                </p>
                <p className="mt-0.5 text-[var(--pa-ink-muted)]">
                  Dibuka setiap hari sidang pukul{' '}
                  <strong>
                    {meta.operating.open_time} – {meta.operating.close_time} WIB
                  </strong>
                  . Antrean manual di meja petugas pengadilan tetap melayani seperti biasa.
                </p>
              </div>
            )}

            {errorMsg !== null && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2.5 rounded-[4px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-3 text-sm text-[var(--pa-danger)]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{errorMsg}</p>
              </div>
            )}

            {infoMsg !== null && (
              <div
                aria-live="polite"
                className="mb-3 flex items-start gap-2.5 rounded-[4px] border border-[var(--pa-emerald)] bg-[var(--pa-highlight)] p-3 text-sm text-[var(--pa-emerald-deep)]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{infoMsg}</p>
              </div>
            )}

            {entry === null ? (
              <section className="pa-card p-5 sm:p-6">
                <div className="border-l-4 border-[var(--pa-gold)] pl-3">
                  <h2 className="text-lg font-bold text-[var(--pa-emerald-deep)]">
                    Mulai Ambil Nomor Antrean
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
                    Masukkan Nama utama (tanpa bin/binti) dan NIK 16 digit sesuai KTP.
                  </p>
                </div>

                <form onSubmit={(e) => void handleRegister(e)} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="litigant-nama" className="mb-1 block text-sm font-semibold">
                      Nama Lengkap (Tanpa Bin / Binti)
                    </label>
                    <input
                      id="litigant-nama"
                      type="text"
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Contoh: Siti Aminah"
                      className="pa-input"
                      autoComplete="name"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="litigant-nik" className="mb-1 block text-sm font-semibold">
                      Nomor Induk Kependudukan (NIK — 16 Digit)
                    </label>
                    <input
                      id="litigant-nik"
                      type="text"
                      inputMode="numeric"
                      maxLength={16}
                      value={nik}
                      onChange={(e) => setNik(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="610301xxxxxxxxxx"
                      className="pa-input font-mono tracking-wider"
                      autoComplete="off"
                      required
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-[4px] border border-[var(--pa-border)] bg-[var(--pa-highlight)] p-3 text-xs leading-relaxed text-[var(--pa-ink)]">
                    <input
                      type="checkbox"
                      checked={gpsConsent}
                      onChange={(e) => setGpsConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[var(--pa-emerald)]"
                    />
                    <span>
                      Saya menyetujui pengiriman lokasi GPS untuk antrean &amp; auto check-in
                      sidang hari ini. Koordinat tidak dibagikan ke pihak lain dan dihapus otomatis
                      setiap malam (UU PDP No. 27/2022).
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy || (meta !== null && !meta.operating.is_open)}
                    className="pa-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 py-3 text-base"
                  >
                    <Navigation className="h-4 w-4" />
                    {busy ? 'Memverifikasi Identitas & GPS...' : 'Aktifkan GPS & Mulai Antrean'}
                  </button>
                </form>
              </section>
            ) : (
              <div className="space-y-4">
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
                <SatisfactionSurveyCard
                  existingRating={entry.survey_rating}
                  onSubmitted={(rating) => setEntry({ ...entry, survey_rating: rating })}
                />
              </div>
            )}
          </div>

          <aside className="space-y-4 lg:col-span-5">
            <div className="pa-card p-5">
              <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
                Alur Antrean Dinamis ADIL
              </h2>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--pa-ink-muted)]">
                <li className="flex gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--pa-emerald)] font-bold text-white">
                    1
                  </span>
                  <span>
                    Daftar dari rumah/perjalanan memakai <strong>Nama utama + NIK</strong>{' '}
                    (kecocokan ≥ 80% ke jadwal sidang hari ini di server).
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--pa-emerald)] font-bold text-white">
                    2
                  </span>
                  <span>
                    Pantau jarak perjalanan secara langsung di tiket digital. Saat tiba di radius PA
                    Sanggau, sistem langsung menjalankan <strong>Auto Check-In Geofence</strong>.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--pa-emerald)] font-bold text-white">
                    3
                  </span>
                  <span>
                    <strong>Urutan Mutlak Adil:</strong> Pihak yang sah tiba lebih dahulu menempati
                    giliran terdepan di atas pihak yang masih dalam perjalanan.
                  </span>
                </li>
                <li className="flex gap-2.5">
                  <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-[var(--pa-gold)] font-bold text-white">
                    4
                  </span>
                  <span>
                    Jalur antrean manual di meja petugas pengadilan tetap berjalan normal bagi pihak
                    yang membutuhkan.
                  </span>
                </li>
              </ol>
            </div>

            <div className="pa-card border-l-4 border-l-[var(--pa-emerald)] bg-[var(--pa-highlight)] p-4 text-xs text-[var(--pa-ink)]">
              <p className="flex items-center gap-1.5 font-bold text-[var(--pa-emerald-deep)]">
                <ShieldCheck className="h-4 w-4 text-[var(--pa-emerald)]" />
                Pelindungan Data Pribadi (UU PDP No. 27/2022)
              </p>
              <p className="mt-1 leading-relaxed text-[var(--pa-ink-muted)]">
                NIK hanya disimpan sebagai sidik kriptografi (HMAC), daftar perkara SIPP tidak
                pernah dibuka ke publik, nama pada TV ruang tunggu disamarkan, dan koordinat GPS
                dihapus otomatis setiap malam.
              </p>
            </div>
          </aside>
        </div>
      </div>

      <QrScannerModal
        open={qrOpen}
        submitting={busy}
        onDetected={(code) => void handleQrDetected(code)}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
