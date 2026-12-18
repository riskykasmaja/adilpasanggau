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

  return (
    <div className="space-y-5">
      <div className="no-print rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="zi-start" className="mb-1 block text-xs font-semibold text-[var(--pa-ink-muted)]">
                Tanggal Mulai
              </label>
              <input
                id="zi-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="pa-input text-sm"
              />
            </div>
            <div>
              <label htmlFor="zi-end" className="mb-1 block text-xs font-semibold text-[var(--pa-ink-muted)]">
                Tanggal Akhir
              </label>
              <input
                id="zi-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="pa-input text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset(isoDateDaysAgo(0), isoDateDaysAgo(0))}
                className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 px-2.5 py-2 text-xs"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => applyPreset(isoDateDaysAgo(6), isoDateDaysAgo(0))}
                className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 px-2.5 py-2 text-xs"
              >
                7 Hari
              </button>
              <button
                type="button"
                onClick={() => applyPreset(firstDayOfMonthIso(), isoDateDaysAgo(0))}
                className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 px-2.5 py-2 text-xs"
              >
                Bulan Ini
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadReport(startDate, endDate)}
              className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Muat Ulang
            </button>
            <a
              href={csvUrl}
              className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh CSV Eviden ZI
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full bg-[#0b4f35] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50 inline-flex items-center gap-1.5 px-3 py-2 text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              Cetak Laporan ZI
            </button>
          </div>
        </div>
      </div>

      {errorMsg !== null && (
        <div className="rounded-[4px] border border-[var(--pa-danger)] bg-[var(--pa-danger-bg)] p-3 text-sm text-[var(--pa-danger)]">
          {errorMsg}
        </div>
      )}

      {loading || report === null ? (
        <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-8 text-center text-sm text-[var(--pa-ink-muted)]">
          Menyusun statistik eviden Zona Integritas...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Kop laporan eviden resmi saat ditampilkan maupun dicetak */}
          <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase text-[var(--pa-gold-text)]">
                  <Award className="h-4 w-4" />
                  Eviden Pembangunan Zona Integritas (Area Peningkatan Kualitas Pelayanan Publik)
                </p>
                <h2 className="mt-1 text-xl font-bold text-[var(--pa-emerald-deep)]">
                  Laporan Pemanfaatan ADIL (Antrean Dinamis &amp; Integrasi Lokasi) —{' '}
                  {report.satker}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
                  Periode: <strong>{report.period.start_date}</strong> s.d.{' '}
                  <strong>{report.period.end_date}</strong> • Bebas PII/NIK (UU PDP No. 27/2022)
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-[10px] bg-[#f8faf9] p-3">
                <p className="text-[11px] font-semibold text-[var(--pa-ink-muted)]">
                  Total Pendaftar Antrean
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[var(--pa-emerald-deep)]">
                  {report.summary.total_pendaftar}
                </p>
                <p className="text-[11px] text-[var(--pa-ink-muted)]">
                  {report.summary.total_perkara_terlayani} perkara terlayani
                </p>
              </div>

              <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
                <p className="text-[11px] font-semibold text-[var(--pa-ink-muted)]">
                  Hadir Terverifikasi
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[var(--pa-emerald-deep)]">
                  {report.summary.total_hadir_terverifikasi}
                </p>
                <p className="text-[11px] text-[var(--pa-emerald)]">
                  Tingkat hadir {report.summary.tingkat_kehadiran_persen}% • Selesai:{' '}
                  {report.summary.total_selesai_sidang}
                </p>
              </div>

              <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
                <p className="text-[11px] font-semibold text-[var(--pa-ink-muted)]">
                  Pengunjung Unik Portal
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[var(--pa-emerald-deep)]">
                  {report.summary.kunjungan_unik}
                </p>
                <p className="text-[11px] text-[var(--pa-ink-muted)]">
                  {report.summary.pengguna_pwa_standalone} terpasang PWA •{' '}
                  {report.summary.total_akses_halaman} akses
                </p>
              </div>

              <div className="rounded-[3px] border border-[var(--pa-border)] bg-white p-3">
                <p className="text-[11px] font-semibold text-[var(--pa-ink-muted)]">
                  Efisiensi Waktu &amp; Jarak
                </p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-[var(--pa-emerald-deep)]">
                  {report.summary.rata_rata_tunggu_menit} mnt
                </p>
                <p className="text-[11px] text-[var(--pa-ink-muted)]">
                  Rata-rata jarak daftar {report.summary.rata_rata_jarak_km} km
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-[2px] border border-[#c9a252]/70 bg-[#faf7ef] px-3 py-2">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--pa-gold-text)]">
                  <Star className="h-3.5 w-3.5 fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]" />
                  Kepuasan Layanan:
                </span>{' '}
                <strong className="tabular-nums text-[var(--pa-emerald-deep)]">
                  {report.summary.rata_rata_bintang.toFixed(2)} / 5,00
                </strong>{' '}
                <span className="text-[var(--pa-ink-muted)]">
                  ({report.summary.indeks_kepuasan_persen}% • {report.summary.total_responden_survei} resp.)
                </span>
              </div>
              <div className="rounded-[3px] border border-[var(--pa-border)] px-3 py-2">
                Validasi Mandiri (Auto GPS / QR):{' '}
                <strong className="tabular-nums text-[var(--pa-emerald-deep)]">
                  {report.summary.metode_auto_geofence} / {report.summary.metode_qr_geofence}
                </strong>
              </div>
              <div className="rounded-[3px] border border-[var(--pa-border)] px-3 py-2">
                Validasi Manual Petugas:{' '}
                <strong className="tabular-nums text-[var(--pa-emerald-deep)]">
                  {report.summary.metode_manual_petugas}
                </strong>
              </div>
              <div className="rounded-[3px] border border-[var(--pa-border)] px-3 py-2">
                Anomali GPS Terdeteksi:{' '}
                <strong className="tabular-nums text-[var(--pa-danger)]">
                  {report.summary.anomali_gps_terdeteksi}
                </strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-4">
              <h3 className="mb-3 text-sm font-bold text-[var(--pa-emerald-deep)]">
                Distribusi Survei Kepuasan (Bintang 1–5)
              </h3>
              <div className="space-y-2 text-xs">
                {(['5', '4', '3', '2', '1'] as const).map((starKey) => {
                  const count = report.summary.distribusi_bintang[starKey] ?? 0;
                  const total = Math.max(1, report.summary.total_responden_survei);
                  const pct = report.summary.total_responden_survei > 0 ? Math.round((count / total) * 100) : 0;
                  return (
                    <div key={starKey} className="flex items-center gap-2.5">
                      <span className="tabular-nums inline-flex w-12 items-center gap-1 font-semibold">
                        <Star className="h-3.5 w-3.5 fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]" />
                        {starKey}
                      </span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-[2px] bg-[var(--pa-highlight)]">
                        <div
                          className="h-full bg-[var(--pa-emerald)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="tabular-nums w-16 text-right text-[var(--pa-ink-muted)]">
                        {count} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-4">
              <h3 className="mb-3 text-sm font-bold text-[var(--pa-emerald-deep)]">
                Masukan Anonim Masyarakat Terbaru
              </h3>
              {report.survey_feedback.length === 0 ? (
                <p className="text-xs text-[var(--pa-ink-muted)]">
                  Belum ada responden survei pada rentang tanggal ini.
                </p>
              ) : (
                <ul className="max-h-44 space-y-2 overflow-y-auto text-xs">
                  {report.survey_feedback.map((fb) => (
                    <li key={fb.id} className="rounded-[3px] border border-[var(--pa-border)] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-0.5 font-bold text-[var(--pa-gold-text)]">
                          <Star className="h-3 w-3 fill-[var(--pa-gold-bright)] text-[var(--pa-gold)]" />
                          {fb.rating}/5 • {fb.ruangan_nama}
                        </span>
                        <span className="tabular-nums text-[11px] text-[var(--pa-ink-muted)]">
                          {fb.tanggal}
                        </span>
                      </div>
                      {fb.comment !== '' && (
                        <p className="mt-1 text-[var(--pa-ink)]">{fb.comment}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] overflow-x-auto p-4">
            <h3 className="mb-3 text-sm font-bold text-[var(--pa-emerald-deep)]">
              Rekapitulasi Harian Layanan
            </h3>
            {report.daily.length === 0 ? (
              <p className="text-xs text-[var(--pa-ink-muted)]">
                Belum ada catatan transaksi pada rentang tanggal ini.
              </p>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#eef2f0] bg-white text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#8a938f]">
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2 text-right">Pendaftar</th>
                    <th className="px-3 py-2 text-right">Hadir Sah</th>
                    <th className="px-3 py-2 text-right">Selesai</th>
                    <th className="px-3 py-2 text-right">QR+GPS</th>
                    <th className="px-3 py-2 text-right">Manual</th>
                    <th className="px-3 py-2 text-right">Pengunjung Unik</th>
                    <th className="px-3 py-2 text-right">PWA</th>
                    <th className="px-3 py-2 text-right">Survei (★)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pa-border)] tabular-nums">
                  {report.daily.map((row) => (
                    <tr key={row.tanggal}>
                      <td className="px-3 py-2 font-medium">{row.tanggal}</td>
                      <td className="px-3 py-2 text-right">{row.total_pendaftar}</td>
                      <td className="px-3 py-2 text-right">{row.hadir_terverifikasi}</td>
                      <td className="px-3 py-2 text-right">{row.selesai_sidang}</td>
                      <td className="px-3 py-2 text-right">{row.metode_qr_geofence}</td>
                      <td className="px-3 py-2 text-right">{row.metode_manual_petugas}</td>
                      <td className="px-3 py-2 text-right">{row.kunjungan_unik}</td>
                      <td className="px-3 py-2 text-right">{row.pwa_standalone}</td>
                      <td className="px-3 py-2 text-right">
                        {row.responden_survei > 0
                          ? `${row.rata_rata_bintang.toFixed(1)} (${row.responden_survei})`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-4">
              <h3 className="mb-2.5 text-sm font-bold text-[var(--pa-emerald-deep)]">
                Distribusi per Ruang Sidang
              </h3>
              {report.by_room.length === 0 ? (
                <p className="text-xs text-[var(--pa-ink-muted)]">Belum ada data ruang sidang.</p>
              ) : (
                <ul className="divide-y divide-[var(--pa-border)] text-xs">
                  {report.by_room.map((rm) => (
                    <li key={rm.ruangan_nama} className="flex items-center justify-between py-2">
                      <span className="font-medium">{rm.ruangan_nama}</span>
                      <span className="tabular-nums text-[var(--pa-ink-muted)]">
                        Daftar: <strong>{rm.total_pendaftar}</strong> • Hadir:{' '}
                        <strong>{rm.hadir_terverifikasi}</strong> • Selesai:{' '}
                        <strong>{rm.selesai_sidang}</strong>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-[14px] bg-white shadow-[0_1px_2px_rgba(14,26,21,0.04)] p-4">
              <h3 className="mb-2.5 text-sm font-bold text-[var(--pa-emerald-deep)]">
                Distribusi per Jenis Perkara
              </h3>
              {report.by_case_type.length === 0 ? (
                <p className="text-xs text-[var(--pa-ink-muted)]">Belum ada data perkara.</p>
              ) : (
                <ul className="divide-y divide-[var(--pa-border)] text-xs">
                  {report.by_case_type.map((ct) => (
                    <li key={ct.jenis_perkara} className="flex items-center justify-between py-2">
                      <span>{ct.jenis_perkara}</span>
                      <strong className="tabular-nums text-[var(--pa-emerald-deep)]">
                        {ct.jumlah}
                      </strong>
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
