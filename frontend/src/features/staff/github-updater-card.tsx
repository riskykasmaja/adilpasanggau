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
    <section className="rounded-[14px] border border-white/[0.08] bg-[#121a16] p-5 text-[#f4f6f5]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--pa-border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[var(--pa-emerald)]" />
            <h2 className="font-brand text-base font-semibold text-[#0e1a15]">
              Pembaruan Sistem dari GitHub (Admin Only)
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--pa-ink-muted)]">
            Pembaruan aman tanpa SSH/git CLI (cURL + ZipArchive PHP). Berkas <code>.env</code> dan
            folder <code>storage/</code> tidak pernah ditimpa.
          </p>
        </div>

        <button
          type="button"
          disabled={checking || applying}
          onClick={() => void handleCheck()}
          className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Memeriksa GitHub...' : 'Cek Update GitHub'}
        </button>
      </div>

      {infoMsg !== null && (
        <div className="mt-3 border-l-2 border-[#166534] bg-[#edf7f0] px-3 py-2 text-xs text-[#166534]">
          {infoMsg}
        </div>
      )}
      {errorMsg !== null && (
        <div className="mt-3 border-l-2 border-[#b42318] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318]">
          {errorMsg}
        </div>
      )}

      {diag !== null && (
        <div className="mt-4 grid grid-cols-1 gap-4 text-xs md:grid-cols-2">
          <div className="space-y-1.5 border border-[var(--pa-border)] bg-[#fafafa] p-3.5">
            <p className="font-semibold text-[#0e1a15]">Versi Terpasang</p>
            <p className="font-mono text-xs text-[#0e1a15]">
              v{diag.app_version}
              {diag.installed_short_sha !== '' ? ` · ${diag.installed_short_sha}` : ' · awal'}
            </p>
            <p className="text-[11px] text-[var(--pa-ink-muted)]">
              Sumber:{' '}
              <code className="font-mono text-[#0e1a15]">
                {diag.repo}@{diag.branch}
              </code>
            </p>
            {diag.installed_at !== '' && (
              <p className="text-[11px] text-[var(--pa-ink-muted)]">
                Terakhir diperbarui: {diag.installed_at}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border border-[var(--pa-border)] bg-[#fafafa] p-3.5">
            <p className="inline-flex items-center gap-1.5 font-semibold text-[#0e1a15]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#166534]" />
              Kesiapan Hosting cPanel
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px]">
              <span>PHP {diag.hosting.php_version}</span>
              <span className={diag.hosting.has_curl ? 'text-[#166534]' : 'text-[#866224]'}>
                cURL: {diag.hosting.has_curl ? 'OK' : 'Fallback'}
              </span>
              <span className={diag.hosting.has_zip ? 'text-[#166534]' : 'text-[#b42318]'}>
                ZipArchive: {diag.hosting.has_zip ? 'OK' : 'OFF'}
              </span>
              <span
                className={
                  diag.hosting.writable_root && diag.hosting.writable_public
                    ? 'text-[#166534]'
                    : 'text-[#b42318]'
                }
              >
                Izin Tulis: {diag.hosting.writable_root && diag.hosting.writable_public ? 'OK' : 'NO'}
              </span>
            </div>
          </div>
        </div>
      )}

      {remote !== null && (
        <div className="mt-4 border border-[var(--pa-border)] bg-white p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-[#0e1a15]">
                Commit Terbaru GitHub:{' '}
                <code className="font-mono text-[#866224]">{remote.short_sha}</code>
              </p>
              <p className="mt-0.5 text-[var(--pa-ink)]">{remote.message}</p>
              <p className="mt-0.5 text-[11px] text-[var(--pa-ink-muted)]">
                {remote.author} · {remote.date}
              </p>
            </div>

            {hasUpdate && !confirmApply && (
              <button
                type="button"
                disabled={!readyForUpdate || applying}
                onClick={() => setConfirmApply(true)}
                className="rounded-full bg-[#0b4f35] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <CloudDownload className="h-3.5 w-3.5 text-[#c9a252]" />
                Pasang Update Sekarang
              </button>
            )}
          </div>

          {confirmApply && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--pa-border)] pt-3">
              <p className="text-[11.5px] font-medium text-[#866224]">
                Konfirmasi: pasang commit <code>{remote.short_sha}</code> ke server hosting ini?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setConfirmApply(false)}
                  className="rounded-full border border-[#dce3df] bg-white font-medium text-[#454a48] transition-colors hover:bg-[#f2f4f3] disabled:opacity-50 px-3 py-1.5 text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => void handleApply()}
                  className="rounded-full bg-[#0b4f35] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
                >
                  <CloudDownload className="h-3.5 w-3.5 text-[#c9a252]" />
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
