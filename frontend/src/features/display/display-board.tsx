import { ArrowLeft, MapPin, Maximize2, QrCode, Scale, Volume2, VolumeX } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { ApiError, displayApi } from '../../lib/api';
import type { DisplayBoardResponse } from '../../types/queue';

interface DisplayBoardProps {
  onExitKiosk?: () => void;
}

export function DisplayBoard({ onExitKiosk }: DisplayBoardProps) {
  const [board, setBoard] = useState<DisplayBoardResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [countdown, setCountdown] = useState<number>(45);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastSpokenRef = useRef<string>('');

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
      width: 280,
      margin: 2,
      color: { dark: '#0b1324', light: '#ffffff' },
    }).then((url) => {
      if (alive) {
        setQrDataUrl(url);
      }
    });
    return () => {
      alive = false;
    };
  }, [qrCodeValue]);

  const activeCallKey = board?.active_call
    ? `${board.active_call.id}-${board.active_call.called_at ?? ''}`
    : '';
  useEffect(() => {
    if (!voiceEnabled || board?.active_call === null || board?.active_call === undefined) {
      return;
    }
    if (activeCallKey === '' || lastSpokenRef.current === activeCallKey) {
      return;
    }
    lastSpokenRef.current = activeCallKey;
    if ('speechSynthesis' in window) {
      const call = board.active_call;
      const text = `Panggilan sidang. Nomor perkara ${call.nomor_perkara}, silakan menuju ${call.ruangan_nama ?? 'ruang sidang'}.`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.rate = 0.92;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }, [voiceEnabled, activeCallKey, board]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  const progressPct =
    board !== null ? Math.max(0, Math.min(100, (countdown / board.qr.step_seconds) * 100)) : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#070d1a] text-white">
      {/* Header FIDS Midnight Navy — anti silau di layar TV ruang tunggu */}
      <header className="pa-heritage-bg border-b-2 border-[var(--pa-gold-bright)] px-6 py-4">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border-2 border-[var(--pa-gold-bright)] bg-[#070d1a]">
              <Scale className="h-7 w-7 text-[var(--pa-gold-bright)]" />
            </span>
            <div>
              <h1 className="font-institutional text-xl font-bold leading-tight text-white sm:text-2xl">
                ADIL — Papan Informasi Antrean Sidang
              </h1>
              <p className="text-xs text-[#b8c4d9] sm:text-sm">
                {board?.satker ?? 'Pengadilan Agama Sanggau'} • Tanggal Sidang:{' '}
                <strong className="text-white">{board?.sidang_date ?? '-'}</strong> • Masking UU PDP
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums rounded-[10px] border border-[var(--pa-gold-bright)] bg-[#070d1a] px-4 py-2 text-2xl font-extrabold tracking-wider text-[var(--pa-gold-bright)]">
              {board?.server_time ? `${board.server_time.slice(11, 19)} WIB` : '--:--:-- WIB'}
            </span>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {voiceEnabled ? 'Suara Aktif' : 'Suara'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
              aria-label="Mode layar penuh TV"
            >
              <Maximize2 className="h-4 w-4" />
              Layar Penuh
            </button>
            {onExitKiosk !== undefined && (
              <button
                type="button"
                onClick={onExitKiosk}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-[4px] border border-white/20 px-2.5 py-2 text-xs text-white/80 hover:bg-white/10"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Beranda
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-6">
        {errorMsg !== null && (
          <div className="mb-4 rounded-[4px] border border-[#f87171] bg-[#450a0a] p-3 text-sm text-[#fecaca]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {board === null || board.rooms.length === 0 ? (
              <div className="flex min-h-[480px] flex-col items-center justify-center rounded-2xl border border-[#1e3154] bg-[#0f1a2e] p-10 text-center">
                <p className="font-institutional text-2xl font-bold text-white">
                  Daftar Antrean Sidang Siap Melayani
                </p>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-[#b8c4d9]">
                  Belum ada pihak terdaftar pada antrean online ADIL hari ini. Pihak yang memiliki
                  jadwal sidang dapat mendaftar melalui HP atau langsung pada meja antrean manual.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {board.rooms.map((room) => {
                  const arrivedList = [
                    ...(room.in_session !== null ? [room.in_session] : []),
                    ...room.arrived,
                  ];
                  return (
                    <article
                      key={room.ruangan_id}
                      className="overflow-hidden rounded-2xl border border-[#1e3154] bg-[#0f1a2e]"
                    >
                      <header className="flex items-center justify-between border-b border-[#1e3154] bg-[#162644] px-5 py-3.5">
                        <h2 className="text-lg font-bold text-white">{room.ruangan_nama}</h2>
                        <span className="rounded-full bg-black/30 px-3 py-0.5 text-xs font-semibold text-[#cbd5e1]">
                          Aktif: {arrivedList.length + room.pre_queue.length}
                        </span>
                      </header>

                      <div className="p-5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#4ade80]">
                          Sudah Sah Tiba di Pengadilan ({arrivedList.length})
                        </p>
                        {arrivedList.length === 0 ? (
                          <p className="mt-1.5 text-sm text-[#8595b0]">
                            Belum ada pihak check-in di ruang tunggu.
                          </p>
                        ) : (
                          <ul className="mt-2.5 divide-y divide-[#1e3154]">
                            {arrivedList.slice(0, 8).map((item, idx) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between py-2.5 text-base"
                              >
                                <div className="flex items-center gap-3">
                                  <span className="tabular-nums inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--pa-gold-bright)] text-sm font-extrabold text-[#070d1a]">
                                    #{idx + 1}
                                  </span>
                                  <div>
                                    <p className="font-bold text-white">{item.nomor_perkara}</p>
                                    <p className="text-xs text-[#b8c4d9]">
                                      {item.pihak_nama_masked}
                                    </p>
                                  </div>
                                </div>
                                <span className="rounded-full border border-[#4ade80]/35 bg-[#052e16] px-2.5 py-0.5 text-xs font-bold text-[#4ade80]">
                                  Hadir
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        <div className="mt-4 border-t border-[#1e3154] pt-3.5">
                          <p className="text-xs font-bold uppercase tracking-wider text-[#fbbf24]">
                            Dalam Perjalanan / OTW ({room.pre_queue.length})
                          </p>
                          {room.pre_queue.length === 0 ? (
                            <p className="mt-1 text-xs text-[#8595b0]">
                              Tidak ada pihak dalam perjalanan.
                            </p>
                          ) : (
                            <ul className="mt-2 space-y-1.5">
                              {room.pre_queue.slice(0, 6).map((item, idx) => (
                                <li
                                  key={item.id}
                                  className="flex items-center justify-between text-sm text-[#cbd5e1]"
                                >
                                  <span>
                                    <strong className="tabular-nums text-white">
                                      #{arrivedList.length + idx + 1}
                                    </strong>{' '}
                                    {item.nomor_perkara} ({item.pihak_nama_masked})
                                  </span>
                                  <span className="inline-flex items-center gap-1 tabular-nums font-bold text-[#fbbf24]">
                                    <MapPin className="h-3.5 w-3.5" />
                                    {item.distance_km.toFixed(1)} km
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel QR Putih Kontras Maksimal di atas latar FIDS gelap agar kamera HP super cepat memindai */}
          <aside className="lg:col-span-4">
            <div className="rounded-[6px] border-2 border-[var(--pa-gold-bright)] bg-white p-6 text-center text-[var(--pa-ink)] shadow-xl">
              <div className="inline-flex items-center gap-2 rounded-[3px] bg-[var(--pa-highlight)] px-3.5 py-1.5 text-xs font-bold text-[var(--pa-emerald-deep)]">
                <QrCode className="h-4 w-4 text-[var(--pa-emerald)]" />
                QR CHECK-IN RUANG TUNGGU (DINAMIS)
              </div>

              <p className="mt-2.5 text-sm text-[var(--pa-ink-muted)]">
                Pindai QR ini melalui aplikasi ADIL apabila check-in GPS memerlukan verifikasi
                fisik di ruang tunggu.
              </p>

              <div className="mx-auto mt-4 flex h-[268px] w-[268px] items-center justify-center rounded-[4px] border-2 border-[var(--pa-emerald-deep)] bg-white p-2">
                {qrDataUrl !== '' ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Check-In Dinamis Ruang Tunggu PA Sanggau"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-sm text-[var(--pa-ink-muted)]">Memuat QR...</span>
                )}
              </div>

              <p className="mt-3.5 font-mono text-base font-extrabold tracking-wider text-[var(--pa-emerald-deep)]">
                {board?.qr.code ?? '—'}
              </p>

              <div className="mt-3.5">
                <div className="h-2.5 w-full overflow-hidden rounded-[2px] bg-[var(--pa-highlight)]">
                  <div
                    className="h-full bg-[var(--pa-gold)] transition-all duration-1000"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="tabular-nums mt-2 text-sm text-[var(--pa-ink-muted)]">
                  Berganti otomatis dalam <strong>{countdown} detik</strong>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
