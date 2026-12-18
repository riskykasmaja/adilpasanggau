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
import { ensureMonoFont } from '../../lib/load-fonts';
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
  QR_DYNAMIC: 'QR Dinamis',
  manual_staff: 'ACC Petugas',
  NONE: 'Menunggu',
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
  const [selectedMapEntryId, setSelectedMapEntryId] = useState<number | null>(null);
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
    ensureMonoFont();
    const id = 'adil-staff-inter-font';
    if (document.getElementById(id) !== null) {
      return;
    }
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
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
          <div className="flex flex-col justify-between bg-[#0b0b0e] p-8 text-[#f4f6f5] md:col-span-5">
            <div>
              <div className="flex items-center gap-2.5">
                <img
                  src="/brand/adil-mark-icon.png"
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
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-[2px] p-1.5 text-[#8f9b95] hover:bg-[var(--pa-highlight)]"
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
    (e) => (e.status === 'ARRIVED_VERIFIED' || e.status === 'IN_SESSION') && !e.gps_anomaly_flag,
  ).length;
  const countOtw = entries.filter((e) => e.status === 'PRE_QUEUE').length;
  const countAnomaly = entries.filter((e) => e.gps_anomaly_flag).length;
  const topEntry = entries[0];
  const activeMapEntry =
    entries.find((e) => e.id === selectedMapEntryId) ?? topEntry;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#09090b] text-[#f4f6f5]">
      <header className="no-print sticky top-0 z-30 flex h-12 w-full items-center justify-between border-b border-white/[0.1] bg-[#0b0b0e] px-4">
        <div className="no-scrollbar flex h-full min-w-0 items-center gap-6 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-2">
            <img
              src="/brand/adil-mark-icon.png"
              alt="ADIL"
              className="h-6 w-6 object-contain"
            />
            <div className="leading-none">
              <span className="font-brand text-sm font-bold tracking-tight text-white">ADIL</span>
              <span className="ml-1.5 text-[11px] font-medium text-[#8f9b95]">PA Sanggau</span>
            </div>
          </div>

          <nav
            role="tablist"
            aria-label="Menu panel petugas"
            className="flex h-full items-center gap-1"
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
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => setTab(item.id)}
                  className={`inline-flex h-full shrink-0 items-center gap-1.5 border-b-2 px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#f59e0b] text-white'
                      : 'border-transparent text-[#8f9b95] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <a
            href="/display"
            target="_blank"
            rel="noopener noreferrer"
            title="Buka Display TV"
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#111113] px-2.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:border-[#f59e0b]/60 hover:text-[#f59e0b]"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Display TV</span>
          </a>
          <button
            type="button"
            onClick={() => void loadBoard()}
            title="Segarkan Data"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/[0.12] bg-[#111113] text-[#d4d4d8] transition-colors hover:border-white/30 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title={`Keluar (${user.full_name})`}
            className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#111113] px-2.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:border-[#b42318]/70 hover:text-[#fca5a5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Keluar</span>
          </button>
        </div>
      </header>

      <main className="min-w-0">
        {errorMsg !== null && (
          <div
            role="alert"
            className="no-print border-b border-[#b42318]/40 bg-[#2a1215] px-4 py-2 text-xs text-[#fca5a5]"
          >
            {errorMsg}
          </div>
        )}

        {tab === 'queue' && (
          <div>
            <section
              aria-label="Ringkasan telemetri antrean"
              className="grid min-h-[46px] grid-cols-2 divide-x divide-y divide-white/[0.08] border-b border-white/[0.1] bg-[#111113] sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0"
            >
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">Terdaftar</span>
                <span className="tabular-nums text-sm font-semibold text-white">{entries.length}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">Sah Tiba</span>
                <span className="tabular-nums text-sm font-semibold text-[#22c55e]">{countArrived}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">OTW</span>
                <span className="tabular-nums text-sm font-semibold text-[#f59e0b]">{countOtw}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">Anomali GPS</span>
                <span className={`tabular-nums text-sm font-semibold ${countAnomaly > 0 ? 'text-[#f87171]' : 'text-white'}`}>
                  {countAnomaly}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">Rotasi QR</span>
                <span className="tabular-nums text-sm font-semibold text-[#f59e0b]">45s</span>
              </div>
              <div className="flex items-center justify-between gap-2 px-4 py-2">
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">Petugas</span>
                <span className="truncate text-xs font-semibold text-white" title={user.full_name}>
                  {user.full_name}
                </span>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:min-h-[calc(100vh-94px)] lg:grid-cols-12">
              <section className="min-w-0 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.1] bg-[#0d0d10] px-4 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#8f9b95]">
                      Ruang:
                    </span>
                    <button
                      type="button"
                      onClick={() => setRoomFilter('ALL')}
                      className={`rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                        roomFilter === 'ALL'
                          ? 'border-[#f59e0b] bg-[#f59e0b] font-semibold text-[#09090b]'
                          : 'border-white/[0.1] bg-[#111113] text-[#9aa6a0] hover:text-white'
                      }`}
                    >
                      Semua ({entries.length})
                    </button>
                    {roomNames.map((rn) => (
                      <button
                        key={rn}
                        type="button"
                        onClick={() => setRoomFilter(rn)}
                        className={`rounded-[4px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                          roomFilter === rn
                            ? 'border-[#f59e0b] bg-[#f59e0b] font-semibold text-[#09090b]'
                            : 'border-white/[0.1] bg-[#111113] text-[#9aa6a0] hover:text-white'
                        }`}
                      >
                        {rn}
                      </button>
                    ))}
                  </div>
                  <span className="tabular-nums text-[11px] text-[#8f9b95]">
                    Menampilkan {filteredEntries.length} perkara
                  </span>
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="py-16 text-center">
                    <p className="font-brand text-sm font-medium text-white">Antrean Sidang Kosong</p>
                    <p className="mt-1 text-xs text-[#8f9b95]">
                      Belum ada pihak yang terdaftar antrean online hari ini.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.1] bg-[#111113] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#8f9b95]">
                          <th className="px-4 py-2.5">Urutan</th>
                          <th className="px-4 py-2.5">Perkara &amp; Ruang</th>
                          <th className="px-4 py-2.5">Pihak &amp; Cocok SIPP</th>
                          <th className="px-4 py-2.5">Status &amp; Jarak GPS</th>
                          <th className="px-4 py-2.5">Aksi Petugas</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06] text-[#f4f6f5]">
                        {filteredEntries.map((item: StaffEntry) => {
                          const busy = actionBusyId === item.id;
                          const isSelected = activeMapEntry?.id === item.id;
                          const isRoom2 = item.ruangan_nama.includes('2');
                          const statusLabel = item.gps_anomaly_flag
                            ? 'Perlu Verifikasi'
                            : (STATUS_LABELS[item.status] ?? item.status);
                          return (
                            <tr
                              key={item.id}
                              onClick={() => setSelectedMapEntryId(item.id)}
                              className={`cursor-pointer border-l-2 align-top transition-colors ${
                                isSelected
                                  ? 'border-l-[#f59e0b] bg-[#18181b]/80'
                                  : 'border-l-transparent hover:bg-white/[0.025]'
                              }`}
                            >
                              <td className="tabular-nums px-4 py-3 text-sm font-semibold text-[#f59e0b]">
                                {item.queue_number !== null ? `#${item.queue_number}` : '—'}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono font-semibold text-white">
                                    {item.nomor_perkara}
                                  </span>
                                  <span
                                    className={`inline-flex rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                                      isRoom2
                                        ? 'border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#f59e0b]'
                                        : 'border-white/[0.15] bg-white/[0.06] text-[#d4d4d8]'
                                    }`}
                                  >
                                    {item.ruangan_nama}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] text-[#8f9b95]">
                                  {item.jenis_perkara} &middot; {item.agenda}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-white">{item.pihak_nama_label}</p>
                                <p className="mt-0.5 tabular-nums text-[11px] text-[#8f9b95]">
                                  {item.pihak_role === 'pihak1' ? 'Penggugat/Pemohon' : 'Tergugat/Termohon'}{' '}
                                  &middot; {item.nik_masked} &middot; Skor{' '}
                                  {(item.match_score <= 1 ? item.match_score * 100 : item.match_score).toFixed(0)}%
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                    item.gps_anomaly_flag
                                      ? 'text-[#f87171]'
                                      : item.status === 'IN_SESSION' || item.status === 'ARRIVED_VERIFIED'
                                        ? 'text-[#22c55e]'
                                        : 'text-[#f59e0b]'
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      item.gps_anomaly_flag
                                        ? 'bg-[#ef4444]'
                                        : item.status === 'IN_SESSION' || item.status === 'ARRIVED_VERIFIED'
                                          ? 'bg-[#22c55e]'
                                          : 'bg-[#f59e0b]'
                                    }`}
                                  />
                                  {statusLabel}
                                </span>
                                <p className="mt-1 tabular-nums text-[11px] text-[#8f9b95]">
                                  Jarak: <strong className="text-white">{formatDistanceId(item.last_distance_m)}</strong>
                                  {item.verification_method
                                    ? ` • ${METHOD_LABELS[item.verification_method] ?? item.verification_method}`
                                    : ''}
                                </p>
                                {item.status === 'PRE_QUEUE' && item.manual_acc_requested_at !== null && (
                                  <p className="mt-1 inline-flex items-center gap-1 rounded-[4px] border border-[#f59e0b]/40 bg-[#f59e0b]/10 px-2 py-0.5 text-[11px] font-semibold text-[#f59e0b]">
                                    <UserCheck className="h-3 w-3" />
                                    Minta ACC ({item.manual_acc_requested_at.slice(11, 16)} WIB)
                                  </p>
                                )}
                                {item.gps_anomaly_flag && (
                                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#fca5a5]">
                                    <AlertTriangle className="h-3 w-3 shrink-0" />
                                    {item.gps_anomaly_reason ?? 'Anomali GPS terdeteksi'}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                                <div className="flex flex-wrap gap-1.5">
                                  {item.status === 'PRE_QUEUE' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleTransition(item.id, 'VERIFY_ARRIVAL')}
                                      className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                                        item.gps_anomaly_flag
                                          ? 'border border-[#f59e0b]/50 bg-[#f59e0b]/10 text-[#fbbf24] hover:bg-[#f59e0b]/20'
                                          : 'bg-[#f59e0b] text-[#09090b] hover:bg-[#fbbf24]'
                                      }`}
                                    >
                                      <UserCheck className="h-3 w-3" />
                                      {item.gps_anomaly_flag ? 'Verifikasi Manual' : 'Konfirmasi Hadir'}
                                    </button>
                                  )}
                                  {(item.status === 'ARRIVED_VERIFIED' || item.status === 'IN_SESSION') && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleTransition(item.id, 'SKIP')}
                                      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                                        item.gps_anomaly_flag
                                          ? 'border-[#f59e0b]/50 bg-[#f59e0b]/10 text-[#fbbf24] hover:bg-[#f59e0b]/20'
                                          : 'border-white/[0.15] bg-[#16161c] text-[#f4f6f5] hover:bg-white/10'
                                      }`}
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
                                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.2] bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-white/20"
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
              </section>

              <aside className="border-t border-white/[0.1] bg-[#0e0e11] lg:col-span-4 lg:border-l lg:border-t-0">
                <div className="lg:sticky lg:top-12">
                  <div className="flex items-center justify-between border-b border-white/[0.1] bg-[#111113] px-4 py-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#d4d4d8]">
                      Peta Live Geofence
                    </span>
                    <span className="tabular-nums text-[11px] text-[#8f9b95]">
                      Radius {board?.settings.court_radius_meters ?? 150}m
                    </span>
                  </div>

                  {board !== null && (
                    <div className="h-[320px] w-full border-b border-white/[0.1] bg-[#0b0b0e]">
                      <Suspense
                        fallback={
                          <div className="flex h-full items-center justify-center text-xs text-[#8f9b95]">
                            Memuat peta...
                          </div>
                        }
                      >
                        <OtwMap
                          heightClass="h-[320px]"
                          selectedEntryId={selectedMapEntryId}
                          courtLat={Number(board.settings.court_lat)}
                          courtLng={Number(board.settings.court_lng)}
                          radiusMeters={Number(board.settings.court_radius_meters)}
                          points={board.map_points}
                        />
                      </Suspense>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.1] bg-[#111113] px-4 py-2 text-[11px] text-[#9aa6a0]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> OTW
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#22c55e]" /> Sah Tiba
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#ef4444]" /> Anomali GPS
                    </span>
                  </div>

                  <div className="p-4">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#8f9b95]">
                      Detail Perkara Terpilih
                    </p>
                    {activeMapEntry !== undefined ? (
                      <div className="mt-2.5 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-sm font-semibold text-white">
                              {activeMapEntry.nomor_perkara}
                            </p>
                            <p className="mt-0.5 text-[#9aa6a0]">
                              {activeMapEntry.pihak_nama_label} &middot; {activeMapEntry.ruangan_nama}
                            </p>
                          </div>
                          <span className="tabular-nums rounded-[4px] border border-white/[0.12] bg-[#16161c] px-2 py-0.5 font-mono text-xs font-semibold text-[#f59e0b]">
                            {activeMapEntry.queue_number !== null ? `#${activeMapEntry.queue_number}` : '—'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 divide-x divide-white/[0.08] rounded-[4px] border border-white/[0.1] bg-[#111113]">
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase tracking-[0.06em] text-[#8f9b95]">Status</p>
                            <p
                              className={`mt-0.5 font-semibold ${
                                activeMapEntry.gps_anomaly_flag
                                  ? 'text-[#f87171]'
                                  : activeMapEntry.status === 'ARRIVED_VERIFIED' ||
                                      activeMapEntry.status === 'IN_SESSION'
                                    ? 'text-[#22c55e]'
                                    : 'text-[#f59e0b]'
                              }`}
                            >
                              {activeMapEntry.gps_anomaly_flag
                                ? 'Perlu Verifikasi'
                                : (STATUS_LABELS[activeMapEntry.status] ?? activeMapEntry.status)}
                            </p>
                          </div>
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase tracking-[0.06em] text-[#8f9b95]">Jarak GPS</p>
                            <p className="mt-0.5 tabular-nums font-semibold text-white">
                              {formatDistanceId(activeMapEntry.last_distance_m)}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1 border-t border-white/[0.08] pt-2.5 text-[11px] text-[#9aa6a0]">
                          <p>
                            Perkara: <span className="text-white">{activeMapEntry.jenis_perkara}</span>
                          </p>
                          <p>
                            Agenda: <span className="text-white">{activeMapEntry.agenda}</span>
                          </p>
                          <p className="tabular-nums">
                            Cocok SIPP:{' '}
                            <span className="font-semibold text-white">
                              {(activeMapEntry.match_score <= 1
                                ? activeMapEntry.match_score * 100
                                : activeMapEntry.match_score
                              ).toFixed(0)}
                              %
                            </span>{' '}
                            &middot; NIK {activeMapEntry.nik_masked}
                          </p>
                        </div>

                        {activeMapEntry.gps_anomaly_flag && (
                          <div className="rounded-[4px] border border-[#ef4444]/40 bg-[#2a1215] px-2.5 py-2 text-[11px] text-[#fca5a5]">
                            <AlertTriangle className="mr-1 inline h-3 w-3" />
                            {activeMapEntry.gps_anomaly_reason ?? 'Anomali GPS terdeteksi — verifikasi manual.'}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#6d7a73]">
                        Klik baris perkara pada tabel untuk melihat detail dan fokus peta.
                      </p>
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}

      {tab === 'map' && board !== null && (
        <div className="flex h-[calc(100vh-48px)] flex-col overflow-hidden bg-[#0b0b0e]">
          <div className="relative min-h-0 flex-1 w-full">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-xs text-[#8f9b95]">
                  Memuat peta lokasi...
                </div>
              }
            >
              <OtwMap
                heightClass="h-full"
                selectedEntryId={selectedMapEntryId}
                courtLat={board.settings.court_lat}
                courtLng={board.settings.court_lng}
                radiusMeters={board.settings.court_radius_meters}
                points={board.map_points}
              />
            </Suspense>

          {/* Overlay Kiri & Kanan (Backdrop Pekat bg-zinc-950/85 & Sudut Tajam) */}
          <div className="pointer-events-auto absolute top-4 left-4 z-[400] hidden w-64 space-y-2 lg:block">
            <div className="rounded-[4px] border border-white/[0.15] bg-[#09090b]/85 p-3 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f59e0b]">Pantauan Lokasi (OTW)</p>
              <p className="font-brand mt-0.5 text-sm font-semibold text-white">{entries.length} Pihak Aktif</p>
            </div>
            {entries.slice(0, 4).map((e) => {
              const etaMin = e.last_distance_m !== null ? Math.max(1, Math.round(e.last_distance_m / 350)) : null;
              const isSelected = activeMapEntry?.id === e.id;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setSelectedMapEntryId(e.id)}
                  className={`block w-full rounded-[4px] border p-3 text-left backdrop-blur-sm transition-colors ${
                    isSelected
                      ? 'border-[#f59e0b]/80 bg-[#09090b]/90'
                      : 'border-white/[0.14] bg-[#09090b]/85 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-white">{e.nomor_perkara}</span>
                    <span className={`text-[10px] font-semibold ${e.gps_anomaly_flag ? 'text-[#f87171]' : e.status === 'ARRIVED_VERIFIED' ? 'text-[#22c55e]' : 'text-[#f59e0b]'}`}>
                      {e.gps_anomaly_flag ? 'Anomali' : e.status === 'ARRIVED_VERIFIED' ? 'Tiba' : etaMin !== null ? `~${etaMin} mnt` : 'OTW'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#d4d4d8]">{e.pihak_nama_masked} &middot; {e.ruangan_nama}</p>
                  <p className="mt-1 font-mono text-[10.5px] text-[#a1a1aa]">Jarak: {formatDistanceId(e.last_distance_m)}</p>
                </button>
              );
            })}
          </div>

          {activeMapEntry !== undefined && (
            <div className="pointer-events-auto absolute top-4 right-4 z-[400] hidden w-64 rounded-[4px] border border-white/[0.15] bg-[#09090b]/85 p-3.5 backdrop-blur-sm lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#a1a1aa]">Laporan Posisi Terpilih</p>
              <p className="font-mono mt-1 text-xs font-semibold text-white">{activeMapEntry.nomor_perkara}</p>
              <p className="mt-0.5 text-[11px] text-[#d4d4d8]">{activeMapEntry.pihak_nama_masked}</p>
              <div className="mt-3 border-t border-white/15 pt-3">
                <p className="text-[10px] uppercase tracking-wider text-[#a1a1aa]">Skor Cocok SIPP</p>
                <p className="font-brand tabular-nums mt-0.5 text-2xl font-bold text-[#f59e0b]">
                  {(activeMapEntry.match_score <= 1 ? activeMapEntry.match_score * 100 : activeMapEntry.match_score).toFixed(0)}%
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-[11px] text-[#d4d4d8]">
                <span>Jarak Terakhir</span>
                <strong className="font-mono text-white">{formatDistanceId(activeMapEntry.last_distance_m)}</strong>
              </div>
            </div>
          )}

          </div>

          {/* Overlay Bawah — Timeline Kedatangan menempel di tepi bawah */}
          <div className="shrink-0 border-t border-white/[0.1] bg-[#111113] px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium text-white">Ringkasan Kedatangan Hari Ini</span>
              <div className="flex flex-wrap items-center gap-4 tabular-nums text-[11px] text-[#8f9b95]">
                <span>Sah Tiba: <strong className="text-[#22c55e]">{countArrived}</strong></span>
                <span>Dalam Perjalanan: <strong className="text-white">{countOtw}</strong></span>
                <span>Anomali GPS: <strong className="text-[#f87171]">{countAnomaly}</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'zi' && (
        <div className="w-full min-w-0">
          <Suspense
            fallback={
              <div className="flex min-h-[calc(100vh-48px)] items-center justify-center bg-[#09090b] text-xs text-[#8f9b95]">
                Memuat panel eviden Zona Integritas...
              </div>
            }
          >
            <ZiEvidencePanel />
          </Suspense>
        </div>
      )}

      {tab === 'settings' && board !== null && (
        <div className="w-full min-w-0">
          <Suspense
            fallback={
              <div className="flex min-h-[calc(100vh-48px)] items-center justify-center bg-[#09090b] text-xs text-[#8f9b95]">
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
        </div>
      )}
      </main>
    </div>
  );
}
