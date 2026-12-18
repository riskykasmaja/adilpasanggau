export type QueueStatus =
  | 'PRE_QUEUE'
  | 'ARRIVED_VERIFIED'
  | 'IN_SESSION'
  | 'SKIPPED'
  | 'COMPLETED'
  | 'CANCELLED';

export type VerificationMethod = 'auto_geofence' | 'qr_geofence' | 'manual_staff' | null;

export interface GpsReading {
  lat: number;
  lng: number;
  accuracy_m: number;
}

export interface QueueMetaResponse {
  ok: true;
  app: {
    name: string;
    satker: string;
    satker_code: string;
    sidang_date: string;
    server_time: string;
    sipp_mode: string;
  };
  operating: {
    open_time: string;
    close_time: string;
    is_open: boolean;
    court_radius_meters: number;
    gps_max_accuracy_meters: number;
    identity_min_score: number;
  };
  security?: {
    turnstile_site_key: string;
  };
}

export interface LitigantEntry {
  id: number;
  sidang_date: string;
  nomor_perkara: string;
  jenis_perkara: string;
  ruangan_id: number;
  ruangan_nama: string;
  agenda: string;
  pihak_role: string;
  pihak_nama_masked: string;
  nik_masked: string;
  match_score: number;
  status: QueueStatus;
  verification_method: VerificationMethod;
  queue_number: number | null;
  arrived_ahead_count: number;
  total_room_active: number;
  last_distance_m: number;
  inside_geofence: boolean;
  last_ping_at: string | null;
  verified_arrived_at: string | null;
  called_at: string | null;
  created_at: string;
  manual_acc_requested_at: string | null;
  survey_rating: number | null;
}

export interface LitigantStatusResponse {
  ok: true;
  has_session?: boolean;
  session_token?: string;
  auto_checked_in?: boolean;
  auto_checkin_blocked_reason?: string;
  entry: LitigantEntry | null;
}

export interface DisplayItem {
  id: number;
  queue_number: number;
  nomor_perkara: string;
  pihak_nama_masked: string;
  pihak_role: string;
  status: QueueStatus;
  verification_method: VerificationMethod;
  distance_km: number;
  verified_arrived_at: string | null;
  called_at: string | null;
  ruangan_nama?: string;
}

export interface DisplayRoom {
  ruangan_id: number;
  ruangan_nama: string;
  in_session: DisplayItem | null;
  arrived: DisplayItem[];
  pre_queue: DisplayItem[];
  completed_count: number;
}

export interface DynamicQrInfo {
  code: string;
  bucket: number;
  expires_in: number;
  step_seconds: number;
}

export interface DisplayBoardResponse {
  ok: true;
  sidang_date: string;
  satker: string;
  server_time: string;
  qr: DynamicQrInfo;
  active_call: DisplayItem | null;
  rooms: DisplayRoom[];
}

export interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'petugas';
}

export interface StaffMeResponse {
  ok: true;
  authenticated: boolean;
  user: StaffUser | null;
  csrf_token: string;
  satker: string;
  turnstile_site_key?: string;
}

export interface StaffEntry {
  id: number;
  queue_number: number | null;
  nomor_perkara: string;
  jenis_perkara: string;
  ruangan_id: number;
  ruangan_nama: string;
  agenda: string;
  pihak_role: string;
  pihak_nama_label: string;
  pihak_nama_masked: string;
  nik_masked: string;
  match_score: number;
  status: QueueStatus;
  verification_method: VerificationMethod;
  initial_distance_m: number;
  last_distance_m: number;
  last_accuracy_m: number | null;
  last_ping_at: string | null;
  gps_anomaly_flag: boolean;
  gps_anomaly_reason: string | null;
  created_at: string;
  verified_arrived_at: string | null;
  called_at: string | null;
  in_session_at: string | null;
  completed_at: string | null;
  manual_acc_requested_at: string | null;
}

export interface MapPoint {
  id: number;
  nomor_perkara: string;
  pihak_nama_masked: string;
  ruangan_nama: string;
  status: QueueStatus;
  lat: number;
  lng: number;
  distance_m: number;
  gps_anomaly_flag: boolean;
}

