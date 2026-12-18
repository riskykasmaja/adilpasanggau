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
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0b120f] text-[#faf9f6]">
      {/* Header Editorial Tipografi Tipis tanpa Boxed Bar */}
      <header className="pa-display-header shrink-0 px-5 pt-4 sm:px-8 sm:pt-7">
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

      {/* Pusat Layar: 100% QR Check-In Murni tanpa Kode Teks */}
      <main className="pa-display-main mx-auto flex min-h-0 w-full max-w-[1040px] flex-1 flex-col items-center justify-center overflow-hidden px-5 py-3 sm:px-8 sm:py-5">
        {errorMsg !== null && (
          <div role="alert" className="mb-3 border-l-2 border-[#b42318] bg-[#fef3f2]/10 px-4 py-2 text-xs text-[#fecaca] sm:text-sm">
            {errorMsg}
          </div>
        )}

        <div className="pa-display-card w-full max-w-[400px] border border-white/15 border-t-2 border-t-[#c9a252] bg-[#faf9f6] p-5 text-center text-[#0e1a15] sm:p-7">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#555e59]">
            Pindai QR Kehadiran
          </p>

          <div className="pa-display-qr mx-auto mt-3.5 flex aspect-square w-full max-w-[min(300px,40dvh,64vw)] items-center justify-center border border-[#e3e5e3] bg-white p-2.5 sm:mt-4 sm:p-3">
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
            <div className="h-[2px] w-full overflow-hidden bg-[#e3e5e3]">
              <div
                className="h-full bg-[#0e1a15] transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="tabular-nums mt-2 text-[11px] text-[#676b69] sm:text-xs">
              Pembaruan otomatis dalam{' '}
              <span className="font-mono font-medium text-[#0e1a15]">{countdown} dtk</span>
            </p>
          </div>
        </div>

        <p className="pa-display-steps mt-4 max-w-[420px] text-center text-xs leading-relaxed text-[#aab3ae] sm:mt-5 sm:text-sm">
          Buka aplikasi <span className="font-medium text-[#faf9f6]">ADIL</span> di ponsel Anda,
          ketuk <span className="font-medium text-[#faf9f6]">Pindai QR</span>, lalu arahkan kamera ke
          layar ini.
        </p>
      </main>
    </div>
  );
}
