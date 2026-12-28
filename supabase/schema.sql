-- Zyron Workshop OS — Supabase PostgreSQL Schema & Initial Seed
-- Run this once in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS workers (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT NOT NULL,
  pin TEXT NOT NULL DEFAULT '1234',
  shift_status TEXT NOT NULL DEFAULT 'clocked_out',
  clock_in_time TEXT,
  daily_target INTEGER NOT NULL DEFAULT 6,
  avatar_color TEXT NOT NULL DEFAULT 'amber'
);

CREATE TABLE IF NOT EXISTS vehicles (
  id BIGSERIAL PRIMARY KEY,
  plate_number TEXT NOT NULL,
  model TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  bay_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress',
  priority TEXT NOT NULL DEFAULT 'normal',
  check_in_date TEXT NOT NULL,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS work_logs (
  id BIGSERIAL PRIMARY KEY,
  vehicle_id BIGINT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  worker_id BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  task_title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Daily Update',
  duration_mins INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  tools_used TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  issue_flagged INTEGER NOT NULL DEFAULT 0,
  camera_bay TEXT DEFAULT '',
  photo_data TEXT DEFAULT '',
  voice_note_data TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS shifts (
  id BIGSERIAL PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  work_date TEXT NOT NULL,
  clock_in TEXT,
  clock_out TEXT,
  handover_notes TEXT DEFAULT '',
  eod_submitted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cameras (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  bay_number TEXT NOT NULL,
  stream_url TEXT DEFAULT '',
  stream_type TEXT NOT NULL DEFAULT 'simulated',
  status TEXT NOT NULL DEFAULT 'live',
  vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  last_event TEXT DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS broadcasts (
  id BIGSERIAL PRIMARY KEY,
  camera_id BIGINT NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
  vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  duration_secs INTEGER NOT NULL DEFAULT 180,
  video_url TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  event_tags TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS call_logs (
  id BIGSERIAL PRIMARY KEY,
  direction TEXT NOT NULL DEFAULT 'outbound',
  channel TEXT NOT NULL DEFAULT 'phone',
  contact_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  contact_type TEXT NOT NULL DEFAULT 'customer',
  vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  summary TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'Connected',
  follow_up_needed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS finance_transactions (
  id BIGSERIAL PRIMARY KEY,
  tx_type TEXT NOT NULL,
  party_name TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  tx_date TEXT NOT NULL,
  category TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  worker_id BIGINT REFERENCES workers(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  receipt_ref TEXT DEFAULT '',
  audit_status TEXT NOT NULL DEFAULT 'pending',
  audit_notes TEXT DEFAULT '',
  audited_by TEXT DEFAULT '',
  audited_at TEXT,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS finance_audit_trail (
  id BIGSERIAL PRIMARY KEY,
  transaction_id BIGINT,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS worker_payouts (
  id BIGSERIAL PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  payout_type TEXT NOT NULL,
  amount DOUBLE PRECISION NOT NULL,
  payout_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS worker_roster (
  id BIGSERIAL PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  shift_label TEXT NOT NULL DEFAULT 'Full Day',
  shift_start TEXT NOT NULL DEFAULT '08:30',
  shift_end TEXT NOT NULL DEFAULT '18:30',
  assigned_bay TEXT NOT NULL DEFAULT 'Bay 1',
  is_off INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workstation_assets (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  bay_number TEXT NOT NULL,
  condition TEXT NOT NULL DEFAULT 'Operational',
  warranty_expiry TEXT DEFAULT '',
  last_serviced TEXT DEFAULT '',
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS service_warranties (
  id BIGSERIAL PRIMARY KEY,
  vehicle_id BIGINT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  ticket_number TEXT NOT NULL,
  package_name TEXT NOT NULL,
  warranty_months INTEGER NOT NULL DEFAULT 6,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS assigned_works (
  id BIGSERIAL PRIMARY KEY,
  worker_id BIGINT NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  vehicle_id BIGINT REFERENCES vehicles(id) ON DELETE SET NULL,
  work_date TEXT NOT NULL,
  title TEXT DEFAULT '',
  voice_note_data TEXT DEFAULT '',
  images_json TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT to_char(now(), 'YYYY-MM-DD HH24:MI:SS')
);

CREATE TABLE IF NOT EXISTS app_settings (
  id BIGINT PRIMARY KEY DEFAULT 1,
  alarm_enabled INTEGER NOT NULL DEFAULT 1,
  alarm_time TEXT NOT NULL DEFAULT '19:00',
  alarm_window_start TEXT NOT NULL DEFAULT '18:00',
  alarm_snooze_mins INTEGER NOT NULL DEFAULT 15,
  alarm_sound_data TEXT DEFAULT ''
);

INSERT INTO app_settings (id, alarm_enabled, alarm_time, alarm_window_start, alarm_snooze_mins, alarm_sound_data)
VALUES (1, 1, '19:00', '18:00', 15, '')
ON CONFLICT (id) DO NOTHING;