export interface StaffSettings {
  court_lat: number;
  court_lng: number;
  court_radius_meters: number;
  gps_max_accuracy_meters: number;
  queue_open_time: string;
  queue_close_time: string;
  qr_step_seconds: number;
  identity_min_score: number;
}

export interface StaffBoardResponse {
  ok: true;
  sidang_date: string;
  server_time: string;
  entries: StaffEntry[];
  map_points: MapPoint[];
  settings: StaffSettings;
  qr: DynamicQrInfo;
}

export interface ZiReportResponse {
  ok: true;
  satker: string;
  period: {
    start_date: string;
    end_date: string;
  };
  summary: {
    total_pendaftar: number;
    total_perkara_terlayani: number;
    total_hadir_terverifikasi: number;
    total_selesai_sidang: number;
    tingkat_kehadiran_persen: number;
    metode_auto_geofence: number;
    metode_qr_geofence: number;
    metode_manual_petugas: number;
    rata_rata_jarak_km: number;
    rata_rata_tunggu_menit: number;
    rata_rata_durasi_sidang_menit: number;
    kunjungan_unik: number;
    total_akses_halaman: number;
    pengguna_pwa_standalone: number;
    anomali_gps_terdeteksi: number;
    total_responden_survei: number;
    rata_rata_bintang: number;
    indeks_kepuasan_persen: number;
    distribusi_bintang: Record<'5' | '4' | '3' | '2' | '1', number>;
  };
  daily: Array<{
    tanggal: string;
    total_pendaftar: number;
    hadir_terverifikasi: number;
    selesai_sidang: number;
    metode_qr_geofence: number;
    metode_manual_petugas: number;
    kunjungan_unik: number;
    pwa_standalone: number;
    responden_survei: number;
    rata_rata_bintang: number;
  }>;
  by_room: Array<{
    ruangan_nama: string;
    total_pendaftar: number;
    hadir_terverifikasi: number;
    selesai_sidang: number;
  }>;
  by_case_type: Array<{
    jenis_perkara: string;
    jumlah: number;
  }>;
  survey_feedback: Array<{
    id: number;
    tanggal: string;
    ruangan_nama: string;
    rating: number;
    comment: string;
    created_at: string;
  }>;
}

export interface AuditLogRow {
  id: number;
  actor_type: string;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  detail_json: string;
  created_at: string;
}

export interface UpdaterDiagnostics {
  app_version: string;
  installed_sha: string;
  installed_short_sha: string;
  installed_at: string;
  installed_message: string;
  repo: string;
  branch: string;
  uses_token: boolean;
  hosting: {
    php_version: string;
    has_curl: boolean;
    has_zip: boolean;
    has_openssl: boolean;
    writable_root: boolean;
    writable_public: boolean;
    writable_storage: boolean;
  };
}

export interface UpdateRemoteCommit {
  sha: string;
  short_sha: string;
  message: string;
  date: string;
  author: string;
  html_url: string;
}

export interface UpdateCheckResponse {
  ok: true;
  diagnostics: UpdaterDiagnostics;
  remote: UpdateRemoteCommit;
  has_update: boolean;
}

export interface UpdateApplyResponse {
  ok: true;
  message: string;
  synced: string[];
  diagnostics: UpdaterDiagnostics;
}

export interface ConnectionCheckItem {
  ok: boolean;
  detail: string;
  latency_ms?: number;
  mode?: string;
  driver?: string;
  version?: string;
  rows_today?: number;
  repo?: string;
  branch?: string;
  php_version?: string;
  https_active?: boolean;
  env_perms?: string;
  env_tight?: boolean;
  has_zip?: boolean;
  has_curl?: boolean;
  has_openssl?: boolean;
  writable_storage?: boolean;
  writable_public?: boolean;
}

export interface ConnectionHealthResponse {
  ok: true;
  checked_at: string;
  checks: {
    app_db: ConnectionCheckItem;
    sipp: ConnectionCheckItem;
    github: ConnectionCheckItem;
    server: ConnectionCheckItem;
  };
}
