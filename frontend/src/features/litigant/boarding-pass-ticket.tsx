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
    <article className="pa-animate-enter space-y-6" aria-live="polite">
      {/* Blok Nomor Antrean Arsitektural — Tanpa kotak, tanpa pill */}
      <div>
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[var(--pa-ink-muted)]">{entry.ruangan_nama}</span>
          {isArrived ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#166534]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#166534]" />
              Hadir Sah
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#855e24]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#a67c37]" />
              Dalam Perjalanan
            </span>
          )}
        </div>

        <div className="mt-3 flex items-end justify-between gap-4">
          <div className="flex items-baseline gap-2.5">
            <span className="tabular-nums text-[92px] font-light leading-[0.88] tracking-[-0.055em] text-[#141311]">
              {queueText}
            </span>
            <span className="font-mono text-[13px] text-[var(--pa-ink-muted)]">
              / {String(entry.total_room_active).padStart(2, '0')}
            </span>
          </div>

          <div className="pb-1 text-right">
            <p className="font-mono text-[13px] font-medium text-[#141311]">
              {entry.nomor_perkara}
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--pa-ink-muted)]">{entry.jenis_perkara}</p>
          </div>
        </div>

        {/* Garis Progres Kedatangan 2px Langsung di Kanvas */}
        <div className="mt-6">
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-[var(--pa-ink-muted)]">
              {isArrived
                ? 'Posisi prioritas aktif di ruang tunggu'
                : `${entry.arrived_ahead_count} pihak sah hadir di depan Anda`}
            </span>
            <span className="font-mono text-[12px] font-medium text-[#141311]">
              {isArrived ? 'Di Lokasi' : formatDistanceId(entry.last_distance_m)}
            </span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isArrived ? 'bg-[#166534]' : 'bg-[#141311]'
              }`}
            />
            <div className="relative h-[2px] flex-1 overflow-hidden bg-[#e2ded4]">
              <div
                className={`h-full transition-all duration-500 ${
                  isArrived ? 'bg-[#166534]' : 'bg-[#141311]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <MapPin
              className={`h-3.5 w-3.5 shrink-0 ${
                isArrived ? 'text-[#166534]' : 'text-[#855e24]'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Detail Perkara Berbatas Hairline */}
      <dl className="divide-y divide-[#e8e4da] border-y border-[#e2ded4] text-[13px]">
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--pa-ink-muted)]">Pihak</dt>
          <dd className="text-right font-medium text-[#141311]">
            {entry.pihak_nama_masked}{' '}
            <span className="font-mono text-[12px] font-normal text-[var(--pa-ink-muted)]">
              ({entry.nik_masked})
            </span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--pa-ink-muted)]">Agenda</dt>
          <dd className="text-right text-[#141311]">{entry.agenda}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-[var(--pa-ink-muted)]">Konfirmasi</dt>
          <dd className="text-right font-medium text-[#141311]">
            {verificationLabel(entry.verification_method)}
          </dd>
        </div>
      </dl>

      {isArrived && (
        <div className="flex items-start gap-2.5 border-l-2 border-[#166534] pl-3.5 text-[13px] text-[#166534]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-snug">
            Kehadiran sah tercatat. Silakan menunggu panggilan di{' '}
            <span className="font-semibold">{entry.ruangan_nama}</span>.
          </p>
        </div>
      )}

      {entry.status === 'PRE_QUEUE' && (
        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={onUpdateLocation}
            className="pa-btn-primary flex min-h-[50px] w-full items-center justify-center gap-2 px-4 py-3 text-[14px]"
          >
            <Compass className="h-4 w-4 text-[#c9a55c]" />
            {busy ? 'Mendeteksi Lokasi...' : 'Deteksi Lokasi (Auto Check-In)'}
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={onOpenQr}
              className="pa-btn-secondary flex min-h-[46px] items-center justify-center gap-1.5 px-3 py-2 text-[13px]"
            >
              <QrCode className="h-3.5 w-3.5 text-[#625f58]" />
              Scan QR
            </button>

            {accRequested ? (
              <div className="flex min-h-[46px] items-center justify-center gap-1.5 border border-[#dfd4bc] px-2.5 py-2 text-center text-[12px] font-medium text-[#855e24]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Menunggu ACC
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={onRequestAcc}
                className="pa-btn-secondary flex min-h-[46px] items-center justify-center gap-1.5 px-3 py-2 text-[13px]"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#625f58]" />
                Minta ACC Petugas
              </button>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[12.5px] text-[var(--pa-ink-muted)]">
              Auto-deteksi GPS tiap 30 detik
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={autoTrack}
              aria-label="Aktifkan auto-deteksi GPS tiap 30 detik"
              onClick={() => onToggleAutoTrack(!autoTrack)}
              className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                autoTrack ? 'bg-[#141311]' : 'bg-[#d4cfc3]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
                  autoTrack ? 'translate-x-[21px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1 text-[12.5px]">
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex min-h-[38px] items-center gap-1.5 font-medium text-[#141311] transition-opacity hover:opacity-70"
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
    </article>
  );
}
