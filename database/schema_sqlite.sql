-- Skema Basis Data SQLite (Pengembangan Lokal & Pengujian Otomatis)
-- Sistem Antrean Sidang Dinamis PA Sanggau

CREATE TABLE IF NOT EXISTS queue_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sidang_date TEXT NOT NULL,
    sipp_jadwal_id INTEGER NOT NULL,
    sipp_perkara_id INTEGER NOT NULL,
    nomor_perkara TEXT NOT NULL,
    jenis_perkara TEXT NOT NULL DEFAULT '',
    ruangan_id INTEGER NOT NULL DEFAULT 1,
    ruangan_nama TEXT NOT NULL DEFAULT 'Ruang Sidang 1',
    agenda TEXT NOT NULL DEFAULT '',
    pihak_role TEXT NOT NULL,
    pihak_nama_masked TEXT NOT NULL,
    pihak_nama_label TEXT NOT NULL,
    nik_hash TEXT NOT NULL,
    nik_masked TEXT NOT NULL,
    match_score REAL NOT NULL DEFAULT 0.0,
    session_token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PRE_QUEUE',
    verification_method TEXT DEFAULT NULL,
    initial_distance_m INTEGER NOT NULL DEFAULT 0,
    last_distance_m INTEGER NOT NULL DEFAULT 0,
    last_lat REAL DEFAULT NULL,
    last_lng REAL DEFAULT NULL,
    last_accuracy_m REAL DEFAULT NULL,
    last_ping_at TEXT DEFAULT NULL,
    gps_anomaly_flag INTEGER NOT NULL DEFAULT 0,
    gps_anomaly_reason TEXT DEFAULT NULL,
    is_pwa_standalone INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    verified_arrived_at TEXT DEFAULT NULL,
    called_at TEXT DEFAULT NULL,
    in_session_at TEXT DEFAULT NULL,
    skipped_at TEXT DEFAULT NULL,
    completed_at TEXT DEFAULT NULL,
    manual_acc_requested_at TEXT DEFAULT NULL,
    gps_purged_at TEXT DEFAULT NULL,
    UNIQUE (sidang_date, sipp_jadwal_id, pihak_role, nik_hash)
);

CREATE INDEX IF NOT EXISTS idx_queue_date_room_status
    ON queue_entries (sidang_date, ruangan_id, status);
CREATE INDEX IF NOT EXISTS idx_queue_session_token
    ON queue_entries (session_token_hash);

CREATE TABLE IF NOT EXISTS location_pings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    queue_entry_id INTEGER NOT NULL,
    sidang_date TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    accuracy_m REAL NOT NULL DEFAULT 0.0,
    distance_m INTEGER NOT NULL DEFAULT 0,
    speed_kmh REAL DEFAULT NULL,
    anomaly_flag INTEGER NOT NULL DEFAULT 0,
    recorded_at TEXT NOT NULL,
    FOREIGN KEY (queue_entry_id) REFERENCES queue_entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pings_entry_date
    ON location_pings (queue_entry_id, sidang_date);

CREATE TABLE IF NOT EXISTS portal_visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visit_date TEXT NOT NULL,
    visitor_hash TEXT NOT NULL,
    page_type TEXT NOT NULL,
    is_pwa_standalone INTEGER NOT NULL DEFAULT 0,
    hit_count INTEGER NOT NULL DEFAULT 1,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    UNIQUE (visit_date, visitor_hash, page_type)
);

CREATE INDEX IF NOT EXISTS idx_visits_date_type
    ON portal_visits (visit_date, page_type);

CREATE TABLE IF NOT EXISTS staff_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'petugas',
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    last_login_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 1,
    window_started_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_type TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    detail_json TEXT NOT NULL DEFAULT '{}',
    ip_hash TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_created
    ON audit_logs (created_at);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT 'system',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS satisfaction_surveys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sidang_date TEXT NOT NULL,
    queue_entry_id INTEGER NOT NULL UNIQUE,
    ruangan_nama TEXT NOT NULL DEFAULT 'Ruang Sidang 1',
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (queue_entry_id) REFERENCES queue_entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_surveys_date
    ON satisfaction_surveys (sidang_date);
