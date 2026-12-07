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
      color: { dark: '#083b28', light: '#ffffff' },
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
    <div className="flex min-h-screen flex-col bg-[var(--pa-canvas)]">
      {/* Header Kiosk TV Ruang Tunggu (skala jarak pandang 3-5 meter) */}
      <header className="border-b-4 border-[var(--pa-gold-bright)] bg-[var(--pa-emerald-deep)] px-6 py-4 text-white">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border-2 border-[var(--pa-gold-bright)] bg-[var(--pa-emerald)]">
              <Scale className="h-7 w-7 text-[var(--pa-gold-bright)]" />
            </span>
            <div>
              <h1 className="font-institutional text-xl font-bold leading-tight sm:text-2xl">
                ADIL — Papan Antrean Sidang Ruang Tunggu
              </h1>
              <p className="text-xs text-[#d5e8de] sm:text-sm">
                {board?.satker ?? 'Pengadilan Agama Sanggau'} • Tanggal Sidang:{' '}
                <strong>{board?.sidang_date ?? '-'}</strong> • Nama disamarkan sesuai UU PDP
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums rounded-[4px] border border-[var(--pa-gold-bright)] bg-[var(--pa-emerald)] px-4 py-2 text-2xl font-extrabold tracking-wide text-white">
              {board?.server_time ? `${board.server_time.slice(11, 19)} WIB` : '--:--:-- WIB'}
            </span>
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-white/30 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {voiceEnabled ? 'Suara Aktif' : 'Suara'}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[4px] border border-white/30 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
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
          <div className="mb-4 rounded-[4px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-3 text-sm text-[var(--pa-danger)]">
            {errorMsg}
          </div>
        )}

        {/* Hero Active Call Banner ala FQM / Airport FIDS */}
        {board?.active_call !== null && board?.active_call !== undefined && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-[4px] border-2 border-[var(--pa-gold-bright)] bg-[var(--pa-emerald)] px-6 py-4 text-white">
            <div>
              <p className="text-xs font-bold tracking-widest uppercase text-[var(--pa-gold-bright)]">
                Panggilan Sidang Aktif
              </p>
              <p className="tabular-nums mt-1 text-3xl font-extrabold sm:text-4xl">
                {board.active_call.nomor_perkara}
              </p>
              <p className="text-sm text-[#e1f1e8]">{board.active_call.pihak_nama_masked}</p>
            </div>
            <div className="rounded-[4px] bg-[var(--pa-emerald-deep)] px-5 py-3 text-right">
              <p className="text-xs uppercase text-[var(--pa-gold-bright)]">Menuju Ruang</p>
              <p className="text-2xl font-extrabold">{board.active_call.ruangan_nama}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {board === null || board.rooms.length === 0 ? (
              <div className="pa-card flex min-h-[480px] flex-col items-center justify-center p-10 text-center">
                <p className="font-institutional text-2xl font-bold text-[var(--pa-emerald-deep)]">
                  Ruang Tunggu Persidangan Siap Melayani
                </p>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-[var(--pa-ink-muted)]">
                  Belum ada pihak yang terdaftar pada antrean online ADIL hari ini. Pihak yang
                  memiliki jadwal sidang dapat mendaftar lewat HP atau langsung pada meja antrean
                  manual petugas.
                </p>
                <div className="mt-6 grid w-full max-w-lg grid-cols-2 gap-4 text-left">
                  <div className="rounded-[4px] border border-[var(--pa-border)] bg-[var(--pa-highlight)] p-4">
                    <p className="text-xs font-bold uppercase text-[var(--pa-emerald)]">
                      Prioritas Utama
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--pa-emerald-deep)]">
                      Pihak yang sah tiba di pengadilan mutlak di urutan terdepan
                    </p>
                  </div>
                  <div className="rounded-[4px] border border-[var(--pa-border)] bg-white p-4">
                    <p className="text-xs font-bold uppercase text-[var(--pa-gold-text)]">
                      Check-In Cepat
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--pa-ink)]">
                      Otomatis via GPS di area pengadilan atau pindai QR di samping
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {board.rooms.map((room) => (
                  <article key={room.ruangan_id} className="pa-card overflow-hidden">
                    <header className="flex items-center justify-between bg-[var(--pa-emerald)] px-5 py-3.5 text-white">
                      <h2 className="text-lg font-bold">{room.ruangan_nama}</h2>
                      <span className="text-xs font-medium opacity-90">
                        Selesai: {room.completed_count}
                      </span>
                    </header>

                    <div className="border-b border-[var(--pa-border)] bg-[var(--pa-highlight)] p-5">
                      <p className="text-xs font-bold tracking-wider uppercase text-[var(--pa-emerald)]">
                        Sedang Disidangkan
                      </p>
                      {room.in_session !== null ? (
                        <div className="mt-1.5">
                          <p className="tabular-nums text-2xl font-extrabold text-[var(--pa-emerald-deep)]">
                            {room.in_session.nomor_perkara}
                          </p>
                          <p className="text-sm text-[var(--pa-ink-muted)]">
                            {room.in_session.pihak_nama_masked}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-1 text-base text-[var(--pa-ink-muted)]">
                          Menunggu pemanggilan berikutnya
                        </p>
                      )}
                    </div>

                    <div className="p-5">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--pa-emerald-deep)]">
                        Sudah Sah Tiba di Pengadilan ({room.arrived.length})
                      </p>
                      {room.arrived.length === 0 ? (
                        <p className="mt-1.5 text-sm text-[var(--pa-ink-muted)]">
                          Belum ada pihak check-in di ruang tunggu.
                        </p>
                      ) : (
                        <ul className="mt-2.5 divide-y divide-[var(--pa-border)]">
                          {room.arrived.slice(0, 6).map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between py-2.5 text-base"
                            >
                              <div className="flex items-center gap-3">
                                <span className="tabular-nums inline-flex h-8 w-8 items-center justify-center rounded-[3px] bg-[var(--pa-emerald)] text-sm font-bold text-white">
                                  #{item.queue_number}
                                </span>
                                <div>
                                  <p className="font-bold text-[var(--pa-ink)]">
                                    {item.nomor_perkara}
                                  </p>
                                  <p className="text-xs text-[var(--pa-ink-muted)]">
                                    {item.pihak_nama_masked}
                                  </p>
                                </div>
                              </div>
                              <span className="rounded-[3px] bg-[var(--pa-highlight)] px-2.5 py-1 text-xs font-bold text-[var(--pa-emerald)]">
                                {item.status === 'SKIPPED' ? 'Tunda' : 'Siap'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-4 border-t border-[var(--pa-border)] pt-3.5">
                        <p className="text-xs font-bold uppercase tracking-wide text-[var(--pa-gold-text)]">
                          Pra-Antrean / Dalam Perjalanan ({room.pre_queue.length})
                        </p>
                        {room.pre_queue.length === 0 ? (
                          <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
                            Tidak ada pihak dalam perjalanan.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {room.pre_queue.slice(0, 5).map((item) => (
                              <li
                                key={item.id}
                                className="flex items-center justify-between text-sm text-[var(--pa-ink-muted)]"
                              >
                                <span>
                                  <strong className="tabular-nums text-[var(--pa-ink)]">
                                    #{item.queue_number}
                                  </strong>{' '}
                                  {item.nomor_perkara} ({item.pihak_nama_masked})
                                </span>
                                <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[var(--pa-gold-text)]">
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

          <aside className="lg:col-span-4">
            <div className="pa-card p-6 text-center">
              <div className="inline-flex items-center gap-2 rounded-[3px] bg-[var(--pa-highlight)] px-3.5 py-1.5 text-xs font-bold text-[var(--pa-emerald-deep)]">
                <QrCode className="h-4 w-4 text-[var(--pa-emerald)]" />
                QR CHECK-IN RUANG TUNGGU (DINAMIS)
              </div>

              <p className="mt-2.5 text-sm text-[var(--pa-ink-muted)]">
                Pindai QR ini melalui aplikasi ADIL apabila check-in GPS memerlukan verifikasi
                fisik ruang tunggu.
              </p>

              <div className="mx-auto mt-4 flex h-[268px] w-[268px] items-center justify-center rounded-[4px] border-2 border-[var(--pa-emerald)] bg-white p-2">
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

              <p className="mt-3.5 font-mono text-base font-bold tracking-wider text-[var(--pa-emerald-deep)]">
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
                  Kode berganti otomatis dalam <strong>{countdown} detik</strong>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
