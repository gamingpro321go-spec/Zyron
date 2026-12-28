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

-- Seed initial workers if empty
INSERT INTO workers (name, role, phone, pin, shift_status, daily_target, avatar_color)
SELECT 'Arjun Kumar', 'Lead Detailer & Dusting', '+91 98401 22101', '1111', 'clocked_in', 7, 'amber'
WHERE NOT EXISTS (SELECT 1 FROM workers);

INSERT INTO workers (name, role, phone, pin, shift_status, daily_target, avatar_color)
SELECT 'Vikram Singh', 'Exterior & Pressure Wash', '+91 98401 22102', '2222', 'clocked_in', 6, 'cyan'
WHERE (SELECT COUNT(*) FROM workers) = 1;

INSERT INTO workers (name, role, phone, pin, shift_status, daily_target, avatar_color)
SELECT 'Ravi Patel', 'Interior & Vacuum Tech', '+91 98401 22103', '3333', 'clocked_in', 6, 'emerald'
WHERE (SELECT COUNT(*) FROM workers) = 2;

INSERT INTO workers (name, role, phone, pin, shift_status, daily_target, avatar_color)
SELECT 'Suresh Nair', 'Polishing & Buffer Tech', '+91 98401 22104', '4444', 'on_break', 5, 'violet'
WHERE (SELECT COUNT(*) FROM workers) = 3;

-- Seed initial vehicles if empty
INSERT INTO vehicles (plate_number, model, owner_name, owner_phone, bay_number, status, priority, check_in_date, notes)
SELECT 'KA-01-MJ-4821', 'Toyota Fortuner Legender', 'Rajesh Sharma', '+91 99001 45120', 'Bay 1', 'in_progress', 'urgent', current_date::text, 'Full dust removal'
WHERE NOT EXISTS (SELECT 1 FROM vehicles);

INSERT INTO vehicles (plate_number, model, owner_name, owner_phone, bay_number, status, priority, check_in_date, notes)
SELECT 'KA-05-NB-9014', 'Mahindra XUV700 AX7', 'Ananya Reddy', '+91 99001 88210', 'Bay 2', 'in_progress', 'normal', current_date::text, 'Heavy dust on chassis'
WHERE (SELECT COUNT(*) FROM vehicles) = 1;

INSERT INTO vehicles (plate_number, model, owner_name, owner_phone, bay_number, status, priority, check_in_date, notes)
SELECT 'KA-03-HK-1172', 'Hyundai Creta SX', 'Karthik Menon', '+91 99002 33419', 'Bay 3', 'completed', 'normal', current_date::text, 'Ready for pickup'
WHERE (SELECT COUNT(*) FROM vehicles) = 2;
