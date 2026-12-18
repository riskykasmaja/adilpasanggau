import { motion } from 'motion/react';
import { useState } from 'react';
import {
  IconCheck,
  IconExit,
  IconLocate,
  IconPin,
  IconQrFrame,
  IconRefresh,
  IconStaffVerify,
} from '../../components/adil-icons';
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
  const [confirmLeave, setConfirmLeave] = useState(false);
  const progressPct = computeArrivalProgress(entry);
  const queueText =
    entry.queue_number !== null ? String(entry.queue_number).padStart(2, '0') : '—';
  const accRequested = entry.manual_acc_requested_at !== null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-3"
      aria-live="polite"
    >
      {/* Blok Nomor Antrean Arsitektural Clash Grotesk */}
      <div>
        <div className="flex items-center justify-between text-[11.5px]">
          <span className="font-medium text-[#676b69]">{entry.ruangan_nama}</span>
          {isArrived ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#166534]">
              <span className="h-1.5 w-1.5 bg-[#166534]" />
              Hadir Sah
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#866224]">
              <span className="h-1.5 w-1.5 bg-[#a67c32]" />
              Dalam Perjalanan
            </span>
          )}
        </div>

        <div className="mt-1.5 flex items-end justify-between gap-3">
          <div className="flex shrink-0 items-baseline gap-2">
            <span className="font-brand tabular-nums text-[68px] font-semibold leading-[0.86] tracking-[-0.04em] text-[#0e1a15]">
              {queueText}
            </span>
            <span className="whitespace-nowrap font-mono text-[12.5px] text-[#676b69]">
              / {String(entry.total_room_active).padStart(2, '0')}
            </span>
          </div>

          <div className="min-w-0 pb-0.5 text-right">
            <p className="truncate font-mono text-[12px] font-medium text-[#0e1a15]">
              {entry.nomor_perkara}
            </p>
            <p className="mt-0.5 text-[11.5px] text-[#676b69]">{entry.jenis_perkara}</p>
          </div>
        </div>

        {/* Jalur Progres Kedatangan Presisi 2px */}
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="text-[#676b69]">
              {isArrived
                ? 'Terkonfirmasi di ruang tunggu'
                : `${entry.arrived_ahead_count} pihak sah hadir di depan Anda`}
            </span>
            <span className="font-mono text-[11.5px] font-medium text-[#0e1a15]">
              {isArrived ? 'Di Lokasi' : formatDistanceId(entry.last_distance_m)}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 shrink-0 ${
                isArrived ? 'bg-[#166534]' : 'bg-[#0e1a15]'
              }`}
            />
            <div className="relative h-[2px] flex-1 overflow-hidden bg-[#e2e4e3]">
              <div
                className={`h-full transition-all duration-500 ${
                  isArrived ? 'bg-[#166534]' : 'bg-[#0e1a15]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <IconPin
              className={`h-3.5 w-3.5 shrink-0 ${
                isArrived ? 'text-[#166534]' : 'text-[#a67c32]'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Detail Perkara */}
      <dl className="divide-y divide-[#eceeed] border-y border-[#e2e4e3] text-[12.5px]">
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-[#676b69]">Nama</dt>
          <dd className="text-right font-medium text-[#0e1a15]">
            {entry.pihak_nama_masked}{' '}
            <span className="font-mono text-[11.5px] font-normal text-[#676b69]">
              ({entry.nik_masked})
            </span>
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-[#676b69]">Agenda</dt>
          <dd className="text-right text-[#0e1a15]">{entry.agenda}</dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2">
          <dt className="text-[#676b69]">Verifikasi</dt>
          <dd className="text-right font-medium text-[#0e1a15]">
            {verificationLabel(entry.verification_method)}
          </dd>
        </div>
      </dl>

      {isArrived && (
        <div className="flex items-start gap-2 border-l-2 border-[#166534] bg-[#edf7f0] px-3.5 py-2 text-[12.5px] text-[#166534]">
          <IconCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-snug">
            Kehadiran terkonfirmasi. Silakan menunggu di{' '}
            <span className="font-semibold">{entry.ruangan_nama}</span>.
          </p>
        </div>
      )}

      {entry.status === 'PRE_QUEUE' && (
        <div className="space-y-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.99 }}
            disabled={busy}
            onClick={onUpdateLocation}
            className="pa-btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-2 text-[13.5px]"
          >
            <IconLocate className="h-4 w-4 text-[#c9a252]" />
            {busy ? 'Memeriksa Lokasi...' : 'Konfirmasi Lokasi'}
          </motion.button>

          <div className="grid grid-cols-2 gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              disabled={busy}
              onClick={onOpenQr}
              className="pa-btn-secondary flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap px-3 py-1.5 text-[12px]"
            >
              <IconQrFrame className="h-4 w-4 shrink-0 text-[#4c524f]" />
              Pindai QR
            </motion.button>

            {accRequested ? (
              <div className="flex min-h-[44px] items-center justify-center gap-1.5 border border-[#c9a252] bg-[#faf7ef] px-2.5 py-1.5 text-center text-[11.5px] font-medium text-[#866224]">
                <IconCheck className="h-3.5 w-3.5 shrink-0" />
                Menunggu Petugas
              </div>
            ) : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                disabled={busy}
                onClick={onRequestAcc}
                className="pa-btn-secondary flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap px-3 py-1.5 text-[12px]"
              >
                <IconStaffVerify className="h-4 w-4 shrink-0 text-[#4c524f]" />
                ACC Petugas
              </motion.button>
            )}
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[12px] text-[#595e5c]">Deteksi kehadiran otomatis</span>
            <button
              type="button"
              role="switch"
              aria-checked={autoTrack}
              aria-label="Aktifkan deteksi kehadiran otomatis"
              onClick={() => onToggleAutoTrack(!autoTrack)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-end"
            >
              <span
                className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-[2px] border transition-colors duration-200 ${
                  autoTrack
                    ? 'border-[#0e1a15] bg-[#0e1a15]'
                    : 'border-[#c7ccca] bg-[#eef0ef]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform bg-white transition-transform duration-200 ${
                    autoTrack ? 'translate-x-[21px]' : 'translate-x-[2px]'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-0.5 text-[12px]">
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-[#0e1a15] transition-opacity hover:opacity-70"
        >
          <IconRefresh className="h-3.5 w-3.5" />
          Segarkan
        </button>
        {confirmLeave ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="inline-flex min-h-[44px] items-center px-2 text-[#595e5c] hover:text-[#0e1a15]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmLeave(false);
                onLeaveSession();
              }}
              className="inline-flex min-h-[44px] items-center font-semibold text-[var(--pa-danger)] underline underline-offset-4"
            >
              Yakin Keluar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmLeave(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[#595e5c] transition-colors hover:text-[var(--pa-danger)]"
          >
            <IconExit className="h-3.5 w-3.5" />
            Keluar Sesi
          </button>
        )}
      </div>
    </motion.article>
  );
}
