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
  const [loadingLogs, setLoadingLogs] = useState(true);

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
  }, []);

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
      className={`block w-full rounded-[8px] px-3 py-2 text-left text-xs transition-colors ${
        section === id
          ? 'bg-white/[0.08] font-semibold text-white'
          : 'text-[#8f9b95] hover:bg-white/[0.04] hover:text-[#f4f6f5]'
      }`}
    >
      {label}
    </button>
  );

  const inputCls =
    'w-full max-w-[200px] rounded-[8px] border border-white/10 bg-[#0b0b0e] px-3 py-1.5 text-right font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-brand text-xl font-semibold tracking-tight text-white">Pengaturan</h2>
        <p className="mt-0.5 text-xs text-[#8f9b95]">
          Konfigurasi infrastruktur, geofence gedung, dan jejak audit sistem.
        </p>
      </div>

      <div className="flex flex-col gap-5 md:flex-row">
        {/* Sub-menu kiri ala Template 2 */}
        <aside className="w-full shrink-0 space-y-5 rounded-[14px] border border-white/[0.08] bg-[#141619] p-4 md:w-56">
          {isAdmin && (
            <div className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6d7a73]">
                Infrastruktur
              </p>
              {navBtn('health', 'Koneksi & Kesehatan')}
              {navBtn('updater', 'Pembaruan GitHub')}
            </div>
          )}

          <div className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6d7a73]">
              Operasional
            </p>
            {navBtn('geofence', 'Geofence & Jam Sidang')}
          </div>

          <div className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6d7a73]">
              Keamanan
            </p>
            {navBtn('audit', 'Log Audit Aktivitas')}
          </div>
        </aside>

        {/* Panel kanan datar berpemisah garis tipis */}
        <div className="min-w-0 flex-1">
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
              onSubmit={(e) => void handleSubmit(e)}
              className="rounded-[14px] border border-white/[0.08] bg-[#141619] divide-y divide-white/[0.06]"
            >
              <div className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="text-sm font-semibold text-white">Geofence &amp; Jam Operasional</p>
                  <p className="text-xs text-[#8f9b95]">
                    Koordinat gedung PA Sanggau dan batas validasi kehadiran.
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#f59e0b] px-4 py-2 text-xs font-semibold text-[#09090b] hover:bg-[#fbbf24] disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                )}
              </div>

              {message !== null && (
                <div className="px-5 py-3 text-xs text-[#34d399]">{message}</div>
              )}
              {errorMsg !== null && (
                <div className="px-5 py-3 text-xs text-[#fca5a5]">{errorMsg}</div>
              )}

              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-xs font-medium text-white">Latitude Gedung</p>
                  <p className="text-[11px] text-[#6d7a73]">Titik lintang pusat PA Sanggau</p>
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

              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-xs font-medium text-white">Longitude Gedung</p>
                  <p className="text-[11px] text-[#6d7a73]">Titik bujur pusat PA Sanggau</p>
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

              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-xs font-medium text-white">Radius Geofence (meter)</p>
                  <p className="text-[11px] text-[#6d7a73]">Batas jarak sah check-in di pengadilan</p>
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

              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-xs font-medium text-white">Maksimum Akurasi GPS (meter)</p>
                  <p className="text-[11px] text-[#6d7a73]">Tolak ping GPS jika akurasi terlalu buruk</p>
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

              <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div>
                  <p className="text-xs font-medium text-white">Jam Layanan Online</p>
                  <p className="text-[11px] text-[#6d7a73]">Rentang waktu pendaftaran mandiri (WIB)</p>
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
                    className="w-20 rounded-[4px] border border-white/[0.12] bg-[#0b0b0e] px-2.5 py-1.5 text-center font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                  />
                  <span className="text-xs text-[#6d7a73]">&ndash;</span>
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
                    className="w-20 rounded-[4px] border border-white/[0.12] bg-[#0b0b0e] px-2.5 py-1.5 text-center font-mono text-xs text-white focus:border-[#f59e0b] focus:outline-none"
                  />
                  <span className="font-mono text-[11px] text-[#8f9b95]">WIB</span>
                </div>
              </div>
            </form>
          )}

          {section === 'audit' && (
            <div className="overflow-x-auto rounded-[14px] border border-white/[0.08] bg-[#141619]">
              <div className="border-b border-white/[0.06] px-5 py-4">
                <p className="text-sm font-semibold text-white">Log Audit Aktivitas (50 Terbaru)</p>
                <p className="text-xs text-[#8f9b95]">Rekam jejak seluruh aksi petugas dan sistem.</p>
              </div>
              {loadingLogs ? (
                <p className="p-6 text-center text-xs text-[#8f9b95]">Memuat log audit...</p>
              ) : logs.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#8f9b95]">Belum ada catatan audit.</p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-[10.5px] uppercase tracking-[0.06em] text-[#6d7a73]">
                      <th className="px-5 py-3 font-medium">Waktu</th>
                      <th className="px-5 py-3 font-medium">Aktor</th>
                      <th className="px-5 py-3 font-medium">Aksi</th>
                      <th className="px-5 py-3 font-medium">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {logs.map((row) => (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-[11px] text-[#8f9b95]">
                          {row.created_at}
                        </td>
                        <td className="px-5 py-3 text-[#f4f6f5]">
                          {row.actor_type}:{row.actor_id}
                        </td>
                        <td className="px-5 py-3 font-mono text-[11px] text-[#f59e0b]">
                          {row.action}
                        </td>
                        <td className="px-5 py-3 font-mono text-[11px] text-[#8f9b95]">
                          {row.target_type}#{row.target_id}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
