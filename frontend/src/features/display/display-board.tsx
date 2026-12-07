import { MapPin, QrCode, Volume2, VolumeX } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { ApiError, displayApi } from '../../lib/api';
import type { DisplayBoardResponse } from '../../types/queue';

export function DisplayBoard() {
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
      width: 240,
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

  const progressPct =
    board !== null ? Math.max(0, Math.min(100, (countdown / board.qr.step_seconds) * 100)) : 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--pa-emerald)] pb-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--pa-emerald-deep)]">
            ADIL — Papan Antrean Sidang Ruang Tunggu
          </h1>
          <p className="text-xs text-[var(--pa-ink-muted)]">
            {board?.satker ?? 'Pengadilan Agama Sanggau'} • Tanggal Sidang:{' '}
            <strong>{board?.sidang_date ?? '-'}</strong> • Nama pihak disamarkan sesuai UU PDP
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="tabular-nums rounded-[3px] border border-[var(--pa-border)] bg-white px-3 py-1.5 text-sm font-bold text-[var(--pa-emerald-deep)]">
            {board?.server_time ? `${board.server_time.slice(11, 19)} WIB` : '--:--:-- WIB'}
          </span>
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className="pa-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {voiceEnabled ? 'Suara Panggilan Aktif' : 'Aktifkan Suara'}
          </button>
        </div>
      </div>

      {errorMsg !== null && (
        <div className="mb-4 rounded-[4px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-3 text-sm text-[var(--pa-danger)]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {board === null || board.rooms.length === 0 ? (
            <div className="pa-card p-8 text-center text-sm text-[var(--pa-ink-muted)]">
              Belum ada pihak yang terdaftar pada antrean online hari ini. Pihak yang memiliki
              jadwal sidang dapat mendaftar melalui aplikasi atau langsung pada antrean manual
              petugas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {board.rooms.map((room) => (
                <article key={room.ruangan_id} className="pa-card overflow-hidden">
                  <header className="flex items-center justify-between bg-[var(--pa-emerald)] px-4 py-3 text-white">
                    <h2 className="text-base font-bold">{room.ruangan_nama}</h2>
                    <span className="text-xs opacity-90">Selesai: {room.completed_count}</span>
                  </header>

                  <div className="border-b border-[var(--pa-border)] bg-[var(--pa-highlight)] p-4">
                    <p className="text-[11px] font-bold tracking-wider uppercase text-[var(--pa-emerald)]">
                      Sedang Disidangkan
                    </p>
                    {room.in_session !== null ? (
                      <div className="mt-1">
                        <p className="tabular-nums text-xl font-extrabold text-[var(--pa-emerald-deep)]">
                          {room.in_session.nomor_perkara}
                        </p>
                        <p className="text-xs text-[var(--pa-ink-muted)]">
                          {room.in_session.pihak_nama_masked}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-[var(--pa-ink-muted)]">
                        Menunggu pemanggilan berikutnya
                      </p>
                    )}
                  </div>

                  <div className="p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--pa-emerald-deep)]">
                      Sudah Sah Tiba di Pengadilan ({room.arrived.length})
                    </p>
                    {room.arrived.length === 0 ? (
                      <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
                        Belum ada pihak check-in di ruang tunggu.
                      </p>
                    ) : (
                      <ul className="mt-2 divide-y divide-[var(--pa-border)]">
                        {room.arrived.slice(0, 6).map((item) => (
                          <li key={item.id} className="flex items-center justify-between py-2 text-sm">
                            <div className="flex items-center gap-2.5">
                              <span className="tabular-nums inline-flex h-7 w-7 items-center justify-center rounded-[3px] bg-[var(--pa-emerald)] text-xs font-bold text-white">
                                #{item.queue_number}
                              </span>
                              <div>
                                <p className="font-semibold text-[var(--pa-ink)]">
                                  {item.nomor_perkara}
                                </p>
                                <p className="text-xs text-[var(--pa-ink-muted)]">
                                  {item.pihak_nama_masked}
                                </p>
                              </div>
                            </div>
                            <span className="rounded-[3px] bg-[var(--pa-highlight)] px-2 py-0.5 text-[11px] font-semibold text-[var(--pa-emerald)]">
                              {item.status === 'SKIPPED' ? 'Tunda' : 'Siap'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-4 border-t border-[var(--pa-border)] pt-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-[var(--pa-gold-text)]">
                        Pra-Antrean / Dalam Perjalanan ({room.pre_queue.length})
                      </p>
                      {room.pre_queue.length === 0 ? (
                        <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
                          Tidak ada pihak dalam perjalanan.
                        </p>
                      ) : (
                        <ul className="mt-1.5 space-y-1.5">
                          {room.pre_queue.slice(0, 5).map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between text-xs text-[var(--pa-ink-muted)]"
                            >
                              <span>
                                <strong className="tabular-nums text-[var(--pa-ink)]">
                                  #{item.queue_number}
                                </strong>{' '}
                                {item.nomor_perkara} ({item.pihak_nama_masked})
                              </span>
                              <span className="inline-flex items-center gap-1 tabular-nums text-[var(--pa-gold-text)]">
                                <MapPin className="h-3 w-3" />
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
          <div className="pa-card sticky top-4 p-5 text-center">
            <div className="inline-flex items-center gap-2 rounded-[3px] bg-[var(--pa-highlight)] px-3 py-1 text-xs font-bold text-[var(--pa-emerald-deep)]">
              <QrCode className="h-4 w-4 text-[var(--pa-emerald)]" />
              QR CHECK-IN RUANG TUNGGU (DINAMIS)
            </div>

            <p className="mt-2 text-xs text-[var(--pa-ink-muted)]">
              Setibanya di Pengadilan Agama Sanggau, pindai QR ini melalui aplikasi Antrean Sidang
              agar posisi Anda sah naik ke kelompok prioritas hadir.
            </p>

            <div className="mx-auto mt-4 flex h-60 w-60 items-center justify-center rounded-[4px] border-2 border-[var(--pa-emerald)] bg-white p-2">
              {qrDataUrl !== '' ? (
                <img
                  src={qrDataUrl}
                  alt="QR Check-In Dinamis Ruang Tunggu PA Sanggau"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-[var(--pa-ink-muted)]">Memuat QR...</span>
              )}
            </div>

            <p className="mt-3 font-mono text-sm font-bold tracking-wider text-[var(--pa-emerald-deep)]">
              {board?.qr.code ?? '—'}
            </p>

            <div className="mt-3">
              <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[var(--pa-highlight)]">
                <div
                  className="h-full bg-[var(--pa-gold)] transition-all duration-1000"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <p className="tabular-nums mt-1.5 text-xs text-[var(--pa-ink-muted)]">
                Kode berganti otomatis dalam <strong>{countdown} detik</strong> (Anti-Fake GPS)
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
