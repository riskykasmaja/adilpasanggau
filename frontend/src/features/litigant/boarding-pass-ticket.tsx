import {
  CheckCircle2,
  Compass,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { formatDistanceId } from '../../lib/gps';
import type { LitigantEntry } from '../../types/queue';

interface BoardingPassTicketProps {
  entry: LitigantEntry;
  busy: boolean;
  autoTrack: boolean;
  onToggleAutoTrack: (checked: boolean) => void;
  onUpdateLocation: () => void;
  onOpenQr: () => void;
  onRequestAcc: () => void;
  onRefresh: () => void;
  onLeaveSession: () => void;
}

function verificationLabel(method: LitigantEntry['verification_method']): string {
  if (method === 'auto_geofence') {
    return 'Auto Geofence';
  }
  if (method === 'qr_geofence') {
    return 'QR Ruang Tunggu';
  }
  if (method === 'manual_staff') {
    return 'ACC Petugas Sidang';
  }
  return 'Menunggu Kehadiran';
}

function computeArrivalProgress(entry: LitigantEntry): number {
  if (
    entry.status === 'ARRIVED_VERIFIED' ||
    entry.status === 'IN_SESSION' ||
    entry.status === 'COMPLETED' ||
    entry.inside_geofence
  ) {
    return 100;
  }
  const clamped = Math.max(150, Math.min(15000, entry.last_distance_m));
  const ratio = 1 - Math.log(clamped / 150) / Math.log(15000 / 150);
  return Math.max(10, Math.min(92, Math.round(ratio * 100)));
}

export function BoardingPassTicket({
  entry,
  busy,
  autoTrack,
  onToggleAutoTrack,
  onUpdateLocation,
  onOpenQr,
  onRequestAcc,
  onRefresh,
  onLeaveSession,
}: BoardingPassTicketProps) {
  const isArrived = entry.status === 'ARRIVED_VERIFIED' || entry.status === 'IN_SESSION';
  const progressPct = computeArrivalProgress(entry);
  const queueText =
    entry.queue_number !== null ? String(entry.queue_number).padStart(2, '0') : '—';
  const accRequested = entry.manual_acc_requested_at !== null;

  return (
    <article className="pa-pass-shell pa-animate-enter" aria-live="polite">
      {/* Pita atas berlatar foto arsitektural travertine + garis kuningan tipis */}
      <div
        className="relative overflow-hidden border-b border-[#c9a55c]/30 bg-[#141311] px-5 py-3.5 text-[10px] font-semibold tracking-[0.16em] uppercase text-[#faf8f3]"
        style={{
          backgroundImage:
            'linear-gradient(96deg, rgba(20,19,17,0.92) 0%, rgba(20,19,17,0.72) 100%), url(/hero-atrium.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[#e6dcc6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#c9a55c]" />
            ADIL Pass &middot; PA Sanggau
          </span>
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 font-mono text-[10px] tracking-[0.06em] text-white">
            {entry.ruangan_nama}
          </span>
        </div>
      </div>

      {/* Blok Nomor Antrean Editorial + Status */}
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--pa-ink-muted)]">
              Nomor Antrean
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-editorial tabular-nums text-[84px] font-semibold leading-[0.94] tracking-[-0.045em] text-[#141311]">
                {queueText}
              </span>
              <span className="font-mono text-xs font-medium text-[var(--pa-ink-muted)]">
                / {String(entry.total_room_active).padStart(2, '0')}
              </span>
            </div>
          </div>

          <div className="pt-0.5 text-right">
            {isArrived ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bbf7d0] bg-[#f1f8f3] px-2.5 py-1 text-[11px] font-semibold text-[#166534]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
                Hadir Sah
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ead9b0] bg-[#fdf8ec] px-2.5 py-1 text-[11px] font-semibold text-[#855e24]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#a67c37]" />
                Dalam Perjalanan
              </span>
            )}
            <p className="mt-2.5 font-mono text-[12px] font-semibold tracking-tight text-[#141311]">
              {entry.nomor_perkara}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--pa-ink-muted)]">{entry.jenis_perkara}</p>
          </div>
        </div>

        {/* Jalur Progres Kedatangan Presisi (Origin -> PA Sanggau) */}
        <div className="mt-5 rounded-[11px] border border-[#ece8de] bg-[#faf8f4] px-3.5 py-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--pa-ink-muted)]">
              {isArrived
                ? 'Posisi prioritas aktif di ruang tunggu'
                : `${entry.arrived_ahead_count} pihak sah hadir di depan Anda`}
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#141311]">
              {isArrived ? 'Di Lokasi' : formatDistanceId(entry.last_distance_m)}
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isArrived ? 'bg-[#166534]' : 'bg-[#141311]'
              }`}
            />
            <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-[#e4dfd3]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isArrived ? 'bg-[#166534]' : 'bg-[#141311]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <MapPin
              className={`h-3.5 w-3.5 shrink-0 ${
                isArrived ? 'text-[#166534]' : 'text-[#a67c37]'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Garis Sobekan Tiket */}
      <div className="pa-pass-seam" aria-hidden="true">
        <div className="pa-pass-dash" />
      </div>

      {/* Detail Perkara & 3 Jalur Konfirmasi Kehadiran */}
      <div className="space-y-4 px-5 pb-5 pt-2">
        <dl className="divide-y divide-[#efece3] text-xs">
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-[var(--pa-ink-muted)]">Pihak</dt>
            <dd className="text-right font-semibold text-[#141311]">
              {entry.pihak_nama_masked}{' '}
              <span className="font-mono text-[11px] font-normal text-[var(--pa-ink-muted)]">
                ({entry.nik_masked})
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-[var(--pa-ink-muted)]">Agenda</dt>
            <dd className="text-right font-medium text-[#141311]">{entry.agenda}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 py-2.5">
            <dt className="text-[var(--pa-ink-muted)]">Konfirmasi</dt>
            <dd className="text-right font-semibold text-[#141311]">
              {verificationLabel(entry.verification_method)}
            </dd>
          </div>
        </dl>

        {isArrived && (
          <div className="flex items-center gap-2.5 rounded-[11px] border border-[#cce5d4] bg-[#f1f8f3] px-3.5 py-3 text-xs text-[#166534]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <p className="leading-snug">
              Kehadiran sah tercatat. Silakan menunggu panggilan di{' '}
              <strong className="font-semibold">{entry.ruangan_nama}</strong>.
            </p>
          </div>
        )}

        {entry.status === 'PRE_QUEUE' && (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onUpdateLocation}
              className="pa-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 px-4 py-3 text-sm"
            >
              <Compass className="h-4 w-4 text-[#c9a55c]" />
              {busy ? 'Mendeteksi Lokasi...' : 'Deteksi Lokasi (Auto Check-In)'}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={onOpenQr}
                className="pa-btn-secondary flex min-h-[46px] items-center justify-center gap-1.5 px-3 py-2 text-xs"
              >
                <QrCode className="h-3.5 w-3.5 text-[#625f58]" />
                Scan QR
              </button>

              {accRequested ? (
                <div className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-[11px] border border-[#ead9b0] bg-[#fdf8ec] px-2.5 py-2 text-center text-[11px] font-semibold text-[#855e24]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Menunggu ACC
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRequestAcc}
                  className="pa-btn-secondary flex min-h-[46px] items-center justify-center gap-1.5 px-3 py-2 text-xs"
                >
                  <UserCheck className="h-3.5 w-3.5 text-[#625f58]" />
                  Minta ACC Petugas
                </button>
              )}
            </div>

            {/* Sakelar iOS-grade untuk auto-deteksi GPS berkala */}
            <div className="flex items-center justify-between rounded-[11px] border border-[#ece8de] bg-[#faf8f4] px-3.5 py-2.5">
              <span className="text-xs text-[var(--pa-ink-muted)]">
                Auto-deteksi GPS tiap 30 detik
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={autoTrack}
                aria-label="Aktifkan auto-deteksi GPS tiap 30 detik"
                onClick={() => onToggleAutoTrack(!autoTrack)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                  autoTrack ? 'bg-[#141311]' : 'bg-[#d9d4c7]'
                }`}
              >
                <span
                  className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    autoTrack ? 'translate-x-[22px]' : 'translate-x-[3px]'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[#efece3] pt-3 text-xs">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[38px] items-center gap-1.5 font-medium text-[#141311] transition-opacity hover:opacity-75"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLeaveSession}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-[var(--pa-ink-muted)] transition-colors hover:text-[var(--pa-danger)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Sesi
          </button>
        </div>
      </div>
    </article>
  );
}
