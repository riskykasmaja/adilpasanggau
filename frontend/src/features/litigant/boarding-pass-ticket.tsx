import {
  Building2,
  Compass,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  RefreshCw,
  Scale,
  ShieldCheck,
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
  onRefresh: () => void;
  onLeaveSession: () => void;
}

const PROGRESS_STEPS = ['Daftar', 'Perjalanan', 'Sah Tiba'] as const;

function statusPresentation(status: LitigantEntry['status']): {
  badge: string;
  headline: string;
  dotColor: string;
  step: number;
} {
  switch (status) {
    case 'IN_SESSION':
    case 'ARRIVED_VERIFIED':
      return {
        badge: 'CHECK-IN SAH',
        headline: 'Kehadiran terverifikasi — Anda di prioritas utama ruang tunggu',
        dotColor: 'text-[#4ade80]',
        step: 3,
      };
    case 'SKIPPED':
      return {
        badge: 'PANGGIL ULANG',
        headline: 'Segera melapor ke petugas ruang sidang',
        dotColor: 'text-[#facc15]',
        step: 3,
      };
    case 'COMPLETED':
      return {
        badge: 'SELESAI',
        headline: 'Antrean sidang Anda hari ini telah selesai',
        dotColor: 'text-[#9ec5b3]',
        step: 3,
      };
    case 'CANCELLED':
      return {
        badge: 'DIBATALKAN',
        headline: 'Antrean dibatalkan oleh petugas',
        dotColor: 'text-[#f87171]',
        step: 1,
      };
    default:
      return {
        badge: 'DALAM PERJALANAN',
        headline: 'Otomatis check-in saat tiba di radius pengadilan',
        dotColor: 'text-[#facc15]',
        step: 2,
      };
  }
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
  return 'Menunggu Tiba';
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
  return Math.max(14, Math.min(92, Math.round(ratio * 100)));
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
  const meta = statusPresentation(entry.status);
  const progressPct = computeArrivalProgress(entry);
  const isArrived = progressPct >= 100;
  const roomShort = entry.ruangan_nama.replace(/^Ruang\s+Sidang\s+/i, 'RS ');

  return (
    <article className="pa-pass-shell" aria-live="polite">
      {/* Stub Atas Boarding Pass: Zamrud Arsitektural + Rute Penerbangan + Nomor 84px */}
      <div className="pa-heritage-bg px-6 pb-6 pt-5 text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--pa-gold-bright)]" />
            <span className="text-[10px] font-bold tracking-[0.18em] uppercase text-[#c7ded3]">
              PA SANGGAU • PASS SIDANG
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase">
            <span className={`pa-live-dot ${meta.dotColor}`} aria-hidden="true" />
            {meta.badge}
          </span>
        </div>

        {/* Rute Visual ala Airline Boarding Pass: POSISI -> RUANG SIDANG */}
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#9fc3b2]">
              Posisi Anda
            </p>
            <p className="tabular-nums mt-0.5 text-lg font-extrabold text-white">
              {isArrived ? 'DI LOKASI' : formatDistanceId(entry.last_distance_m).toUpperCase()}
            </p>
          </div>

          <div className="flex flex-1 flex-col items-center px-1">
            <div className="flex w-full items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--pa-gold-bright)]" />
              <span className="h-[1.5px] flex-1 border-t border-dashed border-white/35" />
              <Navigation className="h-4 w-4 rotate-45 text-[var(--pa-gold-bright)]" />
              <span className="h-[1.5px] flex-1 border-t border-dashed border-white/35" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
            </div>
            <span className="mt-1 text-[10px] text-[#b4d3c4]">
              {isArrived ? 'Terverifikasi' : 'Menuju PA'}
            </span>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#9fc3b2]">
              Tujuan
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-[var(--pa-gold-bright)]">
              {roomShort}
            </p>
          </div>
        </div>

        {/* Nomor Urut Hero 84px + Nomor Perkara */}
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#9fc3b2]">
              Urutan Dinamis
            </p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="tabular-nums text-[72px] font-extrabold leading-none tracking-tight text-white">
                {entry.queue_number !== null ? `#${entry.queue_number}` : '—'}
              </span>
              <span className="text-xs font-medium text-[#b9d7c9]">
                / {entry.total_room_active}
              </span>
            </div>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#9fc3b2]">
              Perkara
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-white">{entry.nomor_perkara}</p>
            <p className="mt-0.5 text-[11px] text-[#cde3d8]">{entry.jenis_perkara}</p>
          </div>
        </div>

        <p className="mt-3 text-xs text-[#d6eae0]">{meta.headline}</p>

        {/* Stepper 3 Tahap Fokus Antrean */}
        <ol className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center text-[10px]">
          {PROGRESS_STEPS.map((label, idx) => {
            const reached = idx + 1 <= meta.step;
            return (
              <li key={label} className="flex flex-col items-center gap-1.5">
                <span
                  className={`h-1.5 w-full rounded-full ${
                    reached ? 'bg-[var(--pa-gold-bright)]' : 'bg-white/15'
                  }`}
                />
                <span className={reached ? 'font-bold text-white' : 'text-white/50'}>{label}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Lekukan Sobekan Tiket Dalam (Apple Wallet Cutout) */}
      <div className="pa-pass-seam" aria-hidden="true">
        <div className="pa-pass-dash" />
      </div>

      {/* Stub Bawah Kertas Ivory: Live Distance Bar + Detail + Tombol Pil */}
      <div className="space-y-4 bg-[var(--pa-paper)] px-6 pb-6 pt-1">
        <div className="rounded-2xl bg-[#f3f2ec] p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[var(--pa-emerald-deep)]">
              Progres Kedatangan
            </span>
            <span className="tabular-nums font-bold text-[var(--pa-ink)]">
              {isArrived ? 'Di Area Pengadilan' : `${formatDistanceId(entry.last_distance_m)}`}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-[var(--pa-emerald)]" />
            <div className="relative h-2 flex-1 rounded-full bg-[#d8e3dd]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isArrived ? 'bg-[var(--pa-emerald)]' : 'bg-[var(--pa-gold)]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
              <span
                className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${
                  isArrived ? 'bg-[var(--pa-emerald)]' : 'bg-[var(--pa-gold-bright)]'
                }`}
                style={{ left: `${progressPct}%` }}
              />
            </div>
            <Building2 className="h-4 w-4 shrink-0 text-[var(--pa-emerald-deep)]" />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--pa-ink-muted)]">
            <span>
              {entry.status === 'PRE_QUEUE'
                ? `${entry.arrived_ahead_count} pihak sah tiba di depan`
                : 'Prioritas hadir aktif'}
            </span>
            <span className="tabular-nums">
              {entry.last_ping_at ? `${entry.last_ping_at.slice(11, 16)} WIB` : '-'}
            </span>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[#e6ebe8] py-3.5 text-xs">
          <div>
            <dt className="text-[10px] font-bold tracking-[0.12em] uppercase text-[var(--pa-ink-muted)]">
              Pihak
            </dt>
            <dd className="mt-0.5 font-bold text-[var(--pa-ink)]">{entry.pihak_nama_masked}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-[0.12em] uppercase text-[var(--pa-ink-muted)]">
              NIK Tersamar
            </dt>
            <dd className="mt-0.5 font-mono font-semibold text-[var(--pa-ink)]">
              {entry.nik_masked}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-[0.12em] uppercase text-[var(--pa-ink-muted)]">
              Agenda
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--pa-ink)]">{entry.agenda}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-[10px] font-bold tracking-[0.12em] uppercase text-[var(--pa-ink-muted)]">
              <ShieldCheck className="h-3 w-3 text-[var(--pa-emerald)]" />
              Validasi
            </dt>
            <dd className="mt-0.5 font-bold text-[var(--pa-emerald-deep)]">
              {verificationLabel(entry.verification_method)}
            </dd>
          </div>
        </dl>

        {entry.status === 'PRE_QUEUE' && (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={onUpdateLocation}
              className="pa-btn-pill flex min-h-[50px] w-full items-center justify-center gap-2 px-5 py-3 text-sm"
            >
              <Compass className="h-4 w-4 text-[var(--pa-gold-bright)]" />
              {busy ? 'Memperbarui GPS...' : 'Perbarui Lokasi & Auto Check-In'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={onOpenQr}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-[#b9cdc2] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--pa-emerald-deep)] transition-colors hover:bg-[var(--pa-highlight)]"
            >
              <QrCode className="h-4 w-4" />
              Pindai QR Ruang Tunggu
            </button>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl bg-[#f3f2ec] px-3.5 py-2 text-xs">
              <span className="font-medium text-[var(--pa-ink)]">
                Auto-pantau GPS tiap 30 detik
              </span>
              <input
                type="checkbox"
                checked={autoTrack}
                onChange={(e) => onToggleAutoTrack(e.target.checked)}
                className="h-4 w-4 accent-[var(--pa-emerald-deep)]"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 text-xs">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[40px] items-center gap-1.5 font-semibold text-[var(--pa-emerald)] hover:underline"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLeaveSession}
            className="inline-flex min-h-[40px] items-center gap-1.5 font-medium text-[var(--pa-ink-muted)] hover:text-[var(--pa-danger)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Sesi
          </button>
        </div>
      </div>
    </article>
  );
}
