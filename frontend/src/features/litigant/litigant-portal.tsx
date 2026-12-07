import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, queueApi, setStoredQueueToken } from '../../lib/api';
import { formatDistanceId, isPwaStandalone, requestCurrentPosition } from '../../lib/gps';
import type { LitigantEntry, QueueMetaResponse } from '../../types/queue';
import { PwaInstallBanner } from './pwa-install-banner';
import { QrScannerModal } from './qr-scanner-modal';
import { SatisfactionSurveyCard } from './satisfaction-survey-card';

function statusBadgeMeta(status: LitigantEntry['status']): {
  label: string;
  desc: string;
  tone: string;
  step: number;
} {
  switch (status) {
    case 'IN_SESSION':
      return {
        label: 'SEDANG DISIDANGKAN',
        desc: 'Silakan segera memasuki ruang sidang yang ditentukan.',
        tone: 'border-[var(--pa-emerald)] bg-[var(--pa-emerald)] text-white',
        step: 4,
      };
    case 'ARRIVED_VERIFIED':
      return {
        label: 'SAH TIBA DI PENGADILAN',
        desc: 'Kehadiran Anda telah terverifikasi dan menempati kelompok prioritas utama.',
        tone: 'border-[var(--pa-emerald)] bg-[var(--pa-highlight)] text-[var(--pa-emerald-deep)]',
        step: 3,
      };
    case 'SKIPPED':
      return {
        label: 'TERTUNDA / DIPANGGIL ULANG',
        desc: 'Mohon segera melapor ke petugas ruang sidang.',
        tone: 'border-[var(--pa-gold)] bg-[#fffbeb] text-[var(--pa-gold-text)]',
        step: 3,
      };
    case 'COMPLETED':
      return {
        label: 'SIDANG SELESAI',
        desc: 'Terima kasih telah menggunakan layanan ADIL Pengadilan Agama Sanggau.',
        tone: 'border-[var(--pa-border)] bg-white text-[var(--pa-ink-muted)]',
        step: 4,
      };
    case 'CANCELLED':
      return {
        label: 'DIBATALKAN',
        desc: 'Antrean ini telah dibatalkan. Silakan koordinasi dengan petugas sidang.',
        tone: 'border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]',
        step: 1,
      };
    default:
      return {
        label: 'PRA-ANTREAN (DALAM PERJALANAN)',
        desc: 'Setibanya di radius pengadilan, aplikasi akan check-in otomatis atau lewat QR ruang tunggu.',
        tone: 'border-[var(--pa-gold)] bg-[#fffbeb] text-[var(--pa-gold-text)]',
        step: 2,
      };
  }
}

function verificationLabel(method: LitigantEntry['verification_method']): string {
  if (method === 'auto_geofence') {
    return 'Auto Geofence';
  }
  if (method === 'qr_geofence') {
    return 'QR + Geofence';
  }
  if (method === 'manual_staff') {
    return 'Petugas Sidang';
  }
  return 'Belum Check-In';
}

