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
import { useCallback, useEffect, useState } from 'react';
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
} {
  switch (status) {
    case 'IN_SESSION':
      return {
        label: 'SEDANG DISIDANGKAN',
        desc: 'Silakan segera memasuki ruang sidang yang ditentukan.',
        tone: 'border-[var(--pa-emerald)] bg-[var(--pa-emerald)] text-white',
      };
    case 'ARRIVED_VERIFIED':
      return {
        label: 'SAH TIBA DI PENGADILAN',
        desc: 'Kehadiran Anda telah terverifikasi. Posisi Anda berada pada kelompok prioritas utama ruang sidang.',
        tone: 'border-[var(--pa-emerald)] bg-[var(--pa-highlight)] text-[var(--pa-emerald-deep)]',
      };
    case 'SKIPPED':
      return {
        label: 'TERTUNDA / DIPANGGIL ULANG',
        desc: 'Mohon segera melapor ke petugas ruang sidang.',
        tone: 'border-[var(--pa-gold)] bg-[#fffbeb] text-[var(--pa-gold-text)]',
      };
    case 'COMPLETED':
      return {
        label: 'SIDANG SELESAI',
        desc: 'Terima kasih telah menggunakan layanan Antrean Sidang Dinamis PA Sanggau.',
        tone: 'border-[var(--pa-border)] bg-white text-[var(--pa-ink-muted)]',
      };
    case 'CANCELLED':
      return {
        label: 'DIBATALKAN',
        desc: 'Antrean ini telah dibatalkan. Silakan koordinasi dengan petugas sidang.',
        tone: 'border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]',
      };
    default:
      return {
        label: 'PRA-ANTREAN (DALAM PERJALANAN)',
        desc: 'Posisi sementara dapat bergeser jika pihak lain tiba dan check-in lebih dulu di Pengadilan.',
        tone: 'border-[var(--pa-gold)] bg-[#fffbeb] text-[var(--pa-gold-text)]',
      };
  }
}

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

  // Polling status antrean dinamis setiap 5 detik saat memiliki sesi aktif.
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

  // Mode pantau GPS berkala saat layar tetap terbuka (setiap 30 detik bila diaktifkan pihak).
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
        } catch {
          // Kegagalan GPS berkala sementara diabaikan; pihak tetap dapat menekan tombol manual.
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
      setErrorMsg('Tuliskan nama lengkap minimal 3 karakter sesuai jadwal sidang.');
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
      setInfoMsg('Identitas cocok dengan jadwal sidang hari ini. Nomor pra-antrean aktif.');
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
      setInfoMsg(
        res.entry?.inside_geofence
          ? 'Lokasi diperbarui: Anda sudah berada di area Pengadilan. Silakan pindai QR ruang tunggu untuk check-in.'
          : 'Lokasi perjalanan Anda berhasil diperbarui.',
      );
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
        'Check-In berhasil! Kehadiran Anda di Pengadilan telah sah dan urutan antrean disesuaikan otomatis.',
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
    <div className="mx-auto w-full max-w-xl px-4 py-6">
      <PwaInstallBanner />

      {meta !== null && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pa-border)] pb-3 text-xs text-[var(--pa-ink-muted)]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--pa-emerald-deep)]">
            <Clock className="h-3.5 w-3.5" />
            Jam Antrean Online: {meta.operating.open_time} – {meta.operating.close_time} WIB
          </span>
          <span
            className={`rounded-[3px] px-2 py-0.5 font-semibold ${
              meta.operating.is_open
                ? 'bg-[var(--pa-highlight)] text-[var(--pa-emerald)]'
                : 'bg-[var(--pa-danger-bg)] text-[var(--pa-danger)]'
            }`}
          >
            {meta.operating.is_open ? 'Layanan Dibuka' : 'Di Luar Jam Layanan'}
          </span>
        </div>
      )}

      {errorMsg !== null && (
        <div className="mb-4 flex items-start gap-2.5 rounded-[4px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-3.5 text-sm text-[var(--pa-danger)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{errorMsg}</p>
        </div>
      )}

      {infoMsg !== null && (
        <div className="mb-4 flex items-start gap-2.5 rounded-[4px] border border-[var(--pa-emerald)] bg-[var(--pa-highlight)] p-3.5 text-sm text-[var(--pa-emerald-deep)]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{infoMsg}</p>
        </div>
      )}

      {entry === null ? (
        <section className="pa-card p-5 sm:p-6">
          <div className="border-l-4 border-[var(--pa-gold)] pl-3">
            <h1 className="text-xl font-bold text-[var(--pa-emerald-deep)]">
              Ambil Antrean Sidang Dinamis
            </h1>
            <p className="mt-1 text-sm text-[var(--pa-ink-muted)]">
              Tanpa perlu membuat akun. Masukkan Nama dan NIK Anda, lalu izinkan lokasi GPS.
            </p>
          </div>

          <form onSubmit={(e) => void handleRegister(e)} className="mt-5 space-y-4">
            <div>
              <label htmlFor="litigant-nama" className="mb-1 block text-sm font-semibold">
                Nama Lengkap Sesuai KTP / Panggilan Sidang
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
              <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
                NIK hanya diverifikasi di server terhadap jadwal sidang hari ini dan tidak pernah
                disimpan dalam bentuk polos (UU PDP No. 27/2022).
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-[4px] border border-[var(--pa-border)] bg-[var(--pa-highlight)] p-3 text-xs leading-relaxed text-[var(--pa-ink)]">
              <input
                type="checkbox"
                checked={gpsConsent}
                onChange={(e) => setGpsConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--pa-emerald)]"
              />
              <span>
                Saya menyetujui pengiriman lokasi GPS perangkat untuk pendaftaran dan pemantauan
                kedatangan sidang hari ini. Koordinat GPS tidak dibagikan ke pihak lain dan dihapus
                otomatis setiap akhir hari sidang.
              </span>
            </label>

            <button
              type="submit"
              disabled={busy || (meta !== null && !meta.operating.is_open)}
              className="pa-btn-primary flex w-full items-center justify-center gap-2 py-3 text-base"
            >
              <Navigation className="h-4 w-4" />
              {busy ? 'Memverifikasi Identitas & GPS...' : 'Aktifkan GPS & Mulai Antrean'}
            </button>
          </form>

          <div className="mt-5 space-y-2 border-t border-[var(--pa-border)] pt-4 text-xs text-[var(--pa-ink-muted)]">
            <p className="font-semibold text-[var(--pa-emerald-deep)]">
              Cara Kerja Antrean Dinamis:
            </p>
            <ol className="list-decimal space-y-1 pl-4">
              <li>
                Daftar dari rumah/perjalanan untuk masuk <strong>Pra-Antrean</strong> dan ketahui
                ruang sidang Anda.
              </li>
              <li>
                Anda dapat memperbarui posisi GPS selama perjalanan menuju Pengadilan Agama
                Sanggau.
              </li>
              <li>
                Setibanya di pengadilan, pindai <strong>QR Dinamis Ruang Tunggu</strong> (atau
                konfirmasi ke petugas). Pihak yang tiba sah lebih dahulu{' '}
                <strong>mutlak menempati urutan terdepan</strong>.
              </li>
              <li>
                Bila data belum cocok atau mengalami kendala perangkat, pendaftaran antrean manual
                di meja petugas tetap melayani seperti biasa.
              </li>
            </ol>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          {(() => {
            const badge = statusBadgeMeta(entry.status);
            return (
              <div className={`rounded-[4px] border p-4 ${badge.tone}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide uppercase">{badge.label}</span>
                  <span className="text-xs font-medium">{entry.ruangan_nama}</span>
                </div>
                <p className="mt-1 text-xs opacity-90">{badge.desc}</p>
              </div>
            );
          })()}

          <div className="pa-card p-5">
            <div className="grid grid-cols-1 items-center gap-4 border-b border-[var(--pa-border)] pb-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--pa-ink-muted)]">
                  Urutan Dinamis Saat Ini
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="tabular-nums text-5xl font-extrabold text-[var(--pa-emerald-deep)]">
                    {entry.queue_number !== null ? `#${entry.queue_number}` : '—'}
                  </span>
                  <span className="text-xs text-[var(--pa-ink-muted)]">
                    dari {entry.total_room_active} aktif
                  </span>
                </div>
                {entry.status === 'PRE_QUEUE' && (
                  <p className="mt-1 text-xs text-[var(--pa-gold-text)]">
                    {entry.arrived_ahead_count} pihak sudah sah tiba di depan Anda.
                  </p>
                )}
              </div>

              <div className="space-y-1.5 border-t border-[var(--pa-border)] pt-3 text-sm sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                <p className="font-bold text-[var(--pa-emerald-deep)]">{entry.nomor_perkara}</p>
                <p className="text-xs text-[var(--pa-ink-muted)]">
                  {entry.jenis_perkara} • {entry.pihak_role === 'pihak1' ? 'Penggugat / Pemohon' : 'Tergugat / Termohon'}
                </p>
                <p className="text-xs text-[var(--pa-ink)]">
                  Pihak: <strong>{entry.pihak_nama_masked}</strong> ({entry.nik_masked})
                </p>
                <p className="text-xs text-[var(--pa-ink-muted)]">Agenda: {entry.agenda}</p>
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
                  {entry.inside_geofence ? 'Di dalam radius check-in' : 'Masih di luar radius pengadilan'}
                </p>
              </div>

              <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
                <span className="flex items-center gap-1 text-[var(--pa-ink-muted)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--pa-emerald)]" />
                  Validasi Kehadiran
                </span>
                <p className="mt-1 text-sm font-bold text-[var(--pa-emerald-deep)]">
                  {entry.verification_method === 'qr_geofence'
                    ? 'QR + Geofence'
                    : entry.verification_method === 'manual_staff'
                      ? 'Petugas Sidang'
                      : 'Belum Check-In'}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--pa-ink-muted)]">
                  Update GPS: {entry.last_ping_at ? entry.last_ping_at.slice(11, 16) + ' WIB' : '-'}
                </p>
              </div>
            </div>

            {entry.status === 'PRE_QUEUE' && (
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setQrOpen(true)}
                  className="pa-btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm"
                >
                  <QrCode className="h-4 w-4" />
                  Check-In di Pengadilan (Pindai QR Ruang Tunggu)
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdateLocation()}
                  className="pa-btn-secondary flex w-full items-center justify-center gap-2 py-2.5 text-sm"
                >
                  <Compass className="h-4 w-4" />
                  {busy ? 'Memperbarui GPS...' : 'Perbarui Lokasi Perjalanan (GPS)'}
                </button>

                <label className="flex cursor-pointer items-center justify-between rounded-[3px] border border-[var(--pa-border)] px-3 py-2 text-xs">
                  <span className="text-[var(--pa-ink)]">
                    Perbarui GPS otomatis tiap 30 detik (saat layar terbuka)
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
                className="inline-flex items-center gap-1 font-medium text-[var(--pa-emerald)] hover:underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Segarkan Urutan
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLeaveSession()}
                className="inline-flex items-center gap-1 text-[var(--pa-ink-muted)] hover:text-[var(--pa-danger)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar Sesi Perangkat
              </button>
            </div>
          </div>

          <SatisfactionSurveyCard
            existingRating={entry.survey_rating}
            onSubmitted={(rating) => setEntry({ ...entry, survey_rating: rating })}
          />
        </section>
      )}

      <QrScannerModal
        open={qrOpen}
        submitting={busy}
        onDetected={(code) => void handleQrDetected(code)}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}
