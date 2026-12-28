import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'workshop.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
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
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL,
      worker_id INTEGER NOT NULL,
      work_date TEXT NOT NULL,
      task_title TEXT NOT NULL,
      category TEXT NOT NULL,
      duration_mins INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'completed',
      tools_used TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      issue_flagged INTEGER NOT NULL DEFAULT 0,
      camera_bay TEXT DEFAULT '',
      photo_data TEXT DEFAULT '',
      voice_note_data TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL,
      work_date TEXT NOT NULL,
      clock_in TEXT,
      clock_out TEXT,
      handover_notes TEXT DEFAULT '',
      eod_submitted INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cameras (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      bay_number TEXT NOT NULL,
      stream_url TEXT DEFAULT '',
      stream_type TEXT NOT NULL DEFAULT 'simulated',
      status TEXT NOT NULL DEFAULT 'live',
      vehicle_id INTEGER,
      last_event TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS broadcasts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      camera_id INTEGER NOT NULL,
      vehicle_id INTEGER,
      title TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      duration_secs INTEGER NOT NULL DEFAULT 180,
      video_url TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      event_tags TEXT DEFAULT '',
      FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      direction TEXT NOT NULL DEFAULT 'outbound',
      channel TEXT NOT NULL DEFAULT 'phone',
      contact_name TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      contact_type TEXT NOT NULL DEFAULT 'customer',
      vehicle_id INTEGER,
      summary TEXT NOT NULL,
      outcome TEXT NOT NULL DEFAULT 'Connected',
      follow_up_needed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS finance_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tx_type TEXT NOT NULL,
      party_name TEXT NOT NULL,
      amount REAL NOT NULL,
      tx_date TEXT NOT NULL,
      category TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      vehicle_id INTEGER,
      worker_id INTEGER,
      description TEXT NOT NULL,
      receipt_ref TEXT DEFAULT '',
      audit_status TEXT NOT NULL DEFAULT 'pending',
      audit_notes TEXT DEFAULT '',
      audited_by TEXT DEFAULT '',
      audited_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL,
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS finance_audit_trail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS worker_payouts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL,
      payout_type TEXT NOT NULL,
      amount REAL NOT NULL,
      payout_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS worker_roster (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL,
      shift_label TEXT NOT NULL DEFAULT 'Morning-Evening',
      shift_start TEXT NOT NULL DEFAULT '08:30',
      shift_end TEXT NOT NULL DEFAULT '18:30',
      assigned_bay TEXT NOT NULL DEFAULT 'Bay 1',
      is_off INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workstation_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      bay_number TEXT NOT NULL,
      condition TEXT NOT NULL DEFAULT 'Operational',
      warranty_expiry TEXT DEFAULT '',
      last_serviced TEXT DEFAULT '',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS service_warranties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL,
      ticket_number TEXT NOT NULL,
      package_name TEXT NOT NULL,
      warranty_months INTEGER NOT NULL DEFAULT 6,
      valid_until TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      notes TEXT DEFAULT '',
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assigned_works (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      worker_id INTEGER NOT NULL,
      vehicle_id INTEGER,
      work_date TEXT NOT NULL,
      title TEXT DEFAULT '',
      voice_note_data TEXT DEFAULT '',
      images_json TEXT DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
      FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE SET NULL
    );
  `);

  // Safe migrations for existing DB
  try { db.exec("ALTER TABLE work_logs ADD COLUMN photo_data TEXT DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE work_logs ADD COLUMN voice_note_data TEXT DEFAULT ''"); } catch {}

  const count = db.prepare('SELECT COUNT(*) AS cnt FROM workers').get().cnt;
  if (count === 0) {
    seedDatabase();
  }
  seedManageTablesIfEmpty();
}

function seedManageTablesIfEmpty() {
  const today = getTodayISO();
  if (db.prepare('SELECT COUNT(*) AS cnt FROM worker_payouts').get().cnt === 0) {
    const ins = db.prepare('INSERT INTO worker_payouts (worker_id, payout_type, amount, payout_date, notes) VALUES (?, ?, ?, ?, ?)');
    ins.run(1, 'advance', 1500, today, 'Mid-week cash advance');
    ins.run(2, 'bonus', 800, today, 'Zero-rework bonus for Bay 2 wash');
    ins.run(3, 'salary', 12000, today, 'Monthly base salary settlement');
  }
  if (db.prepare('SELECT COUNT(*) AS cnt FROM worker_roster').get().cnt === 0) {
    const ins = db.prepare('INSERT INTO worker_roster (worker_id, shift_label, shift_start, shift_end, assigned_bay, is_off) VALUES (?, ?, ?, ?, ?, ?)');
    ins.run(1, 'Full Day', '08:15', '18:30', 'Bay 1', 0);
    ins.run(2, 'Full Day', '08:30', '18:30', 'Bay 2', 0);
    ins.run(3, 'Full Day', '08:45', '18:45', 'Bay 4', 0);
    ins.run(4, 'Afternoon Polish', '10:00', '19:30', 'Bay 3', 0);
  }
  if (db.prepare('SELECT COUNT(*) AS cnt FROM workstation_assets').get().cnt === 0) {
    const ins = db.prepare('INSERT INTO workstation_assets (name, bay_number, condition, warranty_expiry, last_serviced, notes) VALUES (?, ?, ?, ?, ?, ?)');
    ins.run('Ingersoll Rand Air Compressor 50L', 'Bay 1', 'Operational', '2027-08-15', today, 'Oil level checked; filter clean');
    ins.run('Karcher K5 Pressure Washer', 'Bay 2', 'Operational', '2027-03-10', today, 'Nozzle #2 replaced');
    ins.run('Rupes BigFoot DA Polisher', 'Bay 3', 'Needs Service', '2026-11-30', '2026-10-01', 'Backing pad wear — order replacement');
    ins.run('Karcher Wet/Dry Vacuum Pro', 'Bay 4', 'Operational', '2027-05-20', today, 'HEPA filter dusted');
  }
  if (db.prepare('SELECT COUNT(*) AS cnt FROM service_warranties').get().cnt === 0) {
    const ins = db.prepare('INSERT INTO service_warranties (vehicle_id, ticket_number, package_name, warranty_months, valid_until, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?)');
    ins.run(1, 'ZYR-1041', 'Ceramic Top-Up & Dust Shield', 6, '2027-06-28', 'Active', 'Includes 1 free maintenance wash');
    ins.run(3, 'ZYR-1042', 'Single-Stage Gloss Seal', 3, '2027-03-28', 'Active', 'Customer pickup confirmed');
  }
}

function seedDatabase() {
  const today = getTodayISO();

  const insertWorker = db.prepare(
    'INSERT INTO workers (name, role, phone, pin, shift_status, clock_in_time, daily_target, avatar_color) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertWorker.run('Arjun Kumar', 'Lead Detailer & Dusting', '+91 98401 22101', '1111', 'clocked_in', `${today} 08:15`, 7, 'amber');
  insertWorker.run('Vikram Singh', 'Exterior & Pressure Wash', '+91 98401 22102', '2222', 'clocked_in', `${today} 08:30`, 6, 'cyan');
  insertWorker.run('Ravi Patel', 'Interior & Vacuum Tech', '+91 98401 22103', '3333', 'clocked_in', `${today} 08:45`, 6, 'emerald');
  insertWorker.run('Suresh Nair', 'Polishing & Buffer Tech', '+91 98401 22104', '4444', 'on_break', `${today} 09:00`, 5, 'violet');

  const insertVehicle = db.prepare(
    'INSERT INTO vehicles (plate_number, model, owner_name, owner_phone, bay_number, status, priority, check_in_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertVehicle.run('KA-01-MJ-4821', 'Toyota Fortuner Legender', 'Rajesh Sharma', '+91 99001 45120', 'Bay 1', 'in_progress', 'urgent', today, 'Full morning-to-evening dust removal + ceramic top-up');
  insertVehicle.run('KA-05-NB-9014', 'Mahindra XUV700 AX7', 'Ananya Reddy', '+91 99001 88210', 'Bay 2', 'in_progress', 'normal', today, 'Heavy construction dust on chassis & cabin');
  insertVehicle.run('KA-03-HK-1172', 'Hyundai Creta SX', 'Karthik Menon', '+91 99002 33419', 'Bay 3', 'completed', 'normal', today, 'Ready for customer pickup after final QC');
  insertVehicle.run('KA-02-ZZ-7750', 'Tata Safari Dark', 'Deepak Verma', '+91 99003 19044', 'Bay 4', 'in_progress', 'urgent', today, 'Engine bay dusting + interior steam & leather care');
  insertVehicle.run('KA-04-RT-3309', 'Maruti Grand Vitara', 'Priya Iyer', '+91 99004 51200', 'Bay 5', 'waiting', 'normal', today, 'Scheduled for afternoon exterior wash & polish');

  const insertLog = db.prepare(
    `INSERT INTO work_logs (vehicle_id, worker_id, work_date, task_title, category, duration_mins, status, tools_used, notes, issue_flagged, camera_bay, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertLog.run(1, 1, today, 'Full Body Air-Gun & Microfiber Dusting', 'Dusting & Blowout', 45, 'completed', 'Air Compressor, 400GSM Microfiber', 'Cleared fine dust from roof rails, vents, and door jambs', 0, 'Bay 1', `${today} 09:15:00`);
  insertLog.run(1, 3, today, 'Cabin Deep Vacuum & AC Vent Brush', 'Interior Detailing', 55, 'completed', 'Wet/Dry Vac, Detailing Brush Set', 'Removed floor mat grit and dashboard dust', 0, 'Bay 1', `${today} 10:25:00`);
  insertLog.run(2, 2, today, 'Underbody & Wheel Arch Pressure Rinse', 'Exterior Wash', 40, 'completed', 'Karcher K5 Washer, Foam Cannon', 'Heavy mud & cement dust cleared from arches', 0, 'Bay 2', `${today} 10:50:00`);
  insertLog.run(2, 1, today, 'Exterior Clay Bar & Dust Decontamination', 'Dusting & Blowout', 60, 'in_progress', 'Clay Mitt, Quick Detailer Spray', 'Working on hood and left fender panels', 0, 'Bay 2', `${today} 11:45:00`);
  insertLog.run(3, 4, today, 'Single-Stage Gloss Polish & Wax Seal', 'Polishing & Wax', 75, 'completed', 'DA Polisher, Menzerna Compound', 'Mirror finish achieved; awaiting owner pickup', 0, 'Bay 3', `${today} 12:10:00`);
  insertLog.run(4, 1, today, 'Engine Bay Dry-Dust Blowout & Dressing', 'Dusting & Blowout', 35, 'completed', 'Air Nozzle, Trim Dressing', 'Found minor coolant cap residue — flagged for owner', 1, 'Bay 4', `${today} 13:20:00`);
  insertLog.run(4, 3, today, 'Leather Seat Conditioning & Roof Liner', 'Interior Detailing', 50, 'in_progress', 'Leather Cleaner, Steam Gun', 'Front two rows done, 3rd row in progress', 0, 'Bay 4', `${today} 14:10:00`);

  const insertShift = db.prepare(
    'INSERT INTO shifts (worker_id, work_date, clock_in, handover_notes, eod_submitted) VALUES (?, ?, ?, ?, ?)'
  );
  insertShift.run(1, today, `${today} 08:15`, 'Started Bay 1 & Bay 4 dusting jobs; microfiber stock running low.', 0);
  insertShift.run(2, today, `${today} 08:30`, 'Pressure washer nozzle #2 replaced in morning.', 0);
  insertShift.run(3, today, `${today} 08:45`, '', 0);

  const insertCam = db.prepare(
    'INSERT INTO cameras (name, bay_number, stream_url, stream_type, status, vehicle_id, last_event) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertCam.run('CAM-01 • Bay 1 Overhead', 'Bay 1', '', 'simulated', 'live', 1, 'Arjun & Ravi active on Fortuner');
  insertCam.run('CAM-02 • Bay 2 Wash & Dust', 'Bay 2', '', 'simulated', 'recording', 2, 'Foam wash & clay decontamination');
  insertCam.run('CAM-03 • Bay 3 Polish & QC', 'Bay 3', '', 'simulated', 'live', 3, 'QC inspection completed');
  insertCam.run('CAM-04 • Bay 4 Interior & Engine', 'Bay 4', '', 'simulated', 'recording', 4, 'Issue marker: Engine bay check');
  insertCam.run('CAM-05 • Main Gate & Bay 5', 'Bay 5', '', 'simulated', 'live', 5, 'Grand Vitara parked in queue');

  const insertBroadcast = db.prepare(
    'INSERT INTO broadcasts (camera_id, vehicle_id, title, recorded_at, duration_secs, video_url, notes, event_tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertBroadcast.run(1, 1, 'Morning Shift Bay 1 — Fortuner Dusting Pass', `${today} 09:15`, 420, '', 'Full exterior air-blow and microfiber wipe recorded.', 'dusting,bay-1,verified');
  insertBroadcast.run(2, 2, 'Bay 2 Pressure Wash & Arch Flush', `${today} 10:50`, 315, '', 'Underbody mud blast clip saved for customer proof.', 'wash,bay-2,proof');
  insertBroadcast.run(4, 4, 'Bay 4 Engine Bay Inspection Clip', `${today} 13:20`, 195, '', 'Shows coolant cap residue found before dressing.', 'issue,engine-bay,bay-4');

  const insertCall = db.prepare(
    'INSERT INTO call_logs (direction, channel, contact_name, contact_phone, contact_type, vehicle_id, summary, outcome, follow_up_needed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertCall.run('outbound', 'phone', 'Karthik Menon', '+91 99002 33419', 'customer', 3, 'Informed Creta SX polishing is complete and ready for pickup at 4:30 PM.', 'Confirmed Pickup', 0, `${today} 12:30:00`);
  insertCall.run('inbound', 'whatsapp', 'Rajesh Sharma', '+91 99001 45120', 'customer', 1, 'Customer asked for before/after dusting photos of Fortuner cabin.', 'Sent Photos', 0, `${today} 11:05:00`);
  insertCall.run('outbound', 'phone', 'Metro Auto Supplies', '+91 98450 77112', 'vendor', null, 'Ordered 20x 400GSM microfiber towels and 5L APC concentrate.', 'Dispatched Today', 1, `${today} 10:15:00`);
  insertCall.run('inbound', 'phone', 'Deepak Verma', '+91 99003 19044', 'customer', 4, 'Approved engine bay inspection note; requested full quote on WhatsApp.', 'Quote Pending', 1, `${today} 13:45:00`);

  const insertFin = db.prepare(
    `INSERT INTO finance_transactions (tx_type, party_name, amount, tx_date, category, payment_method, vehicle_id, worker_id, description, receipt_ref, audit_status, audit_notes, audited_by, audited_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertFin.run('income', 'Rajesh Sharma', 4500, today, 'Detailing & Dusting', 'UPI', 1, 1, 'Advance payment for Fortuner full dusting & ceramic top-up', 'UPI-994821', 'verified', 'Matched with bank UPI statement', 'Owner (Admin)', `${today} 10:00:00`, `${today} 09:30:00`);
  insertFin.run('income', 'Karthik Menon', 3200, today, 'Polishing & Wax', 'Cash', 3, 4, 'Full settlement for Hyundai Creta SX gloss polish', 'RCP-1042', 'pending', '', '', null, `${today} 12:40:00`);
  insertFin.run('income', 'Ananya Reddy', 2800, today, 'Exterior Wash & Clay', 'Card', 2, 2, 'XUV700 construction dust decontamination package', 'POS-7741', 'verified', 'POS settlement batch #14 confirmed', 'Owner (Admin)', `${today} 13:10:00`, `${today} 11:20:00`);
  insertFin.run('expense', 'Metro Auto Supplies (via Arjun)', 1850, today, 'Cleaning Supplies', 'Cash', null, 1, 'Bought 20x Microfiber cloths, 5L All-Purpose Cleaner & brush kit', 'BILL-4419', 'pending', '', '', null, `${today} 10:40:00`);
  insertFin.run('expense', 'Bosch Tool Center (via Vikram)', 3400, today, 'Tools & Equipment', 'UPI', null, 2, 'Purchased heavy-duty air blow gun + high-pressure foam nozzle', 'INV-8820', 'flagged', 'Receipt photo missing GST number — verify with Vikram', 'Owner (Admin)', `${today} 14:00:00`, `${today} 11:55:00`);
  insertFin.run('expense', 'Workshop Tea & Lunch Petty Cash', 650, today, 'Staff Welfare', 'Cash', null, null, 'Morning & afternoon refreshments for 4 workshop staff', 'PETTY-09', 'verified', 'Petty cash register balanced', 'Owner (Admin)', `${today} 14:15:00`, `${today} 13:30:00`);

  const insertAudit = db.prepare(
    'INSERT INTO finance_audit_trail (transaction_id, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  insertAudit.run(1, 'VERIFIED', 'Owner (Admin)', 'Verified ₹4,500 UPI receipt (UPI-994821) from Rajesh Sharma', `${today} 10:00:00`);
  insertAudit.run(3, 'VERIFIED', 'Owner (Admin)', 'Verified ₹2,800 Card POS-7741 from Ananya Reddy', `${today} 13:10:00`);
  insertAudit.run(5, 'FLAGGED', 'Owner (Admin)', 'Flagged ₹3,400 Bosch Tool Center expense: Receipt missing GST breakdown', `${today} 14:00:00`);
  insertAudit.run(6, 'VERIFIED', 'Owner (Admin)', 'Verified ₹650 petty cash entry', `${today} 14:15:00`);
}
