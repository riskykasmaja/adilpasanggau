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
        <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-12 text-center text-xs text-[#8f9b95]">
          Menyusun statistik eviden Zona Integritas...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Kolom Kiri (8 col) — General Statistic ala Template 3 */}
          <div className="space-y-5 lg:col-span-8">
            <div className="no-print flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-brand text-xl font-semibold tracking-tight text-white">
                  Statistik Eviden ZI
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
                  className="rounded-full border border-white/10 bg-[#141619] px-3 py-1.5 text-xs text-[#f4f6f5] focus:border-[#146c43] focus:outline-none"
                />
                <input
                  type="date"
                  aria-label="Tanggal akhir"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="rounded-full border border-white/10 bg-[#141619] px-3 py-1.5 text-xs text-[#f4f6f5] focus:border-[#146c43] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => applyPreset(firstDayOfMonthIso(), isoDateDaysAgo(0))}
                  className="rounded-full bg-[#f59e0b] text-[#0b0b0e] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#fbbf24]"
                >
                  Bulan Ini
                </button>
              </div>
            </div>

            {/* 3 Kartu Metrik Atas */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
                <p className="text-xs text-[#8f9b95]">Total Pendaftar</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-brand tabular-nums text-3xl font-bold text-white">
                    {report.summary.total_pendaftar}
                  </span>
                  <span className="text-[11px] font-medium text-[#22c55e]">
                    {report.summary.total_perkara_terlayani} perkara
                  </span>
                </div>
              </div>

              <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
                <p className="text-xs text-[#8f9b95]">Hadir Terverifikasi</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-brand tabular-nums text-3xl font-bold text-white">
                    {report.summary.total_hadir_terverifikasi}
                  </span>
                  <span className="text-[11px] font-medium text-[#f59e0b]">
                    {report.summary.tingkat_kehadiran_persen}%
                  </span>
                </div>
              </div>

              <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
                <p className="text-xs text-[#8f9b95]">Rata-Rata Tunggu</p>
                <div className="mt-2 flex items-baseline gap-2.5">
                  <span className="font-brand tabular-nums text-3xl font-bold text-white">
                    {report.summary.rata_rata_tunggu_menit} mnt
                  </span>
                  <span className="text-[11px] font-medium text-[#8f9b95]">
                    {report.summary.rata_rata_jarak_km} km
                  </span>
                </div>
              </div>
            </div>

            {/* 2 Kartu Tengah: Ring Kepuasan & Metode Verifikasi */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-white">Indeks Kepuasan</p>
                  <span className="text-[11px] text-[#f59e0b]">
                    {report.summary.rata_rata_bintang.toFixed(2)} / 5,00
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-5">
                  <svg className="h-24 w-24 shrink-0 -rotate-90" viewBox="0 0 96 96">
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
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="space-y-1">
                    <p className="font-brand tabular-nums text-2xl font-bold text-white">
                      {satPct}%
                    </p>
                    <p className="text-xs text-[#8f9b95]">
                      {report.summary.total_responden_survei} responden survei
                    </p>
                    <p className="text-[11px] text-[#6d7a73]">Bebas PII &middot; UU PDP 27/2022</p>
                  </div>
                </div>
              </div>

              <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-white">Metode Verifikasi</p>
                  <span className="text-[11px] text-[#8f9b95]">Periode Aktif</span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-[12px] bg-white/[0.03] p-3">
                    <p className="text-[#8f9b95]">Auto Geofence</p>
                    <p className="font-brand tabular-nums mt-1 text-lg font-semibold text-white">
                      {report.summary.metode_auto_geofence}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-white/[0.03] p-3">
                    <p className="text-[#8f9b95]">QR Dinamis 45s</p>
                    <p className="font-brand tabular-nums mt-1 text-lg font-semibold text-[#22c55e]">
                      {report.summary.metode_qr_geofence}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-white/[0.03] p-3">
                    <p className="text-[#8f9b95]">ACC Petugas</p>
                    <p className="font-brand tabular-nums mt-1 text-lg font-semibold text-white">
                      {report.summary.metode_manual_petugas}
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-white/[0.03] p-3">
                    <p className="text-[#8f9b95]">Anomali GPS</p>
                    <p className="font-brand tabular-nums mt-1 text-lg font-semibold text-[#f59e0b]">
                      {report.summary.anomali_gps_terdeteksi}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Grafik Batang Vertikal — Tren Harian */}
            <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-white">Tren Antrean Harian</p>
                <span className="text-[11px] text-[#8f9b95]">{report.daily.length} hari tercatat</span>
              </div>
              {report.daily.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6d7a73]">
                  Belum ada data harian pada periode ini.
                </p>
              ) : (
                <div className="mt-5 flex h-44 items-end gap-2 overflow-x-auto pb-1">
                  {report.daily.slice(-24).map((row) => {
                    const hPct = Math.max(8, Math.round((row.total_pendaftar / maxDaily) * 100));
                    return (
                      <div key={row.tanggal} className="flex min-w-[20px] flex-1 flex-col items-center gap-1.5">
                        <div className="flex h-36 w-full items-end justify-center rounded-full bg-white/[0.04]">
                          <div
                            title={`${row.tanggal}: ${row.total_pendaftar} pendaftar, ${row.hadir_terverifikasi} hadir`}
                            style={{ height: `${hPct}%` }}
                            className="w-2 rounded-full bg-gradient-to-t from-[#f59e0b] to-[#fbbf24]"
                          />
                        </div>
                        <span className="font-mono text-[9px] text-[#6d7a73]">
                          {row.tanggal.slice(8, 10)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Kolom Kanan (4 col) — Kartu Ringkasan ZI + 3 Tombol Bulat + Ulasan Terbaru */}
          <div className="space-y-5 lg:col-span-4">
            <div className="rounded-[18px] border border-white/15 bg-gradient-to-br from-[#1e2228] via-[#141619] to-[#0b0b0e] p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#f59e0b]">
                  Zona Integritas
                </span>
                <Award className="h-5 w-5 text-[#f59e0b]" />
              </div>
              <p className="font-brand tabular-nums mt-5 text-3xl font-bold">
                {report.summary.kunjungan_unik}
              </p>
              <p className="text-xs text-white/75">Pengunjung Unik Portal ADIL</p>
              <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-3 text-[11px] text-white/80">
                <span>PWA Terpasang: {report.summary.pengguna_pwa_standalone}</span>
                <span>Akses: {report.summary.total_akses_halaman}</span>
              </div>
            </div>

            {/* 3 Tombol Aksi Bulat ala Template 3 */}
            <div className="no-print grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/[0.08] bg-[#141619] py-4 text-xs font-medium text-[#f4f6f5] transition-colors hover:border-white/20 hover:bg-[#1e1e26]"
              >
                <Printer className="h-4 w-4 text-[#f59e0b]" />
                Cetak
              </button>
              <a
                href={csvUrl}
                className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/[0.08] bg-[#141619] py-4 text-xs font-medium text-[#f4f6f5] transition-colors hover:border-white/20 hover:bg-[#1e1e26]"
              >
                <Download className="h-4 w-4 text-[#22c55e]" />
                CSV
              </a>
              <button
                type="button"
                onClick={() => void loadReport(startDate, endDate)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/[0.08] bg-[#141619] py-4 text-xs font-medium text-[#f4f6f5] transition-colors hover:border-white/20 hover:bg-[#1e1e26]"
              >
                <RefreshCw className="h-4 w-4 text-[#8f9b95]" />
                Segarkan
              </button>
            </div>

            {/* Daftar Ulasan Terbaru ala Transactions */}
            <div className="rounded-[20px] border border-white/[0.08] bg-[#141619] p-5">
              <p className="text-sm font-semibold text-white">Ulasan Pihak Terbaru</p>
              {report.survey_feedback.length === 0 ? (
                <p className="mt-4 text-xs text-[#6d7a73]">
                  Belum ada ulasan kepuasan pada periode ini.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-white/[0.06]">
                  {report.survey_feedback.slice(0, 6).map((fb) => (
                    <li key={fb.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#f4f6f5]">
                          {fb.comment || 'Layanan berjalan baik dan tertib.'}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[#6d7a73]">{fb.created_at}</p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#f59e0b]">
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
      )}
    </div>
  );
}
