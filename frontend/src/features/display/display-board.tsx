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
      color: { dark: '#041c13', light: '#ffffff' },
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
    <div className="flex min-h-screen flex-col bg-[#041c13] text-white">
      {/* Header FIDS Gelap Zamrud — anti silau di layar TV ruang tunggu */}
      <header className="pa-heritage-bg border-b-2 border-[var(--pa-gold-bright)] px-6 py-4">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border-2 border-[var(--pa-gold-bright)] bg-[#041c13]">
              <Scale className="h-7 w-7 text-[var(--pa-gold-bright)]" />
            </span>
            <div>
              <h1 className="font-institutional text-xl font-bold leading-tight text-white sm:text-2xl">
                ADIL — Papan Informasi Antrean Sidang
              </h1>
              <p className="text-xs text-[#b9d9ca] sm:text-sm">
                {board?.satker ?? 'Pengadilan Agama Sanggau'} • Tanggal Sidang:{' '}
                <strong className="text-white">{board?.sidang_date ?? '-'}</strong> • Masking UU PDP
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums rounded-[4px] border border-[var(--pa-gold-bright)] bg-[#041c13] px-4 py-2 text-2xl font-extrabold tracking-wider text-[var(--pa-gold-bright)]">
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

        {/* Hero Call-Out FIDS Beraksen Emas Terang */}
        {board?.active_call !== null && board?.active_call !== undefined && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[6px] border-2 border-[var(--pa-gold-bright)] bg-[#0b4f35] px-6 py-5 shadow-lg">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-bold tracking-widest uppercase text-[var(--pa-gold-bright)]">
                <span className="pa-live-dot text-[#4ade80]" aria-hidden="true" />
                Sedang Dipanggil / Masuk Ruang Sidang
              </p>
              <p className="tabular-nums mt-1.5 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                {board.active_call.nomor_perkara}
              </p>
              <p className="mt-1 text-base text-[#d5ece0]">{board.active_call.pihak_nama_masked}</p>
            </div>
            <div className="rounded-[4px] bg-[var(--pa-gold-bright)] px-6 py-3.5 text-right text-[#041c13]">
              <p className="text-[11px] font-bold tracking-widest uppercase">Tujuan Ruang</p>
              <p className="text-2xl font-extrabold sm:text-3xl">{board.active_call.ruangan_nama}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {board === null || board.rooms.length === 0 ? (
              <div className="flex min-h-[480px] flex-col items-center justify-center rounded-[6px] border border-[#144734] bg-[#082d20] p-10 text-center">
                <p className="font-institutional text-2xl font-bold text-white">
                  Ruang Tunggu Persidangan Siap Melayani
                </p>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-[#b9d9ca]">
                  Belum ada pihak terdaftar pada antrean online ADIL hari ini. Pihak yang memiliki
                  jadwal sidang dapat mendaftar melalui HP atau langsung pada meja antrean manual.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {board.rooms.map((room) => (
                  <article
                    key={room.ruangan_id}
                    className="overflow-hidden rounded-[6px] border border-[#1a5640] bg-[#082d20]"
                  >
                    <header className="flex items-center justify-between border-b border-[#1a5640] bg-[#0b4f35] px-5 py-3.5">
                      <h2 className="text-lg font-bold text-white">{room.ruangan_nama}</h2>
                      <span className="rounded-[3px] bg-black/25 px-2.5 py-0.5 text-xs font-semibold text-[#cde6da]">
                        Selesai: {room.completed_count}
                      </span>
                    </header>

                    <div className="border-b border-[#1a5640] bg-[#062419] px-5 py-4">
                      <p className="text-[11px] font-bold tracking-widest uppercase text-[var(--pa-gold-bright)]">
                        Sedang Disidangkan
                      </p>
                      {room.in_session !== null ? (
                        <div className="mt-1">
                          <p className="tabular-nums text-2xl font-extrabold text-white">
                            {room.in_session.nomor_perkara}
                          </p>
                          <p className="text-sm text-[#b9d9ca]">
                            {room.in_session.pihak_nama_masked}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-1 text-base text-[#87b09e]">
                          Menunggu pemanggilan berikutnya
                        </p>
                      )}
                    </div>

                    <div className="p-5">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#6ee7b7]">
                        Sudah Sah Tiba di Pengadilan ({room.arrived.length})
                      </p>
                      {room.arrived.length === 0 ? (
                        <p className="mt-1.5 text-sm text-[#87b09e]">
                          Belum ada pihak check-in di ruang tunggu.
                        </p>
                      ) : (
                        <ul className="mt-2.5 divide-y divide-[#144734]">
                          {room.arrived.slice(0, 6).map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between py-2.5 text-base"
                            >
                              <div className="flex items-center gap-3">
                                <span className="tabular-nums inline-flex h-8 w-8 items-center justify-center rounded-[3px] bg-[var(--pa-gold-bright)] text-sm font-extrabold text-[#041c13]">
                                  #{item.queue_number}
                                </span>
                                <div>
                                  <p className="font-bold text-white">{item.nomor_perkara}</p>
                                  <p className="text-xs text-[#b9d9ca]">
                                    {item.pihak_nama_masked}
                                  </p>
                                </div>
                              </div>
                              <span className="rounded-[3px] border border-[#34d399]/40 bg-[#064e3b] px-2.5 py-1 text-xs font-bold text-[#6ee7b7]">
                                {item.status === 'SKIPPED' ? 'Tunda' : 'Siap'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-4 border-t border-[#144734] pt-3.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#fcd34d]">
                          Dalam Perjalanan / OTW ({room.pre_queue.length})
                        </p>
                        {room.pre_queue.length === 0 ? (
                          <p className="mt-1 text-xs text-[#87b09e]">
                            Tidak ada pihak dalam perjalanan.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {room.pre_queue.slice(0, 5).map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between text-sm text-[#cde3d8]"
                              >
                                <span>
                                  <strong className="tabular-nums text-white">
                                    #{item.queue_number}
                                  </strong>{' '}
                                  {item.nomor_perkara} ({item.pihak_nama_masked})
                                </span>
                                <span className="inline-flex items-center gap-1 tabular-nums font-bold text-[#fcd34d]">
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
                ))}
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
