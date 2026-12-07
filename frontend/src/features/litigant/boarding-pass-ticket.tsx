import { CheckCircle2, Compass, LogOut, QrCode, RefreshCw, UserCheck } from 'lucide-react';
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
    <article className="pa-pass-shell" aria-live="polite">
      {/* Pita atas berlatar foto arsitektural travertine dengan veil obsidian elegan */}
      <div
        className="relative overflow-hidden bg-[#111110] px-5 py-3.5 text-[11px] font-medium tracking-[0.14em] uppercase text-[#faf9f6]"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(17,17,16,0.92), rgba(17,17,16,0.78)), url(/hero-atrium.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="flex items-center justify-between">
          <span>PA Sanggau</span>
          <span className="font-mono text-[#e5dccb]">{entry.ruangan_nama}</span>
        </div>
      </div>

      {/* Blok Nomor Antrean Editorial + Status */}
      <div className="px-5 pb-4 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--pa-ink-muted)]">
              Nomor Antrean
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-editorial tabular-nums text-[78px] font-semibold leading-none tracking-[-0.04em] text-[#111110]">
                {queueText}
              </span>
              <span className="font-mono text-xs font-medium text-[var(--pa-ink-muted)]">
                / {String(entry.total_room_active).padStart(2, '0')}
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

        {/* Garis Progres Kedatangan 3px Presisi */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--pa-ink-muted)]">
              {isArrived
                ? 'Sudah terkonfirmasi di area PA Sanggau'
                : `${entry.arrived_ahead_count} pihak sah hadir di depan Anda`}
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#111110]">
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

      {/* Detail Perkara & 3 Jalur Konfirmasi Kehadiran */}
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
            <dt className="text-[var(--pa-ink-muted)]">Konfirmasi</dt>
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
              {busy ? 'Mendeteksi Lokasi...' : 'Deteksi Lokasi (Auto Check-In)'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onOpenQr}
                className="pa-btn-secondary flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 text-xs"
              >
                <QrCode className="h-3.5 w-3.5" />
                Scan QR
              </button>

              {accRequested ? (
                <div className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-[#fde68a] bg-[#fffbeb] px-2.5 py-2 text-center text-[11px] font-semibold text-[#92400e]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Menunggu ACC
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRequestAcc}
                  className="pa-btn-secondary flex min-h-[44px] items-center justify-center gap-1.5 px-3 py-2 text-xs"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  Minta ACC Petugas
                </button>
              )}
            </div>

            <label className="flex min-h-[38px] cursor-pointer items-center justify-between pt-1 text-xs text-[var(--pa-ink-muted)]">
              <span>Auto-deteksi GPS tiap 30 detik</span>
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
