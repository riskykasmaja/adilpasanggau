import { Save } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { staffApi } from '../../lib/api';
import type { AuditLogRow, StaffSettings } from '../../types/queue';
import { ConnectionHealthCard } from './connection-health-card';
import { GithubUpdaterCard } from './github-updater-card';

interface SettingsAndAuditPanelProps {
  initialSettings: StaffSettings;
  isAdmin: boolean;
  csrfToken: string;
  onSettingsSaved: (updated: StaffSettings) => void;
}

type SettingsSection = 'health' | 'updater' | 'geofence' | 'audit';

export function SettingsAndAuditPanel({
  initialSettings,
  isAdmin,
  csrfToken,
  onSettingsSaved,
}: SettingsAndAuditPanelProps) {
  const [section, setSection] = useState<SettingsSection>(isAdmin ? 'health' : 'geofence');
  const [form, setForm] = useState<StaffSettings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(isAdmin);

  const loadLogs = useCallback(async () => {
    try {
      const res = await staffApi.getAuditLogs();
      setLogs(res.logs);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }
    let alive = true;
    void staffApi
      .getAuditLogs()
      .then((res) => {
        if (alive) {
          setLogs(res.logs);
        }
      })
      .catch((err) => {
        if (alive && err instanceof Error) {
          setErrorMsg(err.message);
        }
      })
      .finally(() => {
        if (alive) {
          setLoadingLogs(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [isAdmin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await staffApi.updateSettings(form, csrfToken);
      onSettingsSaved(res.settings);
      setMessage('Pengaturan geofence dan jam layanan berhasil disimpan.');
      const freshLogs = await staffApi.getAuditLogs();
      setLogs(freshLogs.logs);
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const navBtn = (id: SettingsSection, label: string) => (
    <button
      key={id}
      type="button"
      onClick={() => setSection(id)}
      className={`block w-full rounded-none border-l-2 px-4 py-2.5 text-left text-xs transition-colors ${
        section === id
          ? 'border-l-[#f59e0b] bg-[#18181b]/80 font-semibold text-[#f4f4f5]'
          : 'border-l-transparent text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f4f4f5]'
      }`}
    >
      {label}
    </button>
  );

  const inputCls =
    'w-full max-w-[200px] rounded-[4px] border border-white/[0.12] bg-[#0b0b0e] px-3 py-1.5 text-right font-mono text-xs text-[#f4f4f5] focus:border-[#f59e0b] focus:outline-none';

  return (
    <div className="flex min-h-[calc(100vh-48px)] w-full flex-col bg-[#09090b]">
      {/* Flush Sub-Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] bg-[#0b0b0e] px-5 py-3">
        <div className="min-w-0">
          <h2 className="font-brand text-base font-semibold tracking-tight text-white">
            Pengaturan &amp; Infrastruktur
          </h2>
          <p className="mt-0.5 text-xs text-[#a1a1aa]">
            Konfigurasi infrastruktur, geofence gedung, pembaruan GitHub, dan jejak audit sistem.
          </p>
        </div>
        {section === 'geofence' && isAdmin && (
          <button
            type="submit"
            form="geofence-settings-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#f59e0b] px-4 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#fbbf24] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5 text-[#09090b]" />
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
        )}
      </div>

      {/* Full-Height Split Layout */}
      <div className="grid flex-1 grid-cols-1 divide-y divide-white/[0.08] lg:grid-cols-[260px_1fr] lg:divide-x lg:divide-y-0">
        <aside className="min-w-0 space-y-5 bg-[#0d0d10] py-4">
          {isAdmin && (
            <div>
              <p className="mb-1.5 px-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717a]">
                Infrastruktur
              </p>
              {navBtn('health', 'Koneksi & Kesehatan')}
              {navBtn('updater', 'Pembaruan GitHub')}
            </div>
          )}

          <div>
            <p className="mb-1.5 px-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717a]">
              Operasional
            </p>
            {navBtn('geofence', 'Geofence & Jam Sidang')}
          </div>

          {isAdmin && (
            <div>
              <p className="mb-1.5 px-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#71717a]">
                Keamanan
              </p>
              {navBtn('audit', 'Log Audit Aktivitas')}
            </div>
          )}
        </aside>

        {/* Panel Konten Kanan — Full-Bleed tanpa kartu luar */}
        <div className="min-w-0 flex-1 bg-[#09090b]">
          {section === 'health' && isAdmin && <ConnectionHealthCard />}

          {section === 'updater' && isAdmin && (
            <GithubUpdaterCard
              csrfToken={csrfToken}
              onUpdated={() => {
                void loadLogs();
              }}
            />
          )}

          {section === 'geofence' && (
            <form
              id="geofence-settings-form"
              onSubmit={(e) => void handleSubmit(e)}
              className="divide-y divide-white/[0.08]"
            >
              <div className="px-6 py-4">
                <p className="text-sm font-semibold text-[#f4f4f5]">Geofence &amp; Jam Operasional</p>
                <p className="mt-0.5 text-xs text-[#a1a1aa]">
                  Koordinat gedung PA Sanggau dan batas validasi kehadiran antrean mandiri.
                </p>
              </div>

              {message !== null && (
                <div className="border-l-2 border-[#22c55e] bg-[#22c55e]/10 px-6 py-3 text-xs text-[#4ade80]">
                  {message}
                </div>
              )}
              {errorMsg !== null && (
                <div className="border-l-2 border-[#ef4444] bg-[#ef4444]/10 px-6 py-3 text-xs text-[#f87171]">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f5]">Latitude Gedung</p>
                  <p className="text-[11px] text-[#a1a1aa]">Titik lintang pusat PA Sanggau</p>
                </div>
                <input
                  type="number"
                  step="0.000001"
                  disabled={!isAdmin}
                  value={form.court_lat}
                  onChange={(e) => setForm({ ...form, court_lat: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f5]">Longitude Gedung</p>
                  <p className="text-[11px] text-[#a1a1aa]">Titik bujur pusat PA Sanggau</p>
                </div>
                <input
                  type="number"
                  step="0.000001"
                  disabled={!isAdmin}
                  value={form.court_lng}
                  onChange={(e) => setForm({ ...form, court_lng: Number(e.target.value) })}
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f5]">Radius Geofence (meter)</p>
                  <p className="text-[11px] text-[#a1a1aa]">Batas jarak sah check-in di pengadilan</p>
                </div>
                <input
                  type="number"
                  min={25}
                  max={2000}
                  disabled={!isAdmin}
                  value={form.court_radius_meters}
                  onChange={(e) =>
                    setForm({ ...form, court_radius_meters: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f5]">Maksimum Akurasi GPS (meter)</p>
                  <p className="text-[11px] text-[#a1a1aa]">Tolak ping GPS jika akurasi terlalu buruk</p>
                </div>
                <input
                  type="number"
                  min={20}
                  max={500}
                  disabled={!isAdmin}
                  value={form.gps_max_accuracy_meters}
                  onChange={(e) =>
                    setForm({ ...form, gps_max_accuracy_meters: Number(e.target.value) })
                  }
                  className={inputCls}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f5]">Jam Layanan Online</p>
                  <p className="text-[11px] text-[#a1a1aa]">Rentang waktu pendaftaran mandiri (24 jam WIB)</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="^([01][0-9]|2[0-3]):[0-5][0-9]$"
                    maxLength={5}
                    placeholder="07:30"
                    aria-label="Jam buka layanan (HH:mm WIB)"
                    disabled={!isAdmin}
                    value={form.queue_open_time}
                    onChange={(e) => setForm({ ...form, queue_open_time: e.target.value })}
                    className="w-20 rounded-[4px] border border-white/[0.12] bg-[#0b0b0e] px-2.5 py-1.5 text-center font-mono text-xs text-[#f4f4f5] focus:border-[#f59e0b] focus:outline-none"
                  />
                  <span className="text-xs text-[#71717a]">&ndash;</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="^([01][0-9]|2[0-3]):[0-5][0-9]$"
                    maxLength={5}
                    placeholder="16:00"
                    aria-label="Jam tutup layanan (HH:mm WIB)"
                    disabled={!isAdmin}
                    value={form.queue_close_time}
                    onChange={(e) => setForm({ ...form, queue_close_time: e.target.value })}
                    className="w-20 rounded-[4px] border border-white/[0.12] bg-[#0b0b0e] px-2.5 py-1.5 text-center font-mono text-xs text-[#f4f4f5] focus:border-[#f59e0b] focus:outline-none"
                  />
                  <span className="font-mono text-[11px] text-[#a1a1aa]">WIB</span>
                </div>
              </div>
            </form>
          )}

          {section === 'audit' && (
            <div className="min-w-0">
              <div className="border-b border-white/[0.08] px-6 py-4">
                <p className="text-sm font-semibold text-[#f4f4f5]">Log Audit Aktivitas (50 Terbaru)</p>
                <p className="mt-0.5 text-xs text-[#a1a1aa]">Rekam jejak seluruh aksi petugas dan sistem.</p>
              </div>
              {loadingLogs ? (
                <p className="p-6 text-center text-xs text-[#a1a1aa]">Memuat log audit...</p>
              ) : logs.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#a1a1aa]">Belum ada catatan audit.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] bg-[#111113] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#a1a1aa]">
                        <th className="px-6 py-3">Waktu</th>
                        <th className="px-6 py-3">Aktor</th>
                        <th className="px-6 py-3">Aksi</th>
                        <th className="px-6 py-3">Target</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {logs.map((row) => (
                        <tr key={row.id} className="hover:bg-white/[0.025]">
                          <td className="whitespace-nowrap px-6 py-3 font-mono text-[11px] text-[#a1a1aa]">
                            {row.created_at}
                          </td>
                          <td className="px-6 py-3 text-[#f4f4f5]">
                            {row.actor_type}:{row.actor_id}
                          </td>
                          <td className="break-all px-6 py-3 font-mono text-[11px] text-[#fbbf24]">
                            {row.action}
                          </td>
                          <td className="break-all px-6 py-3 font-mono text-[11px] text-[#a1a1aa]">
                            {row.target_type}#{row.target_id}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
