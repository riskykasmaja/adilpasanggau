import {
  Building2,
  Compass,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  RefreshCw,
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

const PROGRESS_STEPS = ['Daftar', 'Perjalanan', 'Sah Tiba', 'Sidang'] as const;

function statusPresentation(status: LitigantEntry['status']): {
  badge: string;
  subtext: string;
  dotColor: string;
  step: number;
} {
  switch (status) {
    case 'IN_SESSION':
      return {
        badge: 'SEDANG DISIDANGKAN',
        subtext: 'Silakan segera memasuki ruang sidang sekarang.',
        dotColor: 'text-[#4ade80]',
        step: 4,
      };
    case 'ARRIVED_VERIFIED':
      return {
        badge: 'SAH TIBA DI PENGADILAN',
        subtext: 'Kehadiran terverifikasi — posisi Anda berada pada kelompok prioritas utama.',
        dotColor: 'text-[#4ade80]',
        step: 3,
      };
    case 'SKIPPED':
      return {
        badge: 'TERTUNDA / PANGGIL ULANG',
        subtext: 'Segera melapor kepada petugas ruang sidang.',
        dotColor: 'text-[#ffb300]',
        step: 3,
      };
    case 'COMPLETED':
      return {
        badge: 'SIDANG SELESAI',
        subtext: 'Terima kasih telah menggunakan layanan ADIL PA Sanggau.',
        dotColor: 'text-[#9ec5b3]',
        step: 4,
      };
    case 'CANCELLED':
      return {
        badge: 'DIBATALKAN',
        subtext: 'Antrean ini dibatalkan. Koordinasikan dengan petugas.',
        dotColor: 'text-[#f87171]',
        step: 1,
      };
    default:
      return {
        badge: 'DALAM PERJALANAN (OTW)',
        subtext: 'Setibanya di radius pengadilan, aplikasi otomatis check-in ke prioritas hadir.',
        dotColor: 'text-[#ffb300]',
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
  return 'Menunggu Tiba';
}

/**
 * Menghitung persentase progres jalur perjalanan menuju gedung PA Sanggau (100% saat di dalam geofence).
 */
function computeArrivalProgress(entry: LitigantEntry): number {
  if (
    entry.status === 'ARRIVED_VERIFIED' ||
    entry.status === 'IN_SESSION' ||
    entry.status === 'COMPLETED' ||
    entry.inside_geofence
  ) {
    return 100;
  }
  // Pemetaan logaritmik halus agar progres tetap terasa jelas baik dari 15 km maupun 400 m.
  const clamped = Math.max(150, Math.min(15000, entry.last_distance_m));
  const ratio = 1 - Math.log(clamped / 150) / Math.log(15000 / 150);
  return Math.max(12, Math.min(92, Math.round(ratio * 100)));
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

  return (
    <article className="pa-ticket-shell" aria-live="polite">
      {/* Bagian Atas Tiket: Hijau Zamrud Dalam + Motif Halus + Nomor Hero Raksasa */}
      <div className="pa-heritage-bg border-b-2 border-[var(--pa-gold-bright)] p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 rounded-[3px] border border-white/20 bg-black/20 px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase">
            <span className={`pa-live-dot ${meta.dotColor}`} aria-hidden="true" />
            {meta.badge}
          </span>
          <span className="rounded-[3px] bg-[var(--pa-gold-bright)] px-2.5 py-1 text-xs font-extrabold text-[var(--pa-emerald-obsidian)]">
            {entry.ruangan_nama}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-widest uppercase text-[#b9d9ca]">
              Nomor Urut Dinamis
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="tabular-nums text-6xl font-extrabold leading-none tracking-tight text-white sm:text-7xl">
                {entry.queue_number !== null ? `#${entry.queue_number}` : '—'}
              </span>
              <span className="text-xs text-[#cde3d8]">
                dari <strong>{entry.total_room_active}</strong> antrean aktif
              </span>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-wider text-[#b9d9ca]">Nomor Perkara</p>
            <p className="font-mono text-base font-bold text-[var(--pa-gold-bright)] sm:text-lg">
              {entry.nomor_perkara}
            </p>
            <p className="text-xs text-[#d6eae0]">
              {entry.jenis_perkara} •{' '}
              {entry.pihak_role === 'pihak1' ? 'Penggugat / Pemohon' : 'Tergugat / Termohon'}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-[#d8ece2]">{meta.subtext}</p>

        {/* Stepper 4 Tahap di dalam stub atas tiket */}
        <ol className="mt-4 grid grid-cols-4 gap-2 border-t border-white/15 pt-3.5 text-center text-[11px]">
          {PROGRESS_STEPS.map((label, idx) => {
            const num = idx + 1;
            const reached = num <= meta.step;
            return (
              <li key={label} className="flex flex-col items-center gap-1">
                <span
                  className={`tabular-nums flex h-6 w-6 items-center justify-center rounded-[3px] text-[11px] font-bold ${
                    reached
                      ? 'bg-[var(--pa-gold-bright)] text-[var(--pa-emerald-obsidian)]'
                      : 'border border-white/25 bg-white/10 text-white/60'
                  }`}
                >
                  {num}
                </span>
                <span className={reached ? 'font-semibold text-white' : 'text-white/55'}>
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Garis Sobekan Tiket Berlekuk Samping (Notched Perforation) */}
      <div className="pa-ticket-seam" aria-hidden="true">
        <div className="pa-ticket-dash" />
      </div>

      {/* Bagian Bawah Tiket: Kertas Hangat + Live Distance Bar ala Grab/KAI + Aksi */}
      <div className="space-y-4 bg-[var(--pa-paper)] px-5 pb-5 pt-1">
        {/* Live Distance Arrival Tracker Bar */}
        <div className="rounded-[4px] border border-[var(--pa-border)] bg-white p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pa-emerald-deep)]">
              <Navigation className="h-3.5 w-3.5 text-[var(--pa-emerald)]" />
              Pelacakan Kedatangan GPS
            </span>
            <span className="tabular-nums font-bold text-[var(--pa-emerald-deep)]">
              {isArrived ? 'Tiba di PA Sanggau' : `${formatDistanceId(entry.last_distance_m)} lagi`}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--pa-border)] bg-[var(--pa-highlight)] text-[var(--pa-emerald)]">
              <MapPin className="h-3.5 w-3.5" />
            </span>

            <div className="relative h-2.5 flex-1 rounded-full bg-[#e3ece7]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isArrived ? 'bg-[var(--pa-emerald)]' : 'bg-[var(--pa-gold)]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
              <span
                className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm transition-all duration-500 ${
                  isArrived ? 'bg-[var(--pa-emerald)]' : 'bg-[var(--pa-gold-bright)]'
                }`}
                style={{ left: `${progressPct}%` }}
              />
            </div>

            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                isArrived
                  ? 'border-[var(--pa-emerald)] bg-[var(--pa-emerald)] text-white'
                  : 'border-[var(--pa-emerald)] bg-white text-[var(--pa-emerald)]'
              }`}
              title="Pengadilan Agama Sanggau"
            >
              <Building2 className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--pa-ink-muted)]">
            <span>
              {entry.status === 'PRE_QUEUE'
                ? `${entry.arrived_ahead_count} pihak sudah sah tiba di depan Anda`
                : 'Berada pada prioritas hadir ruang sidang'}
            </span>
            <span>
              GPS: {entry.last_ping_at ? `${entry.last_ping_at.slice(11, 16)} WIB` : '-'}
            </span>
          </div>
        </div>

        {/* Grid Metadata Perkara & Validasi */}
        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
            <dt className="text-[11px] text-[var(--pa-ink-muted)]">Identitas Tersamar</dt>
            <dd className="mt-0.5 font-bold text-[var(--pa-ink)]">{entry.pihak_nama_masked}</dd>
            <dd className="font-mono text-[11px] text-[var(--pa-ink-muted)]">{entry.nik_masked}</dd>
          </div>

          <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
            <dt className="flex items-center gap-1 text-[11px] text-[var(--pa-ink-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--pa-emerald)]" />
              Metode Validasi
            </dt>
            <dd className="mt-0.5 font-bold text-[var(--pa-emerald-deep)]">
              {verificationLabel(entry.verification_method)}
            </dd>
            <dd className="text-[11px] text-[var(--pa-ink-muted)]">Agenda: {entry.agenda}</dd>
          </div>
        </dl>

        {/* Tombol Aksi saat Pra-Antrean */}
        {entry.status === 'PRE_QUEUE' && (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onUpdateLocation}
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
              onClick={onOpenQr}
              className="pa-btn-secondary flex min-h-[44px] w-full items-center justify-center gap-2 py-2 text-sm"
            >
              <QrCode className="h-4 w-4" />
              Pindai QR Dinamis Ruang Tunggu
            </button>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-[4px] border border-[var(--pa-border)] bg-white px-3 py-2 text-xs">
              <span className="text-[var(--pa-ink)]">
                Auto-pantau GPS tiap 30 detik (saat layar terbuka)
              </span>
              <input
                type="checkbox"
                checked={autoTrack}
                onChange={(e) => onToggleAutoTrack(e.target.checked)}
                className="h-4 w-4 accent-[var(--pa-emerald)]"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[var(--pa-border)] pt-3 text-xs">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex min-h-[40px] items-center gap-1.5 font-semibold text-[var(--pa-emerald)] hover:underline"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan Urutan
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLeaveSession}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-[var(--pa-ink-muted)] hover:text-[var(--pa-danger)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar Sesi
          </button>
        </div>
      </div>
    </article>
  );
}
