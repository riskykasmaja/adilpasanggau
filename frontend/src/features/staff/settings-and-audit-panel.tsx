import { Save, ScrollText } from 'lucide-react';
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

export function SettingsAndAuditPanel({
  initialSettings,
  isAdmin,
  csrfToken,
  onSettingsSaved,
}: SettingsAndAuditPanelProps) {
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

  return (
    <div className="space-y-5">
      {isAdmin && (
        <>
          <ConnectionHealthCard />
          <GithubUpdaterCard
            csrfToken={csrfToken}
            onUpdated={() => {
              void loadLogs();
            }}
          />
        </>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <section className="min-w-0 rounded-[14px] bg-white p-5 shadow-[0_1px_2px_rgba(14,26,21,0.04)] lg:col-span-5">
        <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
          Pengaturan Geofence &amp; Operasional
        </h2>
        <p className="mt-1 text-xs text-[var(--pa-ink-muted)]">
          Titik koordinat PA Sanggau, radius check-in, dan jam buka antrean online.
        </p>

        {message !== null && (
          <div className="mt-3 border-l-2 border-[#166534] bg-[#edf7f0] px-3 py-2 text-xs text-[#166534]">
            {message}
          </div>
        )}
        {errorMsg !== null && (
          <div className="mt-3 border-l-2 border-[#b42318] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318]">
            {errorMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-lat" className="mb-1 block font-semibold">
                Latitude Pengadilan
              </label>
              <input
                id="set-lat"
                type="number"
                step="0.000001"
                value={form.court_lat}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, court_lat: Number(e.target.value) })}
                className="pa-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="set-lng" className="mb-1 block font-semibold">
                Longitude Pengadilan
              </label>
              <input
                id="set-lng"
                type="number"
                step="0.000001"
                value={form.court_lng}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, court_lng: Number(e.target.value) })}
                className="pa-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-radius" className="mb-1 block font-semibold">
                Radius Geofence (meter)
              </label>
              <input
                id="set-radius"
                type="number"
                min={30}
                max={1000}
                value={form.court_radius_meters}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, court_radius_meters: Number(e.target.value) })}
                className="pa-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="set-acc" className="mb-1 block font-semibold">
                Maks Akurasi GPS (meter)
              </label>
              <input
                id="set-acc"
                type="number"
                min={20}
                max={500}
                value={form.gps_max_accuracy_meters}
                disabled={!isAdmin}
                onChange={(e) =>
                  setForm({ ...form, gps_max_accuracy_meters: Number(e.target.value) })
                }
                className="pa-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-open" className="mb-1 block font-semibold">
                Jam Buka (WIB)
              </label>
              <input
                id="set-open"
                type="time"
                value={form.queue_open_time}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, queue_open_time: e.target.value })}
                className="pa-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="set-close" className="mb-1 block font-semibold">
                Jam Tutup (WIB)
              </label>
              <input
                id="set-close"
                type="time"
                value={form.queue_close_time}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, queue_close_time: e.target.value })}
                className="pa-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-qr" className="mb-1 block font-semibold">
                Rotasi QR (detik)
              </label>
              <input
                id="set-qr"
                type="number"
                min={15}
                max={180}
                value={form.qr_step_seconds}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, qr_step_seconds: Number(e.target.value) })}
                className="pa-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="set-score" className="mb-1 block font-semibold">
                Ambang Kecocokan (0.5–1.0)
              </label>
              <input
                id="set-score"
                type="number"
                step="0.05"
                min={0.5}
                max={1.0}
                value={form.identity_min_score}
                disabled={!isAdmin}
                onChange={(e) => setForm({ ...form, identity_min_score: Number(e.target.value) })}
                className="pa-input text-xs"
              />
            </div>
          </div>

          {isAdmin ? (
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#0b4f35] font-medium text-white transition-colors hover:bg-[#083b28] disabled:opacity-50 inline-flex w-full items-center justify-center gap-1.5 py-2.5 text-sm"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          ) : (
            <p className="text-xs text-[var(--pa-ink-muted)]">
              Hanya akun dengan peran Admin yang dapat mengubah konfigurasi ini.
            </p>
          )}
        </form>
      </section>

      <section className="min-w-0 overflow-x-auto rounded-[14px] bg-white p-5 shadow-[0_1px_2px_rgba(14,26,21,0.04)] lg:col-span-7">
        <div className="mb-3 flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-[var(--pa-emerald)]" />
          <h2 className="text-base font-bold text-[var(--pa-emerald-deep)]">
            Log Audit Aktivitas (50 Terbaru)
          </h2>
        </div>

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#eef2f0] bg-white text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#8a938f]">
              <th className="px-2.5 py-2">Waktu</th>
              <th className="px-2.5 py-2">Aktor</th>
              <th className="px-2.5 py-2">Aksi</th>
              <th className="px-2.5 py-2">Target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--pa-border)]">
            {loadingLogs ? (
              <tr>
                <td colSpan={4} className="px-2.5 py-6 text-center text-[var(--pa-ink-muted)]">
                  Memuat log audit aktivitas...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-2.5 py-6 text-center text-[var(--pa-ink-muted)]">
                  Belum ada catatan aktivitas audit hari ini.
                </td>
              </tr>
            ) : (
              logs.map((item) => (
                <tr key={item.id}>
                  <td className="tabular-nums px-2.5 py-1.5 text-[var(--pa-ink-muted)]">
                    {item.created_at}
                  </td>
                  <td className="px-2.5 py-1.5 font-medium">
                    {item.actor_type}:{item.actor_id}
                  </td>
                  <td className="px-2.5 py-1.5 font-mono text-[11px] text-[var(--pa-emerald-deep)]">
                    {item.action}
                  </td>
                  <td className="px-2.5 py-1.5 text-[var(--pa-ink-muted)]">
                    {item.target_type}#{item.target_id}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      </div>
    </div>
  );
}
