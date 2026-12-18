import { Award, Download, Printer, RefreshCw, Star } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { staffApi } from '../../lib/api';
import type { ZiReportResponse } from '../../types/queue';

function localIsoDate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isoDateDaysAgo(daysAgo: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - daysAgo);
  return localIsoDate(dt);
}

function firstDayOfMonthIso(): string {
  const dt = new Date();
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
}

export function ZiEvidencePanel() {
  const [startDate, setStartDate] = useState<string>(() => firstDayOfMonthIso());
  const [endDate, setEndDate] = useState<string>(() => isoDateDaysAgo(0));
  const [report, setReport] = useState<ZiReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async (start: string, end: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await staffApi.getZiReport(start, end);
      setReport(data);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(startDate, endDate);
  }, [loadReport, startDate, endDate]);

  const applyPreset = (start: string, end: string) => {
    setStartDate(start);
    setEndDate(end);
  };

  const csvUrl = `/api/v1/staff.php?action=zi_export_csv&start=${encodeURIComponent(startDate)}&end=${encodeURIComponent(endDate)}`;

  const maxDaily = Math.max(1, ...(report?.daily.map((d) => d.total_pendaftar) ?? [1]));
  const satPct = report ? Math.min(100, Math.max(0, report.summary.indeks_kepuasan_persen)) : 0;
  const ringCircumference = 2 * Math.PI * 38;
  const ringOffset = ringCircumference * (1 - satPct / 100);

  return (
    <div className="space-y-5">
      {errorMsg !== null && (
        <div className="rounded-[12px] border border-[#b42318]/40 bg-[#b42318]/10 px-4 py-3 text-xs text-[#fca5a5]">
          {errorMsg}
        </div>
      )}

      {loading || report === null ? (
        <div className="rounded-[4px] border border-white/[0.1] bg-[#111113] p-12 text-center text-xs text-[#8f9b95]">
          Menyusun statistik eviden Zona Integritas...
        </div>
      ) : (
        <div className="overflow-hidden rounded-[4px] border border-white/[0.1] bg-[#111113]">
          {/* Header Filter Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] bg-[#0d0d10] px-5 py-3.5">
            <div>
              <h2 className="font-brand text-base font-semibold tracking-tight text-white">
                Statistik Eviden Zona Integritas
              </h2>
              <p className="mt-0.5 text-xs text-[#8f9b95]">
                {report.satker} &middot; {report.period.start_date} s.d. {report.period.end_date}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Tanggal mulai"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-[4px] border border-white/[0.12] bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-[#f4f6f5] focus:border-[#f59e0b] focus:outline-none"
              />
              <input
                type="date"
                aria-label="Tanggal akhir"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-[4px] border border-white/[0.12] bg-[#111113] px-2.5 py-1.5 font-mono text-xs text-[#f4f6f5] focus:border-[#f59e0b] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => applyPreset(firstDayOfMonthIso(), isoDateDaysAgo(0))}
                className="rounded-[4px] bg-[#f59e0b] px-3 py-1.5 text-xs font-semibold text-[#09090b] hover:bg-[#fbbf24]"
              >
                Bulan Ini
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-white/[0.08] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Kolom Kiri (8 col) — Hairline Grid Metrik, Stacked Bar, & Tren */}
            <div className="divide-y divide-white/[0.08] lg:col-span-8">
              {/* 3 Metrik Utama dalam 1 Baris Hairline */}
              <div className="grid grid-cols-1 divide-y divide-white/[0.08] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8f9b95]">
                    Total Pendaftar
                  </p>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="font-brand tabular-nums text-2xl font-semibold text-white">
                      {report.summary.total_pendaftar}
                    </span>
                    <span className="text-xs font-medium text-[#22c55e]">
                      {report.summary.total_perkara_terlayani} perkara
                    </span>
                  </div>
                </div>

                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8f9b95]">
                    Hadir Terverifikasi
                  </p>
                  <div className="mt-2 flex items-baseline gap-2.5">
                    <span className="font-brand tabular-nums text-2xl font-semibold text-white">
                      {report.summary.total_hadir_terverifikasi}
                    </span>
                    <span className="text-xs font-medium text-[#f59e0b]">
                      {report.summary.tingkat_kehadiran_persen}% kehadiran
                    </span>
                  </div>
                </div>

                <div className="p-5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#8f9b95]">
                    Rata-Rata Tunggu
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-brand tabular-nums text-2xl font-semibold text-white">
                      {report.summary.rata_rata_tunggu_menit} mnt
                    </span>
                  </div>
                  <p className="mt-1 tabular-nums text-[11px] text-[#8f9b95]">
                    Rata-rata jarak daftar: <strong className="text-[#d4d4d8]">{report.summary.rata_rata_jarak_km} km</strong> dari PA Sanggau
                  </p>
                </div>
              </div>

              {/* 2 Panel Tengah: Indeks Kepuasan & Horizontal Stacked Bar Metode Verifikasi */}
              <div className="grid grid-cols-1 divide-y divide-white/[0.08] md:grid-cols-2 md:divide-x md:divide-y-0">
                <div className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#d4d4d8]">
                      Indeks Kepuasan
                    </p>
                    <span className="tabular-nums text-xs font-semibold text-[#f59e0b]">
                      {report.summary.rata_rata_bintang.toFixed(2)} / 5,00
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-5">
                    <svg className="h-20 w-20 shrink-0 -rotate-90" viewBox="0 0 96 96">
                      <circle
                        cx="48"
                        cy="48"
                        r="38"
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="7"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r="38"
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="7"
                        strokeLinecap="butt"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="space-y-1">
                      <p className="font-brand tabular-nums text-2xl font-semibold text-white">
                        {satPct}%
                      </p>
                      <p className="text-xs text-[#9aa6a0]">
                        {report.summary.total_responden_survei} responden survei
                      </p>
                      <p className="text-[11px] text-[#6d7a73]">Bebas PII &middot; UU PDP 27/2022</p>
                    </div>
                  </div>
                </div>

                <div className="p-5">
                  {(() => {
                    const mAuto = report.summary.metode_auto_geofence;
                    const mQr = report.summary.metode_qr_geofence;
                    const mManual = report.summary.metode_manual_petugas;
                    const mAnomaly = report.summary.anomali_gps_terdeteksi;
                    const totalM = Math.max(1, mAuto + mQr + mManual + mAnomaly);
                    const pct = (v: number): number => Math.round((v / totalM) * 100);
                    return (
                      <div>
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#d4d4d8]">
                            Metode Verifikasi
                          </p>
                          <span className="tabular-nums text-[11px] text-[#8f9b95]">
                            Total {mAuto + mQr + mManual + mAnomaly} kejadian
                          </span>
                        </div>
                        <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-[3px] bg-white/[0.06]">
                          {mQr > 0 && (
                            <div
                              style={{ width: `${pct(mQr)}%` }}
                              title={`QR Dinamis 45s: ${mQr}`}
                              className="h-full bg-[#22c55e]"
                            />
                          )}
                          {mAuto > 0 && (
                            <div
                              style={{ width: `${pct(mAuto)}%` }}
                              title={`Auto Geofence: ${mAuto}`}
                              className="h-full bg-[#38bdf8]"
                            />
                          )}
                          {mManual > 0 && (
                            <div
                              style={{ width: `${pct(mManual)}%` }}
                              title={`ACC Petugas: ${mManual}`}
                              className="h-full bg-[#d4d4d8]"
                            />
                          )}
                          {mAnomaly > 0 && (
                            <div
                              style={{ width: `${pct(mAnomaly)}%` }}
                              title={`Anomali GPS: ${mAnomaly}`}
                              className="h-full bg-[#ef4444]"
                            />
                          )}
                        </div>
                        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[#9aa6a0]">
                              <span className="h-2 w-2 rounded-full bg-[#22c55e]" /> QR Dinamis 45s
                            </span>
                            <strong className="tabular-nums text-white">{mQr}</strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[#9aa6a0]">
                              <span className="h-2 w-2 rounded-full bg-[#38bdf8]" /> Auto Geofence
                            </span>
                            <strong className="tabular-nums text-white">{mAuto}</strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[#9aa6a0]">
                              <span className="h-2 w-2 rounded-full bg-[#d4d4d8]" /> ACC Petugas
                            </span>
                            <strong className="tabular-nums text-white">{mManual}</strong>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[#9aa6a0]">
                              <span className="h-2 w-2 rounded-full bg-[#ef4444]" /> Anomali GPS
                            </span>
                            <strong className={`tabular-nums ${mAnomaly > 0 ? 'text-[#f87171]' : 'text-white'}`}>
                              {mAnomaly}
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Grafik Batang Vertikal — Tren Harian */}
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#d4d4d8]">
                    Tren Antrean Harian
                  </p>
                  <span className="tabular-nums text-[11px] text-[#8f9b95]">
                    {report.daily.length} hari tercatat
                  </span>
                </div>
                {report.daily.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#6d7a73]">
                    Belum ada data harian pada periode ini.
                  </p>
                ) : (
                  <div className="mt-4 flex h-44 items-end gap-2 overflow-x-auto border-b border-white/[0.08] pb-2">
                    {report.daily.slice(-24).map((row) => {
                      const hPct = Math.max(10, Math.round((row.total_pendaftar / maxDaily) * 100));
                      return (
                        <div key={row.tanggal} className="flex min-w-[28px] flex-1 flex-col items-center gap-1">
                          <span className="font-mono text-[10px] font-semibold text-[#d4d4d8]">
                            {row.total_pendaftar}
                          </span>
                          <div className="flex h-28 w-full items-end justify-center">
                            <div
                              title={`${row.tanggal}: ${row.total_pendaftar} pendaftar, ${row.hadir_terverifikasi} hadir`}
                              style={{ height: `${hPct}%` }}
                              className="w-4 rounded-t-[2px] bg-[#f59e0b]"
                            />
                          </div>
                          <span className="font-mono text-[10px] text-[#8f9b95]">
                            {row.tanggal.slice(8, 10)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Kolom Kanan (4 col) — Ringkasan ZI, Aksi, & Ulasan Utuh */}
            <div className="divide-y divide-white/[0.08] bg-[#0e0e11] lg:col-span-4">
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#f59e0b]">
                    Zona Integritas
                  </span>
                  <Award className="h-4 w-4 text-[#f59e0b]" />
                </div>
                <p className="font-brand tabular-nums mt-3 text-3xl font-semibold text-white">
                  {report.summary.kunjungan_unik}
                </p>
                <p className="text-xs text-[#9aa6a0]">Pengunjung Unik Portal ADIL</p>
                <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3 tabular-nums text-[11px] text-[#8f9b95]">
                  <span>PWA Terpasang: <strong className="text-white">{report.summary.pengguna_pwa_standalone}</strong></span>
                  <span>Akses: <strong className="text-white">{report.summary.total_akses_halaman}</strong></span>
                </div>
              </div>

              <div className="no-print grid grid-cols-3 divide-x divide-white/[0.08]">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex flex-col items-center justify-center gap-1.5 py-3.5 text-xs font-medium text-[#f4f6f5] transition-colors hover:bg-white/[0.04]"
                >
                  <Printer className="h-4 w-4 text-[#f59e0b]" />
                  Cetak
                </button>
                <a
                  href={csvUrl}
                  className="flex flex-col items-center justify-center gap-1.5 py-3.5 text-xs font-medium text-[#f4f6f5] transition-colors hover:bg-white/[0.04]"
                >
                  <Download className="h-4 w-4 text-[#22c55e]" />
                  CSV
                </a>
                <button
                  type="button"
                  onClick={() => void loadReport(startDate, endDate)}
                  className="flex flex-col items-center justify-center gap-1.5 py-3.5 text-xs font-medium text-[#f4f6f5] transition-colors hover:bg-white/[0.04]"
                >
                  <RefreshCw className="h-4 w-4 text-[#9aa6a0]" />
                  Segarkan
                </button>
              </div>

              <div className="p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#d4d4d8]">
                  Ulasan Pihak Terbaru
                </p>
                {report.survey_feedback.length === 0 ? (
                  <p className="mt-4 text-xs text-[#6d7a73]">
                    Belum ada ulasan kepuasan pada periode ini.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-white/[0.08]">
                    {report.survey_feedback.slice(0, 6).map((fb) => (
                      <li key={fb.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="whitespace-normal break-words text-xs leading-relaxed text-[#f4f6f5]">
                            {fb.comment || 'Layanan berjalan baik dan tertib.'}
                          </p>
                          <p className="mt-1 font-mono text-[10.5px] text-[#6d7a73]">{fb.created_at}</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-xs font-semibold text-[#f59e0b]">
                          <Star className="h-3 w-3 fill-[#f59e0b]" />
                          {fb.rating}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