const PROGRESS_STEPS = ['Daftar', 'Perjalanan', 'Sah Tiba', 'Sidang'] as const;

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
        // Baca token sesi harian dari URL hash (#ticket=...) tanpa mengirimnya ke server/log, lalu bersihkan URL.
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

  // Auto check-in halus 1 kali saat pihak membuka aplikasi kembali di area koordinat pengadilan.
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
            'Selamat datang di Pengadilan Agama Sanggau! Kehadiran Anda otomatis terverifikasi (Auto Check-In Geofence) dan urutan disesuaikan.',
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
          // Kegagalan GPS berkala diabaikan sementara.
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
      setErrorMsg('Tuliskan nama utama Anda minimal 3 karakter (tanpa perlu menulis bin/binti).');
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
          ? 'Identitas cocok dan lokasi Anda sudah di Pengadilan Agama Sanggau — Auto Check-In berhasil!'
          : 'Identitas cocok dengan jadwal sidang hari ini. Nomor pra-antrean aktif.',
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
          'Anda telah berada di area Pengadilan — Auto Check-In berhasil dan posisi langsung naik ke prioritas hadir!',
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
      setInfoMsg(
        'Check-In QR berhasil! Kehadiran Anda di Pengadilan telah sah dan urutan disesuaikan otomatis.',
      );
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
    <div className="mx-auto w-full max-w-6xl px-4 py-5">
      <PwaInstallBanner />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Kolom utama: Form Pendaftaran atau Tiket Digital Sidang */}
        <div className="lg:col-span-7">
          {meta !== null && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--pa-border)] bg-white px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--pa-emerald-deep)]">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                Jam Antrean Online: <strong>{meta.operating.open_time} – {meta.operating.close_time} WIB</strong>
              </span>
              <span
                className={`rounded-[3px] px-2 py-0.5 font-semibold ${
                  meta.operating.is_open
                    ? 'bg-[var(--pa-highlight)] text-[var(--pa-emerald)]'
                    : 'bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]'
                }`}
              >
                {meta.operating.is_open ? 'Layanan Dibuka' : 'Layanan Tutup'}
              </span>
            </div>
          )}

          {meta !== null && !meta.operating.is_open && entry === null && (
            <div className="mb-3 rounded-[4px] border border-[var(--pa-gold)] bg-[#fffbeb] p-3.5 text-xs text-[var(--pa-ink)]">
              <p className="font-bold text-[var(--pa-emerald-deep)]">
                Pendaftaran Antrean Online Sedang Ditutup
              </p>
              <p className="mt-0.5 text-[var(--pa-ink-muted)]">
                Silakan kembali pada pukul{' '}
                <strong>
                  {meta.operating.open_time} – {meta.operating.close_time} WIB
                </strong>
                . Pendaftaran antrean manual di meja petugas pengadilan tetap melayani pada hari
                sidang.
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
            <section className="pa-card p-5">
              <div className="border-l-4 border-[var(--pa-gold)] pl-3">
                <h1 className="text-xl font-bold text-[var(--pa-emerald-deep)]">
                  Ambil Antrean Sidang Dinamis
                </h1>
                <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
                  Tanpa akun/login. Masukkan Nama utama (tanpa bin/binti) dan NIK 16 digit, lalu
                  izinkan GPS.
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
                    Saya menyetujui pengiriman lokasi GPS untuk antrean &amp; auto check-in sidang
                    hari ini. Koordinat tidak dibagikan ke pihak lain dan dihapus otomatis setiap
                    akhir hari sidang (UU PDP No. 27/2022).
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
            <section className="space-y-4" aria-live="polite">
              {(() => {
                const badge = statusBadgeMeta(entry.status);
                return (
                  <div className="pa-card overflow-hidden">
                    {/* Pita Status & Stepper 4 Tahap ala QueueSG */}
                    <div className={`border-b p-4 ${badge.tone}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold tracking-wide uppercase">
                          {badge.label}
                        </span>
                        <span className="text-xs font-semibold">{entry.ruangan_nama}</span>
                      </div>
                      <p className="mt-1 text-xs opacity-90">{badge.desc}</p>
                    </div>

                    <div className="border-b border-[var(--pa-border)] bg-white px-4 py-3">
                      <ol className="grid grid-cols-4 gap-2 text-center text-[11px]">
                        {PROGRESS_STEPS.map((label, idx) => {
                          const num = idx + 1;
                          const done = num <= badge.step;
                          return (
                            <li key={label} className="flex flex-col items-center gap-1">
                              <span
                                className={`tabular-nums flex h-6 w-6 items-center justify-center rounded-[3px] text-[11px] font-bold ${
                                  done
                                    ? 'bg-[var(--pa-emerald)] text-white'
                                    : 'border border-[var(--pa-border)] bg-[var(--pa-canvas)] text-[var(--pa-ink-muted)]'
                                }`}
                              >
                                {num}
                              </span>
                              <span
                                className={
                                  done
                                    ? 'font-semibold text-[var(--pa-emerald-deep)]'
                                    : 'text-[var(--pa-ink-muted)]'
                                }
                              >
                                {label}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    {/* Tiket Digital Nomor Hero dengan Garis Perforasi */}
                    <div className="p-5">
                      <div className="grid grid-cols-1 items-center gap-4 border-b-2 border-dashed border-[var(--pa-border)] pb-4 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--pa-ink-muted)]">
                            Urutan Dinamis Saat Ini
                          </p>
                          <div className="mt-1 flex items-baseline gap-2">
                            <span className="tabular-nums text-6xl font-extrabold leading-none text-[var(--pa-emerald-deep)]">
                              {entry.queue_number !== null ? `#${entry.queue_number}` : '—'}
                            </span>
                            <span className="text-xs text-[var(--pa-ink-muted)]">
                              dari {entry.total_room_active} aktif
                            </span>
                          </div>
                          {entry.status === 'PRE_QUEUE' && (
                            <p className="mt-1.5 text-xs font-medium text-[var(--pa-gold-text)]">
                              {entry.arrived_ahead_count} pihak sudah sah tiba di depan Anda.
                            </p>
                          )}
                        </div>

                        <div className="space-y-1.5 border-t border-[var(--pa-border)] pt-3 text-sm sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                          <p className="font-bold text-[var(--pa-emerald-deep)]">
                            {entry.nomor_perkara}
                          </p>
                          <p className="text-xs text-[var(--pa-ink-muted)]">
                            {entry.jenis_perkara} •{' '}
                            {entry.pihak_role === 'pihak1'
                              ? 'Penggugat / Pemohon'
                              : 'Tergugat / Termohon'}
                          </p>
                          <p className="text-xs text-[var(--pa-ink)]">
                            Pihak: <strong>{entry.pihak_nama_masked}</strong> ({entry.nik_masked})
                          </p>
                          <p className="text-xs text-[var(--pa-ink-muted)]">
                            Agenda: {entry.agenda}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-[3px] border border-[var(--pa-border)] bg-[var(--pa-highlight)] p-3">
                          <span className="flex items-center gap-1 text-[var(--pa-ink-muted)]">
                            <MapPin className="h-3.5 w-3.5 text-[var(--pa-emerald)]" />
                            Jarak ke Pengadilan
                          </span>
                          <p className="tabular-nums mt-1 text-base font-bold text-[var(--pa-emerald-deep)]">
                            {formatDistanceId(entry.last_distance_m)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--pa-ink-muted)]">
                            {entry.inside_geofence
                              ? 'Di dalam radius PA Sanggau'
                              : 'Di luar radius check-in'}
                          </p>
                        </div>

                        <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
                          <span className="flex items-center gap-1 text-[var(--pa-ink-muted)]">
                            <ShieldCheck className="h-3.5 w-3.5 text-[var(--pa-emerald)]" />
                            Validasi Kehadiran
                          </span>
                          <p className="mt-1 text-sm font-bold text-[var(--pa-emerald-deep)]">
                            {verificationLabel(entry.verification_method)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--pa-ink-muted)]">
                            GPS: {entry.last_ping_at ? entry.last_ping_at.slice(11, 16) + ' WIB' : '-'}
                          </p>
                        </div>
                      </div>

                      {entry.status === 'PRE_QUEUE' && (
                        <div className="mt-4 space-y-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateLocation()}
                            className="pa-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 py-2.5 text-sm"
                          >
                            <Compass className="h-4 w-4" />
                            {busy
                              ? 'Memperbarui GPS...'
                              : 'Perbarui Lokasi (Auto Check-In di Pengadilan)'}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setQrOpen(true)}
                            className="pa-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 py-2 text-sm"
                          >
                            <QrCode className="h-4 w-4" />
                            Atau Pindai QR Dinamis Ruang Tunggu
                          </button>

                          <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-[3px] border border-[var(--pa-border)] px-3 py-2 text-xs">
                            <span className="text-[var(--pa-ink)]">
                              Auto-pantau GPS tiap 30 detik (saat layar terbuka)
                            </span>
                            <input
                              type="checkbox"
                              checked={autoTrack}
                              onChange={(e) => setAutoTrack(e.target.checked)}
                              className="h-4 w-4 accent-[var(--pa-emerald)]"
                            />
                          </label>
                        </div>
                      )}

                      <div className="mt-4 flex items-center justify-between border-t border-[var(--pa-border)] pt-3 text-xs">
                        <button
                          type="button"
                          onClick={() => void refreshStatus()}
                          className="inline-flex min-h-[40px] items-center gap-1 font-medium text-[var(--pa-emerald)] hover:underline"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Segarkan Urutan
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleLeaveSession()}
                          className="inline-flex min-h-[40px] items-center gap-1 text-[var(--pa-ink-muted)] hover:text-[var(--pa-danger)]"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          Keluar Sesi
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <SatisfactionSurveyCard
                existingRating={entry.survey_rating}
                onSubmitted={(rating) => setEntry({ ...entry, survey_rating: rating })}
              />
            </section>
          )}
        </div>

        {/* Kolom pendamping kanan (Desktop 2 kolom ala GOV.UK / di bawah pada Mobile) */}
        <aside className="space-y-4 lg:col-span-5">
          <div className="pa-card p-5">
            <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
              Cara Kerja Antrean Dinamis ADIL
            </h2>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--pa-ink-muted)]">
              <li className="flex gap-2.5">
                <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[var(--pa-highlight)] font-bold text-[var(--pa-emerald)]">
                  1
                </span>
                <span>
                  Daftar dari rumah/perjalanan dengan <strong>Nama utama + NIK</strong>. Sistem
                  mencocokkan jadwal sidang hari ini secara otomatis di server (ambang ≥ 80%).
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[var(--pa-highlight)] font-bold text-[var(--pa-emerald)]">
                  2
                </span>
                <span>
                  Saat Anda tiba di radius area Pengadilan Agama Sanggau, aplikasi langsung
                  melakukan <strong>Auto Check-In Geofence</strong> (atau pindai QR Ruang Tunggu
                  bila diperlukan).
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[var(--pa-highlight)] font-bold text-[var(--pa-emerald)]">
                  3
                </span>
                <span>
                  <strong>Urutan Mutlak Adil:</strong> Pihak yang sah tiba lebih dahulu di
                  pengadilan mutlak menempati urutan terdepan di atas pihak yang masih dalam
                  perjalanan.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="tabular-nums flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[var(--pa-highlight)] font-bold text-[var(--pa-emerald)]">
                  4
                </span>
                <span>
                  Bila data belum cocok atau mengalami kendala perangkat, antrean manual di meja
                  petugas pengadilan tetap berjalan seperti biasa.
                </span>
              </li>
            </ol>
          </div>

          <div className="pa-card border-l-4 border-l-[var(--pa-emerald)] bg-[var(--pa-highlight)] p-4 text-xs text-[var(--pa-ink)]">
            <p className="font-bold text-[var(--pa-emerald-deep)]">
              Jaminan Privasi &amp; Keamanan (UU PDP No. 27/2022)
            </p>
            <p className="mt-1 leading-relaxed text-[var(--pa-ink-muted)]">
              NIK tidak pernah disimpan polos (hanya hash kriptografi), daftar perkara SIPP tidak
              pernah dibuka ke publik, nama di layar TV disamarkan, dan koordinat GPS dihapus
              otomatis setiap malam.
            </p>
          </div>
        </aside>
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
