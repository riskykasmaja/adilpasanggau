import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, displayApi } from '../../lib/api';
import { ensureMonoFont } from '../../lib/load-fonts';
import type { DisplayBoardResponse } from '../../types/queue';

function formatSidangDateId(isoDate: string | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return '';
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  if (y === undefined || m === undefined || d === undefined) {
    return isoDate;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

interface QrMatrixData {
  size: number;
  cells: Array<{ x: number; y: number }>;
  cutoutStart: number;
  cutoutSize: number;
}

function isFinderCell(row: number, col: number, size: number): boolean {
  const topLeft = row < 7 && col < 7;
  const topRight = row < 7 && col >= size - 7;
  const bottomLeft = row >= size - 7 && col < 7;
  return topLeft || topRight || bottomLeft;
}

function buildQrMatrix(value: string): QrMatrixData | null {
  if (value === '') {
    return null;
  }
  const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const cutoutSize = Math.max(5, Math.floor(size * 0.2));
  const oddCutout = cutoutSize % 2 === size % 2 ? cutoutSize : cutoutSize - 1;
  const cutoutStart = Math.floor((size - oddCutout) / 2);
  const cutoutEnd = cutoutStart + oddCutout;

  const cells: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (isFinderCell(row, col, size)) {
        continue;
      }
      if (row >= cutoutStart && row < cutoutEnd && col >= cutoutStart && col < cutoutEnd) {
        continue;
      }
      if (qr.modules.get(row, col) === 1) {
        cells.push({ x: col, y: row });
      }
    }
  }
  return { size, cells, cutoutStart, cutoutSize: oddCutout };
}

/**
 * Layar TV Ruang Tunggu berstandar 10-Foot TV UI dengan QR Code Dinamis bespoke
 * (Error Correction Level H, modul rounded #062c1e, aksen emas #b47b00, monogram ADIL).
 */
