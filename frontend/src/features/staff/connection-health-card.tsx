import { Activity, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { staffApi } from '../../lib/api';
import type { ConnectionHealthResponse } from '../../types/queue';

export function ConnectionHealthCard() {
  const [data, setData] = useState<ConnectionHealthResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setChecking(true);
    setErrorMsg(null);
    try {
      const res = await staffApi.checkConnections();
      setData(res);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
  }, [runCheck]);

  const rows =
    data !== null
      ? [
          { label: 'Basis Data Aplikasi', item: data.checks.app_db },
          { label: 'SIPP (100% Read-Only)', item: data.checks.sipp },
          { label: 'Koneksi GitHub Updater', item: data.checks.github },
          { label: 'Keamanan Server & .env', item: data.checks.server },
        ]
      : [];

  return (
    <section className="divide-y divide-white/[0.08] text-[#f4f4f5]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-[#f59e0b]" />
            <h2 className="font-brand text-sm font-semibold text-[#f4f4f5]">
              Cek Koneksi &amp; Kesehatan Infrastruktur (Admin Only)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Uji langsung koneksi DB aplikasi, SIPP Read-Only, API GitHub, SSL HTTPS, dan izin{' '}
            <code className="font-mono text-[#d4d4d8]">.env</code>.
            {data !== null ? ` · Terakhir diuji ${data.checked_at}` : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={() => void runCheck()}
          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#f59e0b] px-3.5 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#fbbf24] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#09090b] ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Menguji...' : 'Uji Semua Koneksi'}
        </button>
      </div>

      {errorMsg !== null && (
        <div className="border-l-2 border-[#ef4444] bg-[#ef4444]/10 px-6 py-3 text-xs text-[#f87171]">
          {errorMsg}
        </div>
      )}

      {data !== null && (
        <div className="grid grid-cols-1 divide-y divide-white/[0.08] md:grid-cols-2 md:divide-x md:divide-y-0">
          {rows.map(({ label, item }) => (
            <div
              key={label}
              className="flex min-w-0 items-start gap-3 border-b border-white/[0.08] px-6 py-4 text-xs"
            >
              {item.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80]" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#f87171]" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#f4f4f5]">{label}</p>
                  <span
                    className={`rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      item.ok
                        ? 'border-[#22c55e]/20 bg-[#22c55e]/10 text-[#4ade80]'
                        : 'border-[#ef4444]/20 bg-[#ef4444]/10 text-[#f87171]'
                    }`}
                  >
                    {item.ok ? 'TERHUBUNG' : 'BERMASALAH'}
                  </span>
                </div>
                <p className="mt-1.5 break-words text-[11.5px] leading-relaxed text-[#a1a1aa]">
                  {item.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
