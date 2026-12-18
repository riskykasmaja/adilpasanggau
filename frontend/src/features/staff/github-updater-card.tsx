import { CloudDownload, GitBranch, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { staffApi } from '../../lib/api';
import type { UpdateRemoteCommit, UpdaterDiagnostics } from '../../types/queue';

interface GithubUpdaterCardProps {
  csrfToken: string;
  onUpdated: () => void;
}

export function GithubUpdaterCard({ csrfToken, onUpdated }: GithubUpdaterCardProps) {
  const [diag, setDiag] = useState<UpdaterDiagnostics | null>(null);
  const [remote, setRemote] = useState<UpdateRemoteCommit | null>(null);
  const [hasUpdate, setHasUpdate] = useState<boolean>(false);
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void staffApi
      .getUpdateStatus()
      .then((res) => {
        if (alive) {
          setDiag(res.diagnostics);
        }
      })
      .catch((err: unknown) => {
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setConfirmApply(false);
    try {
      const res = await staffApi.checkGithubUpdate();
      setDiag(res.diagnostics);
      setRemote(res.remote);
      setHasUpdate(res.has_update);
      setInfoMsg(
        res.has_update
          ? `Tersedia pembaruan baru (${res.remote.short_sha}) di GitHub.`
          : `Aplikasi sudah menggunakan commit terbaru (${res.remote.short_sha}).`,
      );
      onUpdated();
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setChecking(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await staffApi.applyGithubUpdate(csrfToken);
      setDiag(res.diagnostics);
      setHasUpdate(false);
      setConfirmApply(false);
      setInfoMsg(
        `${res.message} (${res.synced.length} komponen diperbarui; .env & basis data aman terjaga).`,
      );
      onUpdated();
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setApplying(false);
    }
  };

  const hosting = diag?.hosting ?? null;
  const readyForUpdate =
    hosting !== null &&
    hosting.has_zip &&
    hosting.writable_root &&
    hosting.writable_public &&
    (hosting.has_curl || hosting.has_openssl);

  return (
    <section className="divide-y divide-white/[0.08] text-[#f4f4f5]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 shrink-0 text-[#4ade80]" />
            <h2 className="font-brand text-sm font-semibold text-[#f4f4f5]">
              Pembaruan Sistem dari GitHub (Admin Only)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Pembaruan aman tanpa SSH/git CLI (cURL + ZipArchive PHP). Berkas{' '}
            <code className="font-mono text-[#d4d4d8]">.env</code> dan folder{' '}
            <code className="font-mono text-[#d4d4d8]">storage/</code> tidak pernah ditimpa.
          </p>
        </div>

        <button
          type="button"
          disabled={checking || applying}
          onClick={() => void handleCheck()}
          className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#18181b] px-3.5 py-1.5 text-xs font-medium text-[#f4f4f5] transition-colors hover:bg-white/10 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Memeriksa GitHub...' : 'Cek Update GitHub'}
        </button>
      </div>

      {infoMsg !== null && (
        <div className="border-l-2 border-[#22c55e] bg-[#22c55e]/10 px-6 py-3 text-xs text-[#4ade80]">
          {infoMsg}
        </div>
      )}
      {errorMsg !== null && (
        <div className="border-l-2 border-[#ef4444] bg-[#ef4444]/10 px-6 py-3 text-xs text-[#f87171]">
          {errorMsg}
        </div>
      )}

      {diag !== null && (
        <div className="grid grid-cols-1 divide-y divide-white/[0.08] text-xs md:grid-cols-2 md:divide-x md:divide-y-0">
          <div className="min-w-0 space-y-1.5 px-6 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#a1a1aa]">
              Versi Terpasang
            </p>
            <p className="font-mono text-sm font-semibold text-[#f4f4f5]">
              v{diag.app_version}
              {diag.installed_short_sha !== '' ? ` · ${diag.installed_short_sha}` : ' · awal'}
            </p>
            <p className="text-[11px] text-[#a1a1aa]">
              Sumber:{' '}
              <code className="break-all font-mono text-[#d4d4d8]">
                {diag.repo}@{diag.branch}
              </code>
            </p>
            {diag.installed_at !== '' && (
              <p className="text-[11px] text-[#a1a1aa]">
                Terakhir diperbarui: {diag.installed_at}
              </p>
            )}
          </div>

          <div className="min-w-0 space-y-2 px-6 py-4">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#a1a1aa]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#4ade80]" />
              Kesiapan Hosting cPanel
            </p>
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="rounded-[4px] border border-white/[0.1] bg-[#18181b] px-2 py-0.5 text-[#d4d4d8]">
                PHP {diag.hosting.php_version}
              </span>
              <span
                className={`rounded-[4px] border px-2 py-0.5 ${
                  diag.hosting.has_curl
                    ? 'border-[#22c55e]/20 bg-[#22c55e]/10 text-[#4ade80]'
                    : 'border-[#f59e0b]/20 bg-[#f59e0b]/10 text-[#fbbf24]'
                }`}
              >
                cURL: {diag.hosting.has_curl ? 'OK' : 'Fallback'}
              </span>
              <span
                className={`rounded-[4px] border px-2 py-0.5 ${
                  diag.hosting.has_zip
                    ? 'border-[#22c55e]/20 bg-[#22c55e]/10 text-[#4ade80]'
                    : 'border-[#ef4444]/20 bg-[#ef4444]/10 text-[#f87171]'
                }`}
              >
                ZipArchive: {diag.hosting.has_zip ? 'OK' : 'OFF'}
              </span>
              <span
                className={`rounded-[4px] border px-2 py-0.5 ${
                  diag.hosting.writable_root && diag.hosting.writable_public
                    ? 'border-[#22c55e]/20 bg-[#22c55e]/10 text-[#4ade80]'
                    : 'border-[#ef4444]/20 bg-[#ef4444]/10 text-[#f87171]'
                }`}
              >
                Izin Tulis: {diag.hosting.writable_root && diag.hosting.writable_public ? 'OK' : 'NO'}
              </span>
            </div>
          </div>
        </div>
      )}

      {remote !== null && (
        <div className="px-6 py-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-[#f4f4f5]">
                Commit Terbaru GitHub:{' '}
                <code className="break-all font-mono text-[#fbbf24]">{remote.short_sha}</code>
              </p>
              <p className="mt-1 break-words text-[#e4e4e7]">{remote.message}</p>
              <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                {remote.author} · {remote.date}
              </p>
            </div>

            {hasUpdate && !confirmApply && (
              <button
                type="button"
                disabled={!readyForUpdate || applying}
                onClick={() => setConfirmApply(true)}
                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#f59e0b] px-3.5 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#fbbf24] disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5 text-[#09090b]" />
                Pasang Update Sekarang
              </button>
            )}
          </div>

          {confirmApply && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3">
              <p className="text-[11.5px] font-medium text-[#fbbf24]">
                Konfirmasi: pasang commit <code className="font-mono">{remote.short_sha}</code> ke server hosting ini?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setConfirmApply(false)}
                  className="rounded-[4px] border border-white/[0.12] bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => void handleApply()}
                  className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#f59e0b] px-3.5 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#fbbf24] disabled:opacity-50"
                >
                  <CloudDownload className="h-3.5 w-3.5 text-[#09090b]" />
                  {applying ? 'Memasang Update...' : 'Ya, Pasang Sekarang'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
