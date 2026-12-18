import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { ApiError, displayApi } from '../../lib/api';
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

/**
 * Layar TV Ruang Tunggu 100% QR Check-In Murni (tanpa opsi/tombol lain),
 * diselaraskan penuh dengan palet Deep Pine, Champagne Gold, dan tipografi ADIL.
 */
export function DisplayBoard() {
  const [board, setBoard] = useState<DisplayBoardResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(45);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const data = await displayApi.getBoard();
        if (!alive) {
          return;
        }
        setBoard(data);
        setCountdown(data.qr.expires_in);
        setErrorMsg(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 304) {
          return;
        }
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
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
    const tick = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);
    return () => {
      window.clearInterval(tick);
    };
  }, []);

  const qrCodeValue = board?.qr.code ?? '';
  useEffect(() => {
    if (qrCodeValue === '') {
      return;
    }
    let alive = true;
    void QRCode.toDataURL(qrCodeValue, {
      width: 420,
      margin: 2,
      color: { dark: '#0e1a15', light: '#ffffff' },
    }).then((url) => {
      if (alive) {
        setQrDataUrl(url);
      }
    });
    return () => {
      alive = false;
    };
  }, [qrCodeValue]);

  const progressPct =
    board !== null ? Math.max(0, Math.min(100, (countdown / board.qr.step_seconds) * 100)) : 0;
  const formattedDate = formatSidangDateId(board?.sidang_date);

  return (
    <div
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0b120f] text-[#faf9f6]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 75% 45%, rgba(201, 162, 82, 0.08) 0%, rgba(14, 26, 21, 0.45) 45%, rgba(11, 18, 15, 1) 100%)',
      }}
    >
      {/* Header Editorial Tipografi Tipis tanpa Boxed Bar */}
      <header className="pa-display-header relative z-10 shrink-0 px-5 pt-4 sm:px-8 sm:pt-7">
        <div className="mx-auto flex w-full max-w-[1040px] items-end justify-between gap-4 border-b border-white/10 pb-3 sm:pb-4">
          <div className="flex items-center gap-3">
            <img
              src="/brand/adil-mark-banana.png"
              alt="Logo ADIL"
              width={44}
              height={44}
              className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11"
            />
            <span
              className="h-7 w-px shrink-0 bg-gradient-to-b from-[#c9a252] via-[#c9a252]/45 to-transparent"
              aria-hidden="true"
            />
            <div>
              <p className="text-[9.5px] font-semibold uppercase leading-none tracking-[0.24em] text-[#c9a252]">
                {board?.satker ?? 'Pengadilan Agama Sanggau'}
              </p>
              <p className="font-brand mt-1 text-lg font-semibold leading-none tracking-[0.02em] text-[#faf9f6] sm:text-xl">
                ADIL &middot; Check-In Kehadiran
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="font-mono text-lg font-medium tracking-tight text-[#faf9f6] tabular-nums sm:text-2xl">
              {board?.server_time ? `${board.server_time.slice(11, 19)} WIB` : '--:--:-- WIB'}
            </p>
            {formattedDate !== '' && (
              <p className="text-[11px] text-[#9aa39e] sm:text-xs">{formattedDate}</p>
            )}
          </div>
        </div>
      </header>

      {/* Pusat Layar: Showcase Modern 2-Kolom (Panduan Kiri + Bingkai QR Presisi Kanan) */}
      <main className="pa-display-main relative z-10 mx-auto flex min-h-0 w-full max-w-[1040px] flex-1 flex-col items-center justify-center gap-6 overflow-hidden px-5 py-3 md:flex-row md:justify-between md:gap-12 sm:px-8 sm:py-5">
        {errorMsg !== null && (
          <div
            role="alert"
            className="mb-2 border-l-2 border-[#b42318] bg-[#fef3f2]/10 px-4 py-2 text-xs text-[#fecaca] sm:text-sm md:absolute md:top-4 md:left-8"
          >
            {errorMsg}
          </div>
        )}

        <div className="pa-display-steps hidden max-w-[440px] text-left md:block">
          <div className="inline-flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#c9a252]">
            <span className="h-2 w-2 rounded-full bg-[#22c55e]" aria-hidden="true" />
            <span>Verifikasi Kehadiran Otomatis</span>
          </div>
          <h1 className="font-brand mt-2.5 text-3xl font-semibold leading-[1.1] tracking-[-0.02em] text-[#faf9f6] lg:text-[38px]">
            Pindai QR untuk Konfirmasi Sidang
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#aab3ae]">
            Kode QR berganti otomatis demi menjaga keabsahan kehadiran Anda di ruang tunggu.
          </p>

          <ol className="mt-5 divide-y divide-white/10 border-y border-white/10 text-sm">
            <li className="flex items-baseline gap-3.5 py-2.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-[#c9a252]">01</span>
              <span className="text-[#e6eae8]">
                Buka portal <strong className="font-semibold text-white">ADIL</strong> pada ponsel Anda
              </span>
            </li>
            <li className="flex items-baseline gap-3.5 py-2.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-[#c9a252]">02</span>
              <span className="text-[#e6eae8]">
                Ketuk tombol <strong className="font-semibold text-white">Pindai QR</strong> di kartu antrean
              </span>
            </li>
            <li className="flex items-baseline gap-3.5 py-2.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-[#c9a252]">03</span>
              <span className="text-[#e6eae8]">
                Arahkan kamera ke bingkai QR — status berubah <strong className="font-semibold text-white">Sah Tiba</strong>
              </span>
            </li>
          </ol>
        </div>

        <div className="pa-display-card relative w-full max-w-[390px] border border-white/15 border-t-2 border-t-[#c9a252] bg-[#faf9f6] p-5 text-center text-[#0e1a15] shadow-[0_28px_70px_-20px_rgba(0,0,0,0.65)] sm:p-7">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-[#555e59]">
            <span>Pindai QR Kehadiran</span>
            <span className="font-mono text-[#866224]">TOTP &middot; 45S</span>
          </div>

          <div className="pa-display-qr relative mx-auto mt-3.5 flex aspect-square w-full max-w-[min(290px,38dvh,64vw)] items-center justify-center border border-[#e3e5e3] bg-white p-3 sm:mt-4 sm:p-3.5">
            <span className="pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t-2 border-l-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t-2 border-r-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b-2 border-l-2 border-[#c9a252]" aria-hidden="true" />
            <span className="pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r-2 border-b-2 border-[#c9a252]" aria-hidden="true" />
            {qrDataUrl !== '' ? (
              <img
                src={qrDataUrl}
                alt="QR Check-In Dinamis Ruang Tunggu PA Sanggau"
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="text-sm text-[#676b69]">Memuat kode QR...</span>
            )}
          </div>

          <div className="mt-4">
            <div className="h-[3px] w-full overflow-hidden bg-[#e3e5e3]">
              <div
                className="h-full bg-gradient-to-r from-[#0e1a15] to-[#c9a252] transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="tabular-nums mt-2.5 text-[11px] text-[#595e5c] sm:text-xs">
              Pembaruan otomatis dalam{' '}
              <span className="font-mono font-semibold text-[#0e1a15]">{countdown} dtk</span>
            </p>
          </div>
        </div>

        <p className="mt-1 max-w-[360px] text-center text-xs leading-relaxed text-[#aab3ae] md:hidden">
          Buka <span className="font-medium text-[#faf9f6]">ADIL</span> di ponsel Anda, ketuk{' '}
          <span className="font-medium text-[#faf9f6]">Pindai QR</span>, lalu arahkan kamera ke
          layar ini.
        </p>
      </main>
    </div>
  );
}
