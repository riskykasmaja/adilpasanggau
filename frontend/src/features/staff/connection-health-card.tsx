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
    <section className="rounded-[14px] border border-white/[0.08] bg-[#121a16] p-5 text-[#f4f6f5]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--pa-border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#0e1a15]" />
            <h2 className="font-brand text-base font-semibold text-[#0e1a15]">
              Cek Koneksi &amp; Kesehatan Infrastruktur (Admin Only)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
            Uji langsung koneksi DB aplikasi, SIPP Read-Only, API GitHub, SSL HTTPS, dan izin{' '}
            <code>.env</code>.
            {data !== null ? ` · Terakhir diuji ${data.checked_at}` : ''}
          </p>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={() => void runCheck()}
          className="rounded-full bg-[#0b4f35] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#c9a252] ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Menguji...' : 'Uji Semua Koneksi'}
        </button>
      </div>

      {errorMsg !== null && (
        <div className="mt-3 border-l-2 border-[#b42318] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318]">
          {errorMsg}
        </div>
      )}

      {data !== null && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map(({ label, item }) => (
            <div
              key={label}
              className="flex items-start gap-3 border border-[var(--pa-border)] bg-[#fafafa] p-3.5 text-xs"
            >
              {item.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b42318]" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#0e1a15]">{label}</p>
                  <span
                    className={`font-mono text-[10.5px] font-semibold ${
                      item.ok ? 'text-[#166534]' : 'text-[#b42318]'
                    }`}
                  >
                    {item.ok ? 'TERHUBUNG' : 'BERMASALAH'}
                  </span>
                </div>
                <p className="mt-1 break-words text-[11.5px] leading-relaxed text-[var(--pa-ink-muted)]">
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
