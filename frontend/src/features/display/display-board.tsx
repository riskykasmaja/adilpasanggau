import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { IconQrFrame } from '../../components/adil-icons';
import { ApiError, displayApi } from '../../lib/api';
import type { DisplayBoardResponse } from '../../types/queue';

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

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#0b120f] text-[#faf9f6]">
      {/* Masthead TV seragam dengan identitas publik ADIL PA Sanggau */}
      <header className="border-b border-[#c9a252]/40 bg-[#0e1a15] px-8 py-4">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src="/brand/adil-mark-dark-bg.svg"
              alt="Logo ADIL"
              className="h-11 w-11 shrink-0"
            />
            <div className="border-l border-[#c9a252]/60 pl-4">
              <p className="font-brand text-xl font-semibold tracking-[0.06em] text-[#faf9f6]">
                ADIL
              </p>
              <p className="text-xs text-[#b8bfbc]">
                Antrean Dinamis &amp; Integrasi Lokasi &middot;{' '}
                {board?.satker ?? 'Pengadilan Agama Sanggau'}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="font-mono text-2xl font-semibold tracking-wider text-[#c9a252] tabular-nums sm:text-3xl">
              {board?.server_time ? `${board.server_time.slice(11, 19)} WIB` : '--:--:-- WIB'}
            </p>
            <p className="font-mono text-xs text-[#8f9894]">{board?.sidang_date ?? ''}</p>
          </div>
        </div>
      </header>

      {/* Pusat Layar: 100% Fokus QR Check-In Dinamis Ruang Tunggu */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col items-center justify-center px-6 py-6">
        {errorMsg !== null && (
          <div className="mb-4 border-l-2 border-[#b42318] bg-[#fef3f2]/10 px-4 py-2 text-sm text-[#fecaca]">
            {errorMsg}
          </div>
        )}

        <div className="w-full max-w-[460px] border-2 border-[#c9a252] bg-[#faf9f6] p-7 text-center text-[#0e1a15]">
          <div className="inline-flex items-center gap-2 border-b border-[#c9a252] pb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#0e1a15]">
            <IconQrFrame className="h-4 w-4 text-[#a67c32]" />
            QR Check-In Kehadiran Sidang
          </div>

          <div className="mx-auto mt-5 flex aspect-square w-full max-w-[320px] items-center justify-center border border-[#d6d9d7] bg-white p-3">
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

          <p className="mt-4 font-mono text-xl font-semibold tracking-[0.14em] text-[#0e1a15]">
            {board?.qr.code ?? '—'}
          </p>

          <div className="mt-4">
            <div className="h-1.5 w-full overflow-hidden bg-[#e3e5e4]">
              <div
                className="h-full bg-[#c9a252] transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="tabular-nums mt-2 text-xs text-[#5d6360]">
              Diperbarui otomatis dalam <strong className="text-[#0e1a15]">{countdown} detik</strong>
            </p>
          </div>
        </div>

        <p className="mt-6 text-center text-sm tracking-wide text-[#c5cbc8]">
          1. Buka <strong className="font-semibold text-[#faf9f6]">ADIL</strong> di HP Anda
          <span className="mx-3 text-[#c9a252]">&middot;</span>
          2. Pilih <strong className="font-semibold text-[#faf9f6]">Pindai QR</strong>
          <span className="mx-3 text-[#c9a252]">&middot;</span>
          3. Kehadiran otomatis sah terverifikasi
        </p>
      </main>
    </div>
  );
}