export function DisplayBoard() {
  const [board, setBoard] = useState<DisplayBoardResponse | null>(null);
  const [countdown, setCountdown] = useState<number>(45);
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [liveTimeLabel, setLiveTimeLabel] = useState<string>('--:--:-- WIB');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [consecutiveErrors, setConsecutiveErrors] = useState<number>(0);
  const inFlightRef = useRef<boolean>(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;
      try {
        const data = await displayApi.getBoard();
        if (!alive) {
          return;
        }
        setBoard(data);
        setCountdown(data.qr.expires_in);
        if (window.location.search.includes('kiosk=')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
        if (data.server_time) {
          const iso = data.server_time.replace(' ', 'T') + '+07:00';
          const parsed = Date.parse(iso);
          if (!Number.isNaN(parsed)) {
            setServerOffsetMs(parsed - Date.now());
          }
        }
        setErrorMsg(null);
        setConsecutiveErrors(0);
      } catch (err) {
        if (err instanceof ApiError && err.status === 304) {
          if (alive) {
            setConsecutiveErrors(0);
            setErrorMsg(null);
          }
          return;
        }
        if (alive) {
          setConsecutiveErrors((prev) => prev + 1);
          if (err instanceof Error) {
            setErrorMsg(err.message);
          }
        }
      } finally {
        inFlightRef.current = false;
      }
    };

    void load();
    const pollId = window.setInterval(() => {
      void load();
    }, 4000);
    return () => {
      alive = false;
      window.clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    ensureMonoFont();
    const updateClock = () => {
      const now = new Date(Date.now() + serverOffsetMs);
      const formatted = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      }).format(now);
      setLiveTimeLabel(`${formatted} WIB`);
    };
    updateClock();
    const tick = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 1));
      updateClock();
    }, 1000);
    return () => {
      window.clearInterval(tick);
    };
  }, [serverOffsetMs]);

  const qrCodeValue = board?.qr.code ?? '';
  const qrMatrix = useMemo(() => buildQrMatrix(qrCodeValue), [qrCodeValue]);

  const progressPct =
    board !== null ? Math.max(0, Math.min(100, (countdown / board.qr.step_seconds) * 100)) : 0;
  const formattedDate = formatSidangDateId(board?.sidang_date);
  const stepSeconds = board?.qr.step_seconds ?? 45;
  const quietZone = 2.5;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090b0a] text-[#faf9f6]">
      {/* Latar Ambient Foto Gedung PA Sanggau Redup (Vignette ringan di sisi kanan agar kaca QR terasa transparan) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src="/hero-atrium.webp"
          alt=""
          className="h-full w-full scale-105 object-cover object-[54%_38%] opacity-[0.23] blur-[1.5px] saturate-[0.72]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 75% 48%, rgba(9, 11, 10, 0.36) 0%, rgba(9, 11, 10, 0.72) 48%, rgba(9, 11, 10, 0.95) 100%)',
          }}
        />
      </div>

      {/* Header 10-Foot TV UI */}
      <header className="pa-display-header relative z-10 shrink-0 pt-4 sm:pt-6">
        <div className="mx-auto flex w-[92vw] max-w-[1440px] items-end justify-between gap-4 border-b border-white/10 pb-3.5 sm:pb-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <img
              src="/brand/adil-mark-icon.png"
              alt="Logo ADIL"
              width={48}
              height={48}
              className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
            />
            <span
              className="h-8 w-px shrink-0 bg-gradient-to-b from-[#c9a252] via-[#c9a252]/45 to-transparent"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase leading-none tracking-[0.22em] text-[#c9a252]">
                {board?.satker ?? 'Pengadilan Agama Sanggau'}
              </p>
              <p className="font-brand mt-1.5 truncate text-xl font-semibold leading-none tracking-[0.02em] text-[#faf9f6] sm:text-2xl">
                ADIL &middot; Check-In Kehadiran
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <p className="font-mono text-3xl font-semibold leading-none tracking-tight text-[#faf9f6] tabular-nums lg:text-4xl">
              {liveTimeLabel}
            </p>
            {formattedDate !== '' && (
              <p className="mt-1 text-xs text-[#a2a8a5] sm:text-sm">{formattedDate}</p>
            )}
          </div>
        </div>
      </header>

      {/* Konten Utama 2-Kolom Skala TV */}
      <main className="pa-display-main relative z-10 mx-auto flex min-h-0 w-[92vw] max-w-[1440px] flex-1 flex-col items-center justify-center gap-6 overflow-hidden py-4 md:flex-row md:justify-between md:gap-12 lg:gap-16">
        {errorMsg !== null && (
          <div
            role="alert"
            className="border-l-2 border-[#ef4444] bg-[#ef4444]/15 px-4 py-2 text-xs text-[#fecaca] sm:text-sm md:absolute md:top-3 md:left-0"
          >
            {errorMsg}
          </div>
        )}

        <div className="pa-display-steps hidden max-w-[620px] min-w-0 text-left md:block">
          <div className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.22em] text-[#c9a252]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#22c55e]" aria-hidden="true" />
            <span>Verifikasi Kehadiran Otomatis</span>
          </div>
          <h1 className="font-brand mt-3 text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-[#faf9f6] lg:text-5xl">
            Pindai QR untuk
            <span className="block font-normal text-[#b3b8b5]">Konfirmasi Sidang</span>
          </h1>
          <p className="mt-3.5 text-base leading-relaxed text-[#a2a8a5] lg:text-lg">
            Kode QR berganti otomatis setiap {stepSeconds} detik demi menjaga keabsahan kehadiran Anda di ruang tunggu.
          </p>

          <ol className="mt-7 divide-y divide-white/10 border-y border-white/10 text-lg lg:text-xl">
            <li className="flex items-baseline gap-4 py-3.5">
              <span className="font-mono text-base font-semibold tabular-nums text-[#c9a252] lg:text-lg">01</span>
              <span className="text-[#e6eae8]">
                Buka portal <strong className="font-semibold text-[#faf9f6]">ADIL</strong> pada ponsel Anda
              </span>
            </li>
            <li className="flex items-baseline gap-4 py-3.5">
              <span className="font-mono text-base font-semibold tabular-nums text-[#c9a252] lg:text-lg">02</span>
              <span className="text-[#e6eae8]">
                Ketuk tombol <strong className="font-semibold text-[#faf9f6]">Pindai QR</strong> di kartu antrean
              </span>
            </li>
            <li className="flex items-baseline gap-4 py-3.5">
              <span className="font-mono text-base font-semibold tabular-nums text-[#c9a252] lg:text-lg">03</span>
              <span className="text-[#e6eae8]">
                Arahkan kamera ke bingkai QR &mdash; status berubah <strong className="font-semibold text-[#faf9f6]">Sah Tiba</strong>
              </span>
            </li>
          </ol>
        </div>

        {/* Panel Kaca Gelap Smoked Obsidian Minimalis (Tanpa Teks Redundan) */}
        <div
          className={`pa-display-card relative w-full max-w-[430px] shrink-0 rounded-[6px] border border-white/15 border-t border-t-[#c9a252] bg-[#080a08]/50 p-5 backdrop-blur-sm transition-opacity duration-300 sm:p-6 lg:max-w-[460px] ${
            consecutiveErrors >= 3 ? 'opacity-60' : 'opacity-100'
          }`}
        >
          {consecutiveErrors >= 3 && (
            <div
              role="status"
              className="mb-3 rounded-[4px] border border-[#ef4444]/40 bg-[#ef4444]/15 px-3 py-1.5 text-center text-xs font-medium text-[#fecaca]"
            >
              Koneksi terputus &mdash; mencoba ulang...
            </div>
          )}
          <div className="pa-display-qr relative mx-auto aspect-square w-full max-w-[min(390px,52dvh,76vw)] p-3">
            <span className="pointer-events-none absolute top-0 left-0 h-4 w-4 border-t-2 border-l-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute top-0 right-0 h-4 w-4 border-t-2 border-r-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute right-0 bottom-0 h-4 w-4 border-r-2 border-b-2 border-[#c9a252]" aria-hidden="true" />

            <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[3px] bg-[#f6f4ee] ring-1 ring-white/15">
              {qrMatrix !== null ? (
                <>
                  <svg
                    viewBox={`0 0 ${qrMatrix.size + quietZone * 2} ${qrMatrix.size + quietZone * 2}`}
                    role="img"
                    aria-label={`QR Check-In Dinamis PA Sanggau, pembaruan otomatis dalam ${countdown} detik`}
                    className="h-full w-full"
                    shapeRendering="geometricPrecision"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={qrMatrix.size + quietZone * 2}
                      height={qrMatrix.size + quietZone * 2}
                      fill="#f6f4ee"
                    />

                    {/* 3 Finder Patterns Geometris (#062c1e + Emas Hangat #a87d28) */}
                    {[
                      { x: 0, y: 0 },
                      { x: qrMatrix.size - 7, y: 0 },
                      { x: 0, y: qrMatrix.size - 7 },
                    ].map((pos) => (
                      <g key={`${pos.x}-${pos.y}`}>
                        <rect
                          x={pos.x + quietZone + 0.5}
                          y={pos.y + quietZone + 0.5}
                          width={6}
                          height={6}
                          rx={0.95}
                          ry={0.95}
                          fill="none"
                          stroke="#062c1e"
                          strokeWidth={1}
                        />
                        <rect
                          x={pos.x + quietZone + 2}
                          y={pos.y + quietZone + 2}
                          width={3}
                          height={3}
                          rx={0.45}
                          ry={0.45}
                          fill="#a87d28"
                        />
                      </g>
                    ))}

                    {/* Modul Data Menyatu Padat (#062c1e solid, tanpa gradasi) */}
                    {qrMatrix.cells.map((cell) => (
                      <rect
                        key={`${cell.x}-${cell.y}`}
                        x={cell.x + quietZone - 0.015}
                        y={cell.y + quietZone - 0.015}
                        width={1.03}
                        height={1.03}
                        rx={0.2}
                        ry={0.2}
                        fill="#062c1e"
                      />
                    ))}
                  </svg>

                  {/* Logo ADIL Asli dalam Wadah #062c1e + Border Emas Tipis + Halo #f6f4ee Simetris */}
                  <div
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <div className="flex h-[16.5%] w-[16.5%] items-center justify-center rounded-[6px] border border-[#c9a252]/75 bg-[#062c1e] p-1 ring-[5px] ring-[#f6f4ee]">
                      <img
                        src="/brand/adil-mark-icon.png"
                        alt=""
                        className="h-[72%] w-[72%] object-contain"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <span className="text-sm text-[#4b5563]">Memuat kode QR...</span>
              )}
            </div>
          </div>

          <div
            role="progressbar"
            aria-label={`Pembaruan otomatis dalam ${countdown} detik`}
            aria-valuemin={0}
            aria-valuemax={stepSeconds}
            aria-valuenow={countdown}
            className="mx-auto mt-3.5 h-1.5 w-full max-w-[min(390px,52dvh,76vw)] px-3"
          >
            <div className="h-full w-full overflow-hidden rounded-[2px] bg-white/15">
              <div
                className="h-full rounded-[2px] bg-[#c9a252] transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <p className="mt-1 max-w-[380px] text-center text-xs leading-relaxed text-[#a2a8a5] md:hidden">
          Buka <span className="font-medium text-[#faf9f6]">ADIL</span> di ponsel Anda, ketuk{' '}
          <span className="font-medium text-[#faf9f6]">Pindai QR</span>, lalu arahkan kamera ke
          layar ini.
        </p>
      </main>

      {/* Footer Bantuan Tipis */}
      <footer className="relative z-10 shrink-0 border-t border-white/10 bg-[#09090b]/75 px-6 py-3 backdrop-blur-sm">
        <div className="mx-auto flex w-[92vw] max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs text-[#a1a1aa] sm:text-sm">
          <p>
            Tidak membawa ponsel atau kendala pemindaian? Silakan lapor ke Petugas PTSP / Meja Informasi.
          </p>
          <span className="inline-flex shrink-0 items-center gap-2 font-medium text-[#d4d4d8]">
            <span className="h-2 w-2 rounded-full bg-[#22c55e]" aria-hidden="true" />
            Sistem Aktif &middot; PA Sanggau
          </span>
        </div>
      </footer>
    </div>
  );
}
