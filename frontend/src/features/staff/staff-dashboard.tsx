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
    (e) => e.status === 'ARRIVED_VERIFIED' || e.status === 'IN_SESSION',
  ).length;
  const countOtw = entries.filter((e) => e.status === 'PRE_QUEUE').length;
  const countAnomaly = entries.filter((e) => e.gps_anomaly_flag).length;
  const topEntry = entries[0];
  const activeMapEntry =
    entries.find((e) => e.id === selectedMapEntryId) ?? topEntry;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
      <div className="min-h-[82vh]">
        <header className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-white/[0.08] bg-[#16161c] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <img
              src="/brand/adil-mark-banana.png"
              alt="ADIL"
              className="h-7 w-7 object-contain"
            />
            <div className="leading-tight">
              <span className="font-brand text-sm font-bold tracking-tight text-white">ADIL</span>
              <span className="ml-1.5 text-[11px] font-medium text-[#8f9b95]">PA Sanggau</span>
            </div>
          </div>

          <nav
            role="tablist"
            aria-label="Menu panel petugas"
            className="flex items-center gap-1.5"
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'text-[#8f9b95] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <a
              href="/display"
              target="_blank"
              rel="noopener noreferrer"
              title="Buka Layar QR"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0b0b0e] text-[#9aa6a0] transition-colors hover:border-white/60 hover:text-[#f59e0b]"
            >
              <Monitor className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => void loadBoard()}
              title="Segarkan Data"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#0b0b0e] text-[#9aa6a0] transition-colors hover:border-[#146c43] hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title={`Keluar (${user.full_name})`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-[#0b0b0e] px-3 text-xs font-medium text-[#9aa6a0] transition-colors hover:border-[#b42318]/60 hover:text-[#fca5a5]"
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
          className="no-print mb-4 border-l-2 border-[#b42318] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]"
        >
          {errorMsg}
        </div>
      )}

      {tab === 'queue' && (
        <div className="space-y-4">
          {board !== null && (
            <div className="h-[280px] overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#16161c]">
              <Suspense fallback={<div className="flex h-full items-center justify-center text-xs text-[#8f9b95]">Memuat peta...</div>}>
                <OtwMap heightClass="h-[280px]" courtLat={Number(board.settings.court_lat)} courtLng={Number(board.settings.court_lng)} radiusMeters={Number(board.settings.court_radius_meters)} points={board.map_points} />
              </Suspense>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-[16px] border border-white/[0.08] bg-[#16161c] p-5">
              <p className="text-xs font-medium text-[#8f9b95]">Volume Antrean Hari Ini</p>
              <div className="mt-3 flex items-baseline gap-6">
                <div>
                  <p className="font-brand tabular-nums text-3xl font-bold text-white">{entries.length}</p>
                  <p className="text-[11px] text-[#6d7a73]">Total Terdaftar</p>
                </div>
                <div>
                  <p className="font-brand tabular-nums text-3xl font-bold text-[#22c55e]">{entries.length > 0 ? Math.round((countArrived / entries.length) * 100) : 0}%</p>
                  <p className="text-[11px] text-[#6d7a73]">Tingkat Kehadiran</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3 text-xs">
                <div><span className="text-[#8f9b95]">Dalam Perjalanan</span><p className="font-brand tabular-nums text-base font-semibold text-white">{countOtw}</p></div>
                <div><span className="text-[#8f9b95]">Anomali GPS</span><p className={`font-brand tabular-nums text-base font-semibold ${countAnomaly > 0 ? 'text-[#f59e0b]' : 'text-white'}`}>{countAnomaly}</p></div>
              </div>
            </div>

            <div className="rounded-[16px] border border-white/[0.08] bg-[#16161c] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#8f9b95]">Ruang Sidang Aktif</p>
                <span className="text-[11px] text-[#6d7a73]">{roomNames.length} Ruang</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[12px] bg-white/[0.04] p-2.5"><p className="font-brand tabular-nums text-xl font-bold text-[#22c55e]">{countArrived}</p><p className="text-[10px] text-[#8f9b95]">Sah Tiba</p></div>
                <div className="rounded-[12px] bg-white/[0.04] p-2.5"><p className="font-brand tabular-nums text-xl font-bold text-white">{countOtw}</p><p className="text-[10px] text-[#8f9b95]">Menuju PA</p></div>
                <div className="rounded-[12px] bg-white/[0.04] p-2.5"><p className="font-brand tabular-nums text-xl font-bold text-[#f59e0b]">45s</p><p className="text-[10px] text-[#8f9b95]">Rotasi QR</p></div>
              </div>
              <p className="mt-3 text-[11px] text-[#8f9b95]">Petugas aktif: <strong className="text-white">{user.full_name}</strong></p>
            </div>

            <div className="rounded-[16px] border border-white/[0.08] bg-[#16161c] p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#8f9b95]">Antrean Teratas</p>
                <span className="text-[11px] text-[#f59e0b]">Terbaru</span>
              </div>
              {topEntry !== undefined ? (
                <div className="mt-3">
                  <p className="font-mono text-sm font-bold text-white">{topEntry.nomor_perkara}</p>
                  <p className="mt-0.5 text-xs text-[#9aa6a0]">{topEntry.pihak_nama_masked} &middot; {topEntry.ruangan_nama}</p>
                  <p className="mt-2 text-[11px] text-[#8f9b95]">Status: <strong className="text-[#22c55e]">{STATUS_LABELS[topEntry.status] ?? topEntry.status}</strong> &middot; Jarak {topEntry.last_distance_m ?? '-'} m</p>
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#6d7a73]">Belum ada pihak yang mendaftar hari ini.</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-b border-white/[0.08] pb-2 text-xs">
            <span className="font-medium text-[#8f9b95]">Filter Ruang:</span>
            <button
              type="button"
              onClick={() => setRoomFilter('ALL')}
              className={`pb-1 transition-colors ${
                roomFilter === 'ALL'
                  ? 'border-b-2 border-white font-semibold text-white'
                  : 'text-[#8f9b95] hover:text-white'
              }`}
            >
              Semua ({entries.length})
            </button>
            {roomNames.map((rn) => (
              <button
                key={rn}
                type="button"
                onClick={() => setRoomFilter(rn)}
                className={`pb-1 transition-colors ${
                  roomFilter === rn
                    ? 'border-b-2 border-white font-semibold text-white'
                    : 'text-[#8f9b95] hover:text-white'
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
            <div className="overflow-x-auto rounded-[16px] border border-white/[0.08] bg-[#16161c]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#6d7a73]">
                    <th className="px-4 py-3 font-medium">Urutan</th>
                    <th className="px-4 py-3 font-medium">Perkara &amp; Ruang</th>
                    <th className="px-4 py-3 font-medium">Pihak &amp; Cocok SIPP</th>
                    <th className="px-4 py-3 font-medium">Status &amp; Jarak GPS</th>
                    <th className="px-4 py-3 font-medium">Aksi Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-[#f4f6f5]">
                  {filteredEntries.map((item: StaffEntry) => {
                    const busy = actionBusyId === item.id;
                    return (
                      <tr key={item.id} className="align-top hover:bg-white/[0.02]">
                        <td className="tabular-nums px-4 py-3.5 text-base font-bold text-[#22c55e]">
                          {item.queue_number !== null ? `#${item.queue_number}` : '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-white">{item.nomor_perkara}</p>
                          <p className="text-[11px] text-[#8f9b95]">
                            {item.ruangan_nama} &middot; {item.jenis_perkara}
                          </p>
                          <p className="text-[11px] text-[#6d7a73]">{item.agenda}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-white">{item.pihak_nama_label}</p>
                          <p className="text-[11px] text-[#8f9b95]">
                            {item.pihak_role === 'pihak1' ? 'Penggugat/Pemohon' : 'Tergugat/Termohon'}{' '}
                            &middot; {item.nik_masked} &middot; Skor{' '}
                            {(item.match_score <= 1
                              ? item.match_score * 100
                              : item.match_score
                            ).toFixed(0)}
                            %
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`text-xs ${
                              item.status === 'IN_SESSION' || item.status === 'ARRIVED_VERIFIED'
                                ? 'font-semibold text-[#22c55e]'
                                : 'font-medium text-[#9aa6a0]'
                            }`}
                          >
                            {STATUS_LABELS[item.status] ?? item.status}
                          </span>
                          <p className="mt-1 tabular-nums text-[11px] text-[#8f9b95]">
                            Jarak: <strong className="text-white">{formatDistanceId(item.last_distance_m)}</strong>
                            {item.verification_method
                              ? ` • ${METHOD_LABELS[item.verification_method] ?? item.verification_method}`
                              : ''}
                          </p>
                          {item.status === 'PRE_QUEUE' && item.manual_acc_requested_at !== null && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-[2px] border border-white/70 bg-[#faf7ef] px-2 py-0.5 text-[11px] font-semibold text-[#866224]">
                              <UserCheck className="h-3 w-3" />
                              Pihak Minta ACC Hadir ({item.manual_acc_requested_at.slice(11, 16)} WIB)
                            </p>
                          )}
                          {item.gps_anomaly_flag && (
                            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#fca5a5]">
                              <AlertTriangle className="h-3 w-3" />
                              {item.gps_anomaly_reason ?? 'Anomali GPS'}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {item.status === 'PRE_QUEUE' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTransition(item.id, 'VERIFY_ARRIVAL')}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#0b4f35] px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50"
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
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-medium text-[#f4f6f5] transition-colors hover:bg-white/10 disabled:opacity-50"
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
                                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-white/25"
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
        <div className="relative overflow-hidden rounded-[18px] border border-white/[0.08] bg-[#0b0b0e]">
          <div className="h-[560px] w-full">
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-xs text-[#8f9b95]">
                  Memuat peta lokasi...
                </div>
              }
            >
              <OtwMap
                heightClass="h-[560px]"
                selectedEntryId={selectedMapEntryId}
                courtLat={board.settings.court_lat}
                courtLng={board.settings.court_lng}
                radiusMeters={board.settings.court_radius_meters}
                points={board.map_points}
              />
            </Suspense>
          </div>

          {/* Overlay Kiri & Kanan (Template 1 — Translucent & Clickable) */}
          <div className="pointer-events-auto absolute top-4 left-4 z-[400] hidden w-64 space-y-2.5 lg:block">
            <div className="rounded-[14px] border border-white/15 bg-[#141619]/60 p-3.5 backdrop-blur-md">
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
                  className={`block w-full rounded-[14px] border p-3.5 text-left backdrop-blur-md transition-colors ${
                    isSelected
                      ? 'border-[#f59e0b]/70 bg-[#141619]/75'
                      : 'border-white/15 bg-[#141619]/60 hover:border-white/30 hover:bg-[#141619]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-white">{e.nomor_perkara}</span>
                    <span className="text-[10px] font-medium text-[#22c55e]">{e.status === 'ARRIVED_VERIFIED' ? 'Tiba' : etaMin !== null ? `~${etaMin} mnt` : 'OTW'}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#d4d4d8]">{e.pihak_nama_masked} &middot; {e.ruangan_nama}</p>
                  <p className="mt-1 font-mono text-[10.5px] text-[#a1a1aa]">Jarak: {formatDistanceId(e.last_distance_m)}</p>
                </button>
              );
            })}
          </div>

          {activeMapEntry !== undefined && (
            <div className="pointer-events-auto absolute top-4 right-4 z-[400] hidden w-64 rounded-[14px] border border-white/15 bg-[#141619]/60 p-4 backdrop-blur-md lg:block">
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

          {/* Overlay Bawah — Timeline Kedatangan (Template 1) */}
          <div className="border-t border-white/[0.08] bg-[#16161c] px-5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-medium text-white">Ringkasan Kedatangan Hari Ini</span>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#8f9b95]">
                <span>Sah Tiba: <strong className="text-[#22c55e]">{countArrived}</strong></span>
                <span>Dalam Perjalanan: <strong className="text-white">{countOtw}</strong></span>
                <span>Anomali GPS: <strong className="text-[#f59e0b]">{countAnomaly}</strong></span>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'zi' && (
        <Suspense
          fallback={
            <div className="rounded-[14px] bg-white p-8 text-center text-xs text-[#676b69] shadow-[0_1px_2px_rgba(14,26,21,0.04)]">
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
            <div className="rounded-[14px] bg-white p-8 text-center text-xs text-[#676b69] shadow-[0_1px_2px_rgba(14,26,21,0.04)]">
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
