import { Compass, LogOut, QrCode, RefreshCw } from 'lucide-react';
import { formatDistanceId } from '../../lib/gps';
import type { LitigantEntry } from '../../types/queue';

interface BoardingPassTicketProps {
  entry: LitigantEntry;
  busy: boolean;
  autoTrack: boolean;
  onToggleAutoTrack: (checked: boolean) => void;
  onUpdateLocation: () => void;
  onOpenQr: () => void;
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
    return 'Petugas Sidang';
  }
  return 'Belum Check-In';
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
  onRefresh,
  onLeaveSession,
}: BoardingPassTicketProps) {
  const isArrived = entry.status === 'ARRIVED_VERIFIED' || entry.status === 'IN_SESSION';
  const progressPct = computeArrivalProgress(entry);
  const queueText =
    entry.queue_number !== null ? String(entry.queue_number).padStart(2, '0') : '—';

  return (
    <article className="pa-pass-shell" aria-live="polite">
      {/* Pita atas tinta obsidian datar — tegas ala tiket Swiss/Shinkansen */}
      <div className="flex items-center justify-between bg-[#111110] px-5 py-3 text-[11px] font-medium tracking-wider uppercase text-[#faf9f6]">
        <span>PA Sanggau</span>
        <span className="font-mono text-[#d4d2c9]">{entry.ruangan_nama}</span>
      </div>

      {/* Blok Nomor Antrean Hero + Status */}
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--pa-ink-muted)]">
              Nomor Antrean
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="tabular-nums text-[76px] font-bold leading-none tracking-[-0.04em] text-[#111110]">
                {queueText}
              </span>
              <span className="tabular-nums text-sm font-medium text-[var(--pa-ink-muted)]">
                / {entry.total_room_active}
              </span>
            </div>
          </div>

          <div className="text-right">
            {isArrived ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-2.5 py-1 text-xs font-semibold text-[#15803d]">
                <span className="h-2 w-2 rounded-full bg-[#15803d]" />
                Hadir Sah
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fef3c7] px-2.5 py-1 text-xs font-semibold text-[#92400e]">
                <span className="h-2 w-2 rounded-full bg-[#d97706]" />
                Dalam Perjalanan
              </span>
            )}
            <p className="mt-2 font-mono text-xs font-semibold text-[#111110]">
              {entry.nomor_perkara}
            </p>
            <p className="text-[11px] text-[var(--pa-ink-muted)]">{entry.jenis_perkara}</p>
          </div>
        </div>

        {/* Garis Progres Kedatangan 2px Minimalis */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--pa-ink-muted)]">
              {isArrived
                ? 'Sudah berada di area PA Sanggau'
                : `${entry.arrived_ahead_count} pihak sah hadir di depan Anda`}
            </span>
            <span className="tabular-nums font-semibold text-[#111110]">
              {isArrived ? 'Di lokasi' : formatDistanceId(entry.last_distance_m)}
            </span>
          </div>
          <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#e6e4dc]">
            <div
              className={`h-full transition-all duration-500 ${
                isArrived ? 'bg-[#15803d]' : 'bg-[#111110]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Garis Sobekan Tiket */}
      <div className="pa-pass-seam" aria-hidden="true">
        <div className="pa-pass-dash" />
      </div>

      {/* Detail Perkara & Aksi */}
      <div className="space-y-4 px-5 pb-5 pt-2">
        <dl className="divide-y divide-[#efede6] text-xs">
          <div className="flex items-center justify-between py-2">
            <dt className="text-[var(--pa-ink-muted)]">Pihak</dt>
            <dd className="font-semibold text-[#111110]">
              {entry.pihak_nama_masked}{' '}
              <span className="font-mono font-normal text-[var(--pa-ink-muted)]">
                ({entry.nik_masked})
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-[var(--pa-ink-muted)]">Agenda</dt>
            <dd className="font-medium text-[#111110]">{entry.agenda}</dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-[var(--pa-ink-muted)]">Validasi</dt>
            <dd className="font-semibold text-[#111110]">
              {verificationLabel(entry.verification_method)}
            </dd>
          </div>
        </dl>

        {entry.status === 'PRE_QUEUE' && (
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onUpdateLocation}
              className="pa-btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 px-4 py-3 text-sm"
            >
              <Compass className="h-4 w-4" />
              {busy ? 'Memperbarui GPS...' : 'Perbarui Lokasi (Auto Check-In)'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onOpenQr}
              className="pa-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-2.5 text-sm"
            >
              <QrCode className="h-4 w-4" />
              Pindai QR Ruang Tunggu
            </button>

            <label className="flex min-h-[40px] cursor-pointer items-center justify-between pt-1 text-xs text-[var(--pa-ink-muted)]">
              <span>Perbarui GPS otomatis tiap 30 detik</span>
              <input
                type="checkbox"
                checked={autoTrack}
                onChange={(e) => onToggleAutoTrack(e.target.checked)}
                className="h-4 w-4 accent-[#111110]"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[#efede6] pt-3 text-xs">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[38px] items-center gap-1.5 font-medium text-[#111110] hover:underline"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLeaveSession}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-[var(--pa-ink-muted)] hover:text-[var(--pa-danger)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Sesi
          </button>
        </div>
      </div>
    </article>
  );
}
