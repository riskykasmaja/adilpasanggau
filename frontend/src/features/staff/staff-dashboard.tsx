import {
  AlertTriangle,
  Award,
  Eye,
  EyeOff,
  ListOrdered,
  LogOut,
  Map as MapIcon,
  Monitor,
  RefreshCw,
  Settings,
  SkipForward,
  UserCheck,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { TurnstileWidget } from '../../components/turnstile-widget';
import { staffApi } from '../../lib/api';
import { formatDistanceId } from '../../lib/gps';
import type { StaffBoardResponse, StaffEntry, StaffUser } from '../../types/queue';

const OtwMap = lazy(() => import('./otw-map').then((m) => ({ default: m.OtwMap })));
const SettingsAndAuditPanel = lazy(() =>
  import('./settings-and-audit-panel').then((m) => ({ default: m.SettingsAndAuditPanel })),
);
const ZiEvidencePanel = lazy(() =>
  import('./zi-evidence-panel').then((m) => ({ default: m.ZiEvidencePanel })),
);

const STATUS_LABELS: Record<string, string> = {
  PRE_QUEUE: 'Dalam Perjalanan',
  ARRIVED_VERIFIED: 'Sah Tiba',
  IN_SESSION: 'Sedang Sidang',
  SKIPPED: 'Ditunda',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

const METHOD_LABELS: Record<string, string> = {
  auto_geofence: 'Auto Geofence',
  qr_geofence: 'QR Ruang Tunggu',
  manual_staff: 'ACC Petugas',
};

type StaffTab = 'queue' | 'map' | 'zi' | 'settings';

export function StaffDashboard() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [csrfToken, setCsrfToken] = useState('');
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [captchaQuestion, setCaptchaQuestion] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [tab, setTab] = useState<StaffTab>('queue');
  const [board, setBoard] = useState<StaffBoardResponse | null>(null);
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      const data = await staffApi.getBoard();
      setBoard(data);
      setErrorMsg(null);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      try {
        const me = await staffApi.me();
        if (!alive) {
          return;
        }
        setUser(me.user);
        setCsrfToken(me.csrf_token);
        setTurnstileSiteKey(me.turnstile_site_key ?? '');
        if (me.authenticated) {
          const data = await staffApi.getBoard();
          if (alive) {
            setBoard(data);
          }
        }
      } catch (err) {
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
      } finally {
        if (alive) {
          setCheckingAuth(false);
        }
      }
    };
    void init();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (user === null || (tab !== 'queue' && tab !== 'map')) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadBoard();
      }
    }, 5000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void loadBoard();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [user, tab, loadBoard]);

  const loadCaptcha = useCallback(async () => {
    try {
      const res = await staffApi.captcha();
      setCaptchaQuestion(res.question);
      setCaptchaAnswer('');
    } catch {
      setCaptchaQuestion('');
    }
  }, []);

  useEffect(() => {
    if (user === null && turnstileSiteKey === '') {
      void loadCaptcha();
    }
  }, [user, turnstileSiteKey, loadCaptcha]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setErrorMsg(null);
    try {
      const res = await staffApi.login(username, password, turnstileToken, totpCode, captchaAnswer);
      setTurnstileToken('');
      setUser(res.user);
      setCsrfToken(res.csrf_token);
      setPassword('');
      setCaptchaAnswer('');
      await loadBoard();
    } catch (err) {
      setTurnstileResetKey((k) => k + 1);
      if (turnstileSiteKey === '') {
        void loadCaptcha();
      }
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await staffApi.logout(csrfToken);
    } catch {
      // Tetap bersihkan sesi lokal bila server sudah kedaluwarsa.
    } finally {
      setUser(null);
      setBoard(null);
    }
  };

  const handleTransition = async (entryId: number, transition: string) => {
    setActionBusyId(entryId);
    setErrorMsg(null);
    try {
      await staffApi.transition(entryId, transition, csrfToken);
      await loadBoard();
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setActionBusyId(null);
    }
  };

  if (checkingAuth) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-sm text-[#9aa39e]">
        Memeriksa sesi petugas sidang...
      </div>
    );
  }

  if (user === null) {
    return (
      <div className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-10">
        <div className="grid w-full overflow-hidden rounded-[4px] border border-[#dce3df] bg-white shadow-sm md:grid-cols-12">
          <div className="flex flex-col justify-between bg-[#0b120f] p-8 text-[#f4f6f5] md:col-span-5">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand/adil-mark-banana.png"
                  alt="ADIL"
                  className="h-8 w-8 object-contain"
                />
                <span className="font-brand text-base font-semibold tracking-tight text-white">
                  ADIL
                </span>
              </div>
              <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.16em] text-[#9aa39e]">
                Pengadilan Agama Sanggau
              </p>
              <h1 className="font-brand mt-2 text-2xl font-semibold leading-snug tracking-tight text-white">
                Panel Kendali Sidang
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[#a8b2ad]">
                Kelola antrean dinamis, validasi kehadiran QR, dan pantau pergerakan pihak secara
                real-time.
              </p>
            </div>
            <p className="mt-8 border-t border-white/10 pt-4 text-[11px] text-[#7d8782]">
              Seluruh aktivitas tercatat dalam log audit Zona Integritas.
            </p>
          </div>

          <div className="p-8 md:col-span-7">
            <h2 className="font-brand text-lg font-semibold text-[#0e1a15]">Masuk Akun Petugas</h2>
            <p className="mt-1 text-xs text-[#676b69]">
              Masukkan nama pengguna dan kata sandi resmi Anda.
            </p>

            {errorMsg !== null && (
              <div className="mt-4 border-l-2 border-[#b42318] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-4">
              <div>
                <label htmlFor="staff-user" className="mb-1.5 block text-xs font-medium text-[#2c3531]">
                  Nama Pengguna
                </label>
                <input
                  id="staff-user"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="pa-sheet-input"
                  autoComplete="username"
                  required
                />
              </div>

              <div>
                <label htmlFor="staff-pass" className="mb-1.5 block text-xs font-medium text-[#2c3531]">
                  Kata Sandi
                </label>
                <div className="relative">
                  <input
                    id="staff-pass"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pa-sheet-input pr-11"
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-[2px] p-1.5 text-[var(--pa-ink-muted)] hover:bg-[var(--pa-highlight)]"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="staff-totp" className="mb-1.5 block text-xs font-medium text-[#2c3531]">
                  Kode 2FA <span className="font-normal text-[#676b69]">(Authenticator · Opsional)</span>
                </label>
                <input
                  id="staff-totp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6 digit kode OTP"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="pa-sheet-input font-mono tracking-[0.2em]"
                  autoComplete="one-time-code"
                />
              </div>

              {turnstileSiteKey === '' && captchaQuestion !== '' && (
                <div>
                  <label
                    htmlFor="staff-captcha"
                    className="mb-1.5 block text-xs font-medium text-[#2c3531]"
                  >
                    Verifikasi Keamanan
                  </label>
                  <div className="flex items-center gap-2">
                    <img
                      src={captchaQuestion}
                      alt="Kode verifikasi keamanan"
                      className="h-[42px] w-[150px] shrink-0 rounded-[2px] border border-[#dce3df] bg-[#f4f6f5] object-contain select-none"
                    />
                    <input
                      id="staff-captcha"
                      type="text"
                      maxLength={5}
                      placeholder="5 karakter"
                      value={captchaAnswer}
                      onChange={(e) =>
                        setCaptchaAnswer(
                          e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5),
                        )
                      }
                      className="pa-sheet-input flex-1 font-mono uppercase tracking-[0.15em]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => void loadCaptcha()}
                      className="rounded-[2px] border border-[#dce3df] px-2.5 py-2 text-xs text-[#676b69] hover:bg-[#f4f6f5]"
                      aria-label="Muat ulang captcha"
                    >
                      ↻
                    </button>
                  </div>
                </div>
              )}

              <TurnstileWidget
                siteKey={turnstileSiteKey}
                action="staff_login"
                resetKey={turnstileResetKey}
                onToken={setTurnstileToken}
              />

              <button
                type="submit"
                disabled={loginBusy || (turnstileSiteKey !== '' && turnstileToken === '')}
                className="pa-btn-primary min-h-[44px] w-full py-2.5 text-sm"
              >
                {loginBusy ? 'Memverifikasi...' : 'Masuk Panel Petugas'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const entries = board?.entries ?? [];
  const roomNames = Array.from(new Set(entries.map((e) => e.ruangan_nama)));
  const filteredEntries =
    roomFilter === 'ALL' ? entries : entries.filter((e) => e.ruangan_nama === roomFilter);

  const countArrived = entries.filter(
    (e) => e.status === 'ARRIVED_VERIFIED' || e.status === 'IN_SESSION',
  ).length;
  const countOtw = entries.filter((e) => e.status === 'PRE_QUEUE').length;
  const countAnomaly = entries.filter((e) => e.gps_anomaly_flag).length;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      <div className="flex min-h-[78vh] flex-col overflow-hidden rounded-[4px] border border-[#dce3df] bg-white lg:flex-row">
        <aside className="no-print flex w-full shrink-0 flex-col justify-between border-b border-[#e5eae7] bg-[#f8faf9] p-4 lg:w-60 lg:border-r lg:border-b-0">
          <div>
            <div className="mb-4 border-b border-[#e5eae7] pb-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#676b69]">
                PA Sanggau
              </p>
              <h1 className="font-brand mt-0.5 text-base font-semibold tracking-tight text-[#0e1a15]">
                Kendali Sidang
              </h1>
              <p className="mt-0.5 text-[11px] text-[#676b69]">
                QR Ruangan · <span className="font-mono text-[#0b4f35]">45 dtk</span>
              </p>
            </div>

            <nav
              role="tablist"
              aria-label="Menu panel petugas"
              className="flex flex-row gap-1 overflow-x-auto lg:flex-col"
            >
              {[
                { id: 'queue' as const, label: 'Antrean Live', icon: ListOrdered },
                { id: 'map' as const, label: 'Peta OTW', icon: MapIcon },
                { id: 'zi' as const, label: 'Eviden ZI', icon: Award },
                {
                  id: 'settings' as const,
                  label: user.role === 'admin' ? 'Pengaturan & GitHub' : 'Pengaturan & Audit',
                  icon: Settings,
                },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-[3px] px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#0b4f35]/10 font-semibold text-[#0b4f35]'
                        : 'font-medium text-[#454a48] hover:bg-[#eef2f0] hover:text-[#0e1a15]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-4 hidden border-t border-[#e5eae7] pt-3 lg:block">
            <p className="truncate text-xs font-medium text-[#0e1a15]">{user.full_name}</p>
            <p className="text-[11px] uppercase tracking-wider text-[#676b69]">{user.role}</p>
            <div className="mt-3 flex flex-col gap-1">
              <a
                href="/display"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-xs font-medium text-[#454a48] hover:bg-[#eef2f0] hover:text-[#0e1a15]"
              >
                <Monitor className="h-3.5 w-3.5" />
                Buka Layar QR
              </a>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-left text-xs font-medium text-[#676b69] hover:bg-[#fef3f2] hover:text-[#b42318]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 bg-white p-5 sm:p-6">
          <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#e5eae7] pb-4">
            <h2 className="font-brand text-lg font-semibold tracking-tight text-[#0e1a15]">
              {tab === 'queue'
                ? 'Antrean Sidang Hari Ini'
                : tab === 'map'
                  ? 'Peta Pergerakan Pihak (OTW)'
                  : tab === 'zi'
                    ? 'Eviden Zona Integritas'
                    : 'Pengaturan & Audit Sistem'}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadBoard()}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#dce3df] bg-white px-3 py-1.5 text-xs font-medium text-[#2c3531] transition-colors hover:bg-[#f8faf9]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Segarkan
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#dce3df] bg-white px-3 py-1.5 text-xs font-medium text-[#676b69] transition-colors hover:text-[#b42318] lg:hidden"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            </div>
          </div>

      {errorMsg !== null && (
        <div
          role="alert"
          className="no-print mb-4 border-l-2 border-[#b42318] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]"
        >
          {errorMsg}
        </div>
      )}

      {tab === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#dce3df] pb-3 text-xs text-[#454a48]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <span>
                <strong className="font-brand tabular-nums text-base font-semibold text-[#0e1a15]">
                  {entries.length}
                </strong>{' '}
                terdaftar
              </span>
              <span>
                <strong className="font-brand tabular-nums text-base font-semibold text-[#0b4f35]">
                  {countArrived}
                </strong>{' '}
                sah tiba
              </span>
              <span>
                <strong className="font-brand tabular-nums text-base font-semibold text-[#0e1a15]">
                  {countOtw}
                </strong>{' '}
                dalam perjalanan
              </span>
              {countAnomaly > 0 && (
                <span className="text-[#b42318]">
                  <strong className="font-brand tabular-nums text-base font-semibold">
                    {countAnomaly}
                  </strong>{' '}
                  anomali GPS
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-medium text-[#9aa39e]">Filter Ruang:</span>
            <button
              type="button"
              onClick={() => setRoomFilter('ALL')}
              className={`rounded-[2px] border px-2.5 py-1 transition-colors ${
                roomFilter === 'ALL'
                  ? 'border-[#c9a252] bg-[#faf9f6] font-semibold text-[#0e1a15]'
                  : 'border-white/15 bg-white/5 text-[#d6dbd8] hover:bg-white/10'
              }`}
            >
              Semua ({entries.length})
            </button>
            {roomNames.map((rn) => (
              <button
                key={rn}
                type="button"
                onClick={() => setRoomFilter(rn)}
                className={`rounded-[2px] border px-2.5 py-1 transition-colors ${
                  roomFilter === rn
                    ? 'border-[#c9a252] bg-[#faf9f6] font-semibold text-[#0e1a15]'
                    : 'border-white/15 bg-white/5 text-[#d6dbd8] hover:bg-white/10'
                }`}
              >
                {rn}
              </button>
            ))}
          </div>

          {filteredEntries.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-brand text-sm font-medium text-[#0e1a15]">
                Antrean Sidang Kosong
              </p>
              <p className="mt-1 text-xs text-[#676b69]">
                Belum ada pihak yang terdaftar antrean online hari ini.
              </p>
            </div>
          ) : (
            <div className="pa-card overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--pa-border)] bg-[var(--pa-highlight)] text-[var(--pa-emerald-deep)]">
                    <th className="px-3 py-2.5">Urutan</th>
                    <th className="px-3 py-2.5">Perkara &amp; Ruang</th>
                    <th className="px-3 py-2.5">Pihak &amp; Cocok SIPP</th>
                    <th className="px-3 py-2.5">Status &amp; Jarak GPS</th>
                    <th className="px-3 py-2.5">Aksi Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pa-border)]">
                  {filteredEntries.map((item: StaffEntry) => {
                    const busy = actionBusyId === item.id;
                    return (
                      <tr key={item.id} className="align-top">
                        <td className="tabular-nums px-3 py-3 text-base font-extrabold text-[var(--pa-emerald-deep)]">
                          {item.queue_number !== null ? `#${item.queue_number}` : '—'}
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-bold text-[var(--pa-ink)]">{item.nomor_perkara}</p>
                          <p className="text-[11px] text-[var(--pa-ink-muted)]">
                            {item.ruangan_nama} • {item.jenis_perkara}
                          </p>
                          <p className="text-[11px] text-[var(--pa-ink-muted)]">{item.agenda}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[var(--pa-ink)]">
                            {item.pihak_nama_label}
                          </p>
                          <p className="text-[11px] text-[var(--pa-ink-muted)]">
                            {item.pihak_role === 'pihak1' ? 'Penggugat/Pemohon' : 'Tergugat/Termohon'}{' '}
                            • {item.nik_masked} • Skor {(item.match_score * 100).toFixed(0)}%
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded-[2px] px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                              item.status === 'IN_SESSION'
                                ? 'bg-[#0e1a15] text-[#faf9f6]'
                                : item.status === 'ARRIVED_VERIFIED'
                                  ? 'border border-[#166534]/30 bg-[#edf7f0] text-[#166534]'
                                  : item.status === 'PRE_QUEUE'
                                    ? 'border border-[#c9a252]/60 bg-[#faf7ef] text-[#866224]'
                                    : 'border border-[#d8ddd9] bg-[#f1f3f2] text-[#676b69]'
                            }`}
                          >
                            {STATUS_LABELS[item.status] ?? item.status}
                          </span>
                          <p className="mt-1 tabular-nums text-[11px] text-[var(--pa-ink-muted)]">
                            Jarak: <strong>{formatDistanceId(item.last_distance_m)}</strong>
                            {item.verification_method
                              ? ` • ${METHOD_LABELS[item.verification_method] ?? item.verification_method}`
                              : ''}
                          </p>
                          {item.status === 'PRE_QUEUE' && item.manual_acc_requested_at !== null && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-[2px] border border-[#c9a252]/70 bg-[#faf7ef] px-2 py-0.5 text-[11px] font-semibold text-[#866224]">
                              <UserCheck className="h-3 w-3" />
                              Pihak Minta ACC Hadir ({item.manual_acc_requested_at.slice(11, 16)} WIB)
                            </p>
                          )}
                          {item.gps_anomaly_flag && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--pa-danger)]">
                              <AlertTriangle className="h-3 w-3" />
                              {item.gps_anomaly_reason ?? 'Anomali GPS'}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {item.status === 'PRE_QUEUE' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(item.id, 'VERIFY_ARRIVAL')}
                                className="pa-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                              >
                                <UserCheck className="h-3 w-3" />
                                Konfirmasi Hadir
                              </button>
                            )}
                            {(item.status === 'ARRIVED_VERIFIED' || item.status === 'IN_SESSION') && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(item.id, 'SKIP')}
                                className="pa-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                              >
                                <SkipForward className="h-3 w-3" />
                                Geser / Tunda
                              </button>
                            )}
                            {item.status === 'SKIPPED' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(item.id, 'VERIFY_ARRIVAL')}
                                className="pa-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-[11px]"
                              >
                                <UserCheck className="h-3 w-3" />
                                Aktifkan Hadir
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'map' && board !== null && (
        <div className="pa-card p-5">
          <h2 className="mb-3 text-base font-bold text-[var(--pa-emerald-deep)]">
            Peta Sebaran Posisi Pihak Aktif Hari Ini
          </h2>
          <Suspense
            fallback={
              <div className="py-12 text-center text-xs text-[#676b69]">Memuat peta lokasi...</div>
            }
          >
            <OtwMap
              courtLat={board.settings.court_lat}
              courtLng={board.settings.court_lng}
              radiusMeters={board.settings.court_radius_meters}
              points={board.map_points}
            />
          </Suspense>
        </div>
      )}

      {tab === 'zi' && (
        <Suspense
          fallback={
            <div className="pa-card p-8 text-center text-xs text-[#676b69]">
              Memuat panel eviden Zona Integritas...
            </div>
          }
        >
          <ZiEvidencePanel />
        </Suspense>
      )}

      {tab === 'settings' && board !== null && (
        <Suspense
          fallback={
            <div className="pa-card p-8 text-center text-xs text-[#676b69]">
              Memuat pengaturan dan log audit...
            </div>
          }
        >
          <SettingsAndAuditPanel
            initialSettings={board.settings}
            isAdmin={user.role === 'admin'}
            csrfToken={csrfToken}
            onSettingsSaved={(updated) => setBoard({ ...board, settings: updated })}
          />
        </Suspense>
      )}
        </main>
      </div>
    </div>
  );
}
