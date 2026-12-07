-- Skema Basis Data Produksi MySQL / MariaDB (cPanel PA Sanggau)
-- Sistem Antrean Sidang Dinamis PA Sanggau

CREATE TABLE IF NOT EXISTS `queue_entries` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sidang_date` DATE NOT NULL,
    `sipp_jadwal_id` BIGINT UNSIGNED NOT NULL,
    `sipp_perkara_id` BIGINT UNSIGNED NOT NULL,
    `nomor_perkara` VARCHAR(100) NOT NULL,
    `jenis_perkara` VARCHAR(150) NOT NULL DEFAULT '',
    `ruangan_id` INT UNSIGNED NOT NULL DEFAULT 1,
    `ruangan_nama` VARCHAR(80) NOT NULL DEFAULT 'Ruang Sidang 1',
    `agenda` VARCHAR(255) NOT NULL DEFAULT '',
    `pihak_role` VARCHAR(20) NOT NULL,
    `pihak_nama_masked` VARCHAR(150) NOT NULL,
    `pihak_nama_label` VARCHAR(180) NOT NULL,
    `nik_hash` CHAR(64) NOT NULL,
    `nik_masked` VARCHAR(24) NOT NULL,
    `match_score` DECIMAL(5,4) NOT NULL DEFAULT 0.0000,
    `session_token_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(24) NOT NULL DEFAULT 'PRE_QUEUE',
    `verification_method` VARCHAR(24) DEFAULT NULL,
    `initial_distance_m` INT UNSIGNED NOT NULL DEFAULT 0,
    `last_distance_m` INT UNSIGNED NOT NULL DEFAULT 0,
    `last_lat` DOUBLE DEFAULT NULL,
    `last_lng` DOUBLE DEFAULT NULL,
    `last_accuracy_m` DOUBLE DEFAULT NULL,
    `last_ping_at` DATETIME DEFAULT NULL,
    `gps_anomaly_flag` TINYINT(1) NOT NULL DEFAULT 0,
    `gps_anomaly_reason` VARCHAR(255) DEFAULT NULL,
    `is_pwa_standalone` TINYINT(1) NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL,
    `verified_arrived_at` DATETIME DEFAULT NULL,
    `called_at` DATETIME DEFAULT NULL,
    `in_session_at` DATETIME DEFAULT NULL,
    `skipped_at` DATETIME DEFAULT NULL,
    `completed_at` DATETIME DEFAULT NULL,
    `manual_acc_requested_at` DATETIME DEFAULT NULL,
    `gps_purged_at` DATETIME DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_queue_daily_pihak` (`sidang_date`, `sipp_jadwal_id`, `pihak_role`, `nik_hash`),
    KEY `idx_queue_date_room_status` (`sidang_date`, `ruangan_id`, `status`),
    KEY `idx_queue_session_token` (`session_token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `location_pings` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `queue_entry_id` BIGINT UNSIGNED NOT NULL,
    `sidang_date` DATE NOT NULL,
    `lat` DOUBLE NOT NULL,
    `lng` DOUBLE NOT NULL,
    `accuracy_m` DOUBLE NOT NULL DEFAULT 0,
    `distance_m` INT UNSIGNED NOT NULL DEFAULT 0,
    `speed_kmh` DOUBLE DEFAULT NULL,
    `anomaly_flag` TINYINT(1) NOT NULL DEFAULT 0,
    `recorded_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_pings_entry_date` (`queue_entry_id`, `sidang_date`),
    CONSTRAINT `fk_pings_queue_entry`
        FOREIGN KEY (`queue_entry_id`) REFERENCES `queue_entries`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `portal_visits` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `visit_date` DATE NOT NULL,
    `visitor_hash` CHAR(64) NOT NULL,
    `page_type` VARCHAR(24) NOT NULL,
    `is_pwa_standalone` TINYINT(1) NOT NULL DEFAULT 0,
    `hit_count` INT UNSIGNED NOT NULL DEFAULT 1,
    `first_seen_at` DATETIME NOT NULL,
    `last_seen_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_visit_daily` (`visit_date`, `visitor_hash`, `page_type`),
    KEY `idx_visits_date_type` (`visit_date`, `page_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff_users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(60) NOT NULL,
    `full_name` VARCHAR(120) NOT NULL,
    `role` VARCHAR(24) NOT NULL DEFAULT 'petugas',
    `password_hash` VARCHAR(255) NOT NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME NOT NULL,
    `last_login_at` DATETIME DEFAULT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_staff_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rate_limits` (
    `bucket_key` VARCHAR(128) NOT NULL,
    `hits` INT UNSIGNED NOT NULL DEFAULT 1,
    `window_started_at` INT UNSIGNED NOT NULL,
    `expires_at` INT UNSIGNED NOT NULL,
    PRIMARY KEY (`bucket_key`),
    KEY `idx_rate_expires` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `actor_type` VARCHAR(24) NOT NULL,
    `actor_id` VARCHAR(80) NOT NULL,
    `action` VARCHAR(80) NOT NULL,
    `target_type` VARCHAR(40) NOT NULL,
    `target_id` VARCHAR(80) NOT NULL,
    `detail_json` TEXT NOT NULL,
    `ip_hash` CHAR(64) NOT NULL DEFAULT '',
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    KEY `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `app_settings` (
    `setting_key` VARCHAR(64) NOT NULL,
    `setting_value` VARCHAR(255) NOT NULL,
    `updated_by` VARCHAR(80) NOT NULL DEFAULT 'system',
    `updated_at` DATETIME NOT NULL,
    PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `satisfaction_surveys` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `sidang_date` DATE NOT NULL,
    `queue_entry_id` BIGINT UNSIGNED NOT NULL,
    `ruangan_nama` VARCHAR(80) NOT NULL DEFAULT 'Ruang Sidang 1',
    `rating` TINYINT UNSIGNED NOT NULL,
    `comment` VARCHAR(400) NOT NULL DEFAULT '',
    `created_at` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_survey_queue_entry` (`queue_entry_id`),
    KEY `idx_surveys_date` (`sidang_date`),
    CONSTRAINT `fk_surveys_queue_entry`
        FOREIGN KEY (`queue_entry_id`) REFERENCES `queue_entries`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
