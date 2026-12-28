import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, initDatabase, getTodayISO } from './db.js';

const require = createRequire(import.meta.url);
const localNm = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'node_modules');
const fallbackNm = 'C:/Users/suriy/zyron-nm/node_modules';
const nmBase = fs.existsSync(localNm) ? localNm : fallbackNm;
const express = require(path.join(nmBase, 'express'));
const cors = require(path.join(nmBase, 'cors'));

initDatabase();

const app = express();
const PORT = process.env.PORT || 3001;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(cors());
app.use(express.json({ limit: '15mb' }));

function durationMinsOrZero(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function nowTimestamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, today: getTodayISO() });
});

app.get('/api/bootstrap', (req, res) => {
  const date = req.query.date || getTodayISO();

  const workers = db.prepare('SELECT * FROM workers ORDER BY id ASC').all();
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY bay_number ASC, id ASC').all();

  const workLogs = db
    .prepare(
      `SELECT wl.*, v.plate_number, v.model AS vehicle_model, v.bay_number, v.owner_name AS vehicle_owner,
              w.name AS worker_name, w.role AS worker_role, w.avatar_color
       FROM work_logs wl
       JOIN vehicles v ON wl.vehicle_id = v.id
       JOIN workers w ON wl.worker_id = w.id
       WHERE wl.work_date = ?
       ORDER BY wl.created_at DESC, wl.id DESC`
    )
    .all(date);

  const allWorkLogsCount = db
    .prepare('SELECT vehicle_id, COUNT(*) AS total_jobs, SUM(duration_mins) AS total_mins FROM work_logs WHERE work_date = ? GROUP BY vehicle_id')
    .all(date);

  const shifts = db.prepare('SELECT * FROM shifts WHERE work_date = ? ORDER BY id DESC').all(date);

  const cameras = db
    .prepare(
      `SELECT c.*, v.plate_number, v.model AS vehicle_model
       FROM cameras c
       LEFT JOIN vehicles v ON c.vehicle_id = v.id
       ORDER BY c.bay_number ASC, c.id ASC`
    )
    .all();

  const broadcasts = db
    .prepare(
      `SELECT b.*, c.name AS camera_name, c.bay_number, v.plate_number, v.model AS vehicle_model
       FROM broadcasts b
       JOIN cameras c ON b.camera_id = c.id
       LEFT JOIN vehicles v ON b.vehicle_id = v.id
       ORDER BY b.recorded_at DESC, b.id DESC`
    )
    .all();

  const callLogs = db
    .prepare(
      `SELECT cl.*, v.plate_number, v.model AS vehicle_model
       FROM call_logs cl
       LEFT JOIN vehicles v ON cl.vehicle_id = v.id
       ORDER BY cl.created_at DESC, cl.id DESC`
    )
    .all();

  const financeTransactions = db
    .prepare(
      `SELECT ft.*, v.plate_number, v.model AS vehicle_model, w.name AS worker_name
       FROM finance_transactions ft
       LEFT JOIN vehicles v ON ft.vehicle_id = v.id
       LEFT JOIN workers w ON ft.worker_id = w.id
       ORDER BY ft.tx_date DESC, ft.created_at DESC, ft.id DESC`
    )
    .all();

  const auditTrail = db
    .prepare('SELECT * FROM finance_audit_trail ORDER BY created_at DESC, id DESC LIMIT 100')
    .all();

  const workerPayouts = db
    .prepare(
      `SELECT wp.*, w.name AS worker_name, w.role AS worker_role
       FROM worker_payouts wp
       JOIN workers w ON wp.worker_id = w.id
       ORDER BY wp.payout_date DESC, wp.id DESC`
    )
    .all();

  const workerRoster = db
    .prepare(
      `SELECT wr.*, w.name AS worker_name, w.role AS worker_role, w.shift_status
       FROM worker_roster wr
       JOIN workers w ON wr.worker_id = w.id
       ORDER BY wr.id ASC`
    )
    .all();

  const workstationAssets = db.prepare('SELECT * FROM workstation_assets ORDER BY bay_number ASC, id ASC').all();

  const serviceWarranties = db
    .prepare(
      `SELECT sw.*, v.plate_number, v.model AS vehicle_model, v.owner_name
       FROM service_warranties sw
       JOIN vehicles v ON sw.vehicle_id = v.id
       ORDER BY sw.id DESC`
    )
    .all();

  const assignedWorks = db
    .prepare(
      `SELECT aw.*, w.name AS worker_name, v.plate_number, v.model AS vehicle_model, v.bay_number
       FROM assigned_works aw
       JOIN workers w ON aw.worker_id = w.id
       LEFT JOIN vehicles v ON aw.vehicle_id = v.id
       WHERE aw.work_date = ?
       ORDER BY aw.id DESC`
    )
    .all(date)
    .map((row) => ({
      ...row,
      images: (() => {
        try {
          return JSON.parse(row.images_json || '[]');
        } catch {
          return [];
        }
      })(),
    }));

  res.json({
    today: getTodayISO(),
    selectedDate: date,
    workers,
    vehicles,
    workLogs,
    vehicleStats: allWorkLogsCount,
    shifts,
    cameras,
    broadcasts,
    callLogs,
    financeTransactions,
    auditTrail,
    workerPayouts,
    workerRoster,
    workstationAssets,
    serviceWarranties,
    assignedWorks,
  });
});

// --- WORKERS & SHIFTS ---
app.post('/api/workers', (req, res) => {
  const { name, role, phone, pin = '1234', daily_target = 6, avatar_color = 'amber' } = req.body;
  if (!name || !role || !phone) {
    return res.status(400).json({ error: 'Name, role, and phone are required' });
  }
  const result = db
    .prepare('INSERT INTO workers (name, role, phone, pin, daily_target, avatar_color) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, role, phone, pin, Number(daily_target) || 6, avatar_color);
  const workerId = result.lastInsertRowid;
  db.prepare('INSERT INTO worker_roster (worker_id, shift_label, shift_start, shift_end, assigned_bay, is_off) VALUES (?, ?, ?, ?, ?, ?)')
    .run(workerId, 'Full Day', '08:30', '18:30', 'Bay 1', 0);
  const worker = db.prepare('SELECT * FROM workers WHERE id = ?').get(workerId);
  res.status(201).json(worker);
});

app.patch('/api/workers/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM workers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Worker not found' });
  const { name, role, phone, pin, daily_target, shift_status } = req.body;
  db.prepare('UPDATE workers SET name = ?, role = ?, phone = ?, pin = ?, daily_target = ?, shift_status = ? WHERE id = ?').run(
    name ?? existing.name,
    role ?? existing.role,
    phone ?? existing.phone,
    pin ?? existing.pin,
    daily_target !== undefined ? Number(daily_target) : existing.daily_target,
    shift_status ?? existing.shift_status,
    id
  );
  res.json(db.prepare('SELECT * FROM workers WHERE id = ?').get(id));
});

app.delete('/api/workers/:id', (req, res) => {
  db.prepare('DELETE FROM workers WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- WORKER PAYOUTS (Advances, Bonuses, Salary -> auto-logged to Finance) ---
app.post('/api/worker-payouts', (req, res) => {
  const { worker_id, payout_type, amount, payout_date, notes = '' } = req.body;
  if (!worker_id || !payout_type || !amount) {
    return res.status(400).json({ error: 'Worker, type, and amount are required' });
  }
  const worker = db.prepare('SELECT * FROM workers WHERE id = ?').get(Number(worker_id));
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const ts = nowTimestamp();
  const dt = payout_date || getTodayISO();
  const numAmount = Number(amount);

  const resPayout = db
    .prepare('INSERT INTO worker_payouts (worker_id, payout_type, amount, payout_date, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(Number(worker_id), payout_type, numAmount, dt, notes, ts);

  // Mirror into Finance Ledger & Audit Trail
  const desc = `${payout_type.toUpperCase()} paid to ${worker.name}${notes ? ` — ${notes}` : ''}`;
  const resFin = db
    .prepare(
      `INSERT INTO finance_transactions (tx_type, party_name, amount, tx_date, category, payment_method, worker_id, description, receipt_ref, audit_status, created_at)
       VALUES ('expense', ?, ?, ?, 'Wages / Payout', 'Cash', ?, ?, ?, 'verified', ?)`
    )
    .run(worker.name, numAmount, dt, Number(worker_id), desc, `PAY-${resPayout.lastInsertRowid}`, ts);

  db.prepare('INSERT INTO finance_audit_trail (transaction_id, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(resFin.lastInsertRowid, 'VERIFIED', 'Owner (Admin)', `Auto-logged worker ${payout_type} ₹${numAmount} for ${worker.name}`, ts);

  res.status(201).json(db.prepare('SELECT * FROM worker_payouts WHERE id = ?').get(resPayout.lastInsertRowid));
});

// --- ROSTER ---
app.patch('/api/roster/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM worker_roster WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Roster entry not found' });
  const { shift_label, shift_start, shift_end, assigned_bay, is_off } = req.body;
  db.prepare('UPDATE worker_roster SET shift_label = ?, shift_start = ?, shift_end = ?, assigned_bay = ?, is_off = ? WHERE id = ?').run(
    shift_label ?? existing.shift_label,
    shift_start ?? existing.shift_start,
    shift_end ?? existing.shift_end,
    assigned_bay ?? existing.assigned_bay,
    is_off !== undefined ? (is_off ? 1 : 0) : existing.is_off,
    id
  );
  res.json(db.prepare('SELECT * FROM worker_roster WHERE id = ?').get(id));
});

// --- WORKSTATION ASSETS & TOOL WARRANTIES ---
app.post('/api/assets', (req, res) => {
  const { name, bay_number, condition = 'Operational', warranty_expiry = '', last_serviced = '', notes = '' } = req.body;
  if (!name || !bay_number) return res.status(400).json({ error: 'Asset name and bay are required' });
  const r = db
    .prepare('INSERT INTO workstation_assets (name, bay_number, condition, warranty_expiry, last_serviced, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, bay_number, condition, warranty_expiry, last_serviced || getTodayISO(), notes);
  res.status(201).json(db.prepare('SELECT * FROM workstation_assets WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/assets/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM workstation_assets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Asset not found' });
  const { condition, notes, last_serviced } = req.body;
  db.prepare('UPDATE workstation_assets SET condition = ?, notes = ?, last_serviced = ? WHERE id = ?').run(
    condition ?? existing.condition,
    notes ?? existing.notes,
    last_serviced ?? existing.last_serviced,
    id
  );
  res.json(db.prepare('SELECT * FROM workstation_assets WHERE id = ?').get(id));
});

app.delete('/api/assets/:id', (req, res) => {
  db.prepare('DELETE FROM workstation_assets WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- SERVICE WARRANTIES & TICKETS ---
app.post('/api/warranties', (req, res) => {
  const { vehicle_id, package_name, warranty_months = 6, notes = '' } = req.body;
  if (!vehicle_id || !package_name) return res.status(400).json({ error: 'Vehicle and package name are required' });
  const months = Number(warranty_months) || 6;
  const dt = new Date();
  dt.setMonth(dt.getMonth() + months);
  const validUntil = dt.toISOString().slice(0, 10);
  const ticket = `ZYR-${Math.floor(1000 + Math.random() * 9000)}`;
  const r = db
    .prepare('INSERT INTO service_warranties (vehicle_id, ticket_number, package_name, warranty_months, valid_until, status, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(Number(vehicle_id), ticket, package_name, months, validUntil, 'Active', notes);
  res.status(201).json(db.prepare('SELECT * FROM service_warranties WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/warranties/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM service_warranties WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Warranty not found' });
  const { status } = req.body;
  db.prepare('UPDATE service_warranties SET status = ? WHERE id = ?').run(status ?? existing.status, id);
  res.json(db.prepare('SELECT * FROM service_warranties WHERE id = ?').get(id));
});

// --- ASSIGN WORK (Owner -> Worker with Voice & Images) ---
app.post('/api/assigned-works', (req, res) => {
  const { worker_id, vehicle_id = null, work_date, title = '', voice_note_data = '', images = [] } = req.body;
  if (!worker_id) return res.status(400).json({ error: 'Worker is required' });
  if (!title.trim() && !voice_note_data && (!Array.isArray(images) || images.length === 0)) {
    return res.status(400).json({ error: 'Add a voice note, image, or instruction' });
  }
  const r = db
    .prepare(
      'INSERT INTO assigned_works (worker_id, vehicle_id, work_date, title, voice_note_data, images_json, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      Number(worker_id),
      vehicle_id ? Number(vehicle_id) : null,
      work_date || getTodayISO(),
      title.trim() || 'Voice / Photo Assignment',
      voice_note_data,
      JSON.stringify(Array.isArray(images) ? images : []),
      'pending',
      nowTimestamp()
    );
  res.status(201).json(db.prepare('SELECT * FROM assigned_works WHERE id = ?').get(r.lastInsertRowid));
});

app.patch('/api/assigned-works/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assigned_works WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Assignment not found' });
  const { status } = req.body;
  db.prepare('UPDATE assigned_works SET status = ? WHERE id = ?').run(status ?? existing.status, id);
  res.json(db.prepare('SELECT * FROM assigned_works WHERE id = ?').get(id));
});

app.delete('/api/assigned-works/:id', (req, res) => {
  db.prepare('DELETE FROM assigned_works WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

app.patch('/api/workers/:id/shift', (req, res) => {
  const id = Number(req.params.id);
  const { shift_status, handover_notes, eod_submitted } = req.body;
  const worker = db.prepare('SELECT * FROM workers WHERE id = ?').get(id);
  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const today = getTodayISO();
  const ts = nowTimestamp();
  const newStatus = shift_status || worker.shift_status;
  const clockInTime = newStatus === 'clocked_in' && !worker.clock_in_time ? ts.slice(0, 16) : worker.clock_in_time;

  db.prepare('UPDATE workers SET shift_status = ?, clock_in_time = ? WHERE id = ?').run(newStatus, clockInTime, id);

  const existingShift = db.prepare('SELECT * FROM shifts WHERE worker_id = ? AND work_date = ?').get(id, today);
  if (!existingShift) {
    db.prepare('INSERT INTO shifts (worker_id, work_date, clock_in, clock_out, handover_notes, eod_submitted) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, today, ts.slice(0, 16), newStatus === 'clocked_out' ? ts.slice(0, 16) : null, handover_notes || '', eod_submitted ? 1 : 0);
  } else {
    db.prepare('UPDATE shifts SET clock_out = ?, handover_notes = ?, eod_submitted = ? WHERE id = ?')
      .run(
        newStatus === 'clocked_out' ? ts.slice(0, 16) : existingShift.clock_out,
        handover_notes !== undefined ? handover_notes : existingShift.handover_notes,
        eod_submitted !== undefined ? (eod_submitted ? 1 : 0) : existingShift.eod_submitted,
        existingShift.id
      );
  }

  res.json(db.prepare('SELECT * FROM workers WHERE id = ?').get(id));
});

// --- VEHICLES ---
app.post('/api/vehicles', (req, res) => {
  const { plate_number, model, owner_name, owner_phone, bay_number, priority = 'normal', notes = '' } = req.body;
  if (!plate_number || !model || !owner_name || !bay_number) {
    return res.status(400).json({ error: 'Plate number, model, owner name, and bay are required' });
  }
  const result = db
    .prepare(
      'INSERT INTO vehicles (plate_number, model, owner_name, owner_phone, bay_number, status, priority, check_in_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(plate_number.toUpperCase(), model, owner_name, owner_phone || 'N/A', bay_number, 'in_progress', priority, getTodayISO(), notes);
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(vehicle);
});

app.patch('/api/vehicles/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Vehicle not found' });

  const { status, bay_number, priority, notes } = req.body;
  db.prepare('UPDATE vehicles SET status = ?, bay_number = ?, priority = ?, notes = ? WHERE id = ?').run(
    status ?? existing.status,
    bay_number ?? existing.bay_number,
    priority ?? existing.priority,
    notes ?? existing.notes,
    id
  );
  res.json(db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id));
});

// --- WORK LOGS ---
app.post('/api/work-logs', (req, res) => {
  const {
    vehicle_id,
    worker_id,
    work_date,
    task_title,
    category,
    duration_mins = 30,
    status = 'completed',
    tools_used = '',
    notes = '',
    issue_flagged = 0,
    camera_bay = '',
    photo_data = '',
    voice_note_data = '',
  } = req.body;

  if (!vehicle_id || !worker_id || !task_title) {
    return res.status(400).json({ error: 'Vehicle, worker, and work description are required' });
  }

  const ts = nowTimestamp();
  const result = db
    .prepare(
      `INSERT INTO work_logs (vehicle_id, worker_id, work_date, task_title, category, duration_mins, status, tools_used, notes, issue_flagged, camera_bay, photo_data, voice_note_data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(vehicle_id),
      Number(worker_id),
      work_date || getTodayISO(),
      task_title,
      category || 'General Work',
      Number(durationMinsOrZero(duration_mins)),
      status,
      tools_used,
      notes,
      issue_flagged ? 1 : 0,
      camera_bay,
      photo_data,
      voice_note_data,
      ts
    );

  // Update camera last_event if bay matches
  if (camera_bay) {
    db.prepare('UPDATE cameras SET last_event = ?, updated_at = ? WHERE bay_number = ?').run(
      `Job logged: ${task_title}`,
      ts,
      camera_bay
    );
  }

  const log = db.prepare('SELECT * FROM work_logs WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(log);
});

app.patch('/api/work-logs/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM work_logs WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Work log not found' });

  const { status, duration_mins, notes, issue_flagged } = req.body;
  db.prepare('UPDATE work_logs SET status = ?, duration_mins = ?, notes = ?, issue_flagged = ? WHERE id = ?').run(
    status ?? existing.status,
    duration_mins !== undefined ? Number(duration_mins) : existing.duration_mins,
    notes ?? existing.notes,
    issue_flagged !== undefined ? (issue_flagged ? 1 : 0) : existing.issue_flagged,
    id
  );
  res.json(db.prepare('SELECT * FROM work_logs WHERE id = ?').get(id));
});

app.delete('/api/work-logs/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM work_logs WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// --- CAMERAS & BROADCASTS ---
app.post('/api/cameras', (req, res) => {
  const { name, bay_number, stream_url = '', stream_type = 'simulated', status = 'live', vehicle_id = null } = req.body;
  if (!name || !bay_number) return res.status(400).json({ error: 'Camera name and bay are required' });
  const result = db
    .prepare('INSERT INTO cameras (name, bay_number, stream_url, stream_type, status, vehicle_id, last_event, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(name, bay_number, stream_url, stream_type, status, vehicle_id ? Number(vehicle_id) : null, 'Stream configured', nowTimestamp());
  res.status(201).json(db.prepare('SELECT * FROM cameras WHERE id = ?').get(result.lastInsertRowid));
});

app.patch('/api/cameras/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM cameras WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Camera not found' });

  const { name, stream_url, stream_type, status, vehicle_id, last_event } = req.body;
  db.prepare(
    'UPDATE cameras SET name = ?, stream_url = ?, stream_type = ?, status = ?, vehicle_id = ?, last_event = ?, updated_at = ? WHERE id = ?'
  ).run(
    name ?? existing.name,
    stream_url !== undefined ? stream_url : existing.stream_url,
    stream_type ?? existing.stream_type,
    status ?? existing.status,
    vehicle_id !== undefined ? (vehicle_id ? Number(vehicle_id) : null) : existing.vehicle_id,
    last_event ?? existing.last_event,
    nowTimestamp(),
    id
  );
  res.json(db.prepare('SELECT * FROM cameras WHERE id = ?').get(id));
});

app.post('/api/broadcasts', (req, res) => {
  const { camera_id, vehicle_id = null, title, duration_secs = 180, video_url = '', notes = '', event_tags = '' } = req.body;
  if (!camera_id || !title) return res.status(400).json({ error: 'Camera and title are required' });
  const result = db
    .prepare(
      'INSERT INTO broadcasts (camera_id, vehicle_id, title, recorded_at, duration_secs, video_url, notes, event_tags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(Number(camera_id), vehicle_id ? Number(vehicle_id) : null, title, nowTimestamp().slice(0, 16), Number(duration_secs) || 180, video_url, notes, event_tags);
  res.status(201).json(db.prepare('SELECT * FROM broadcasts WHERE id = ?').get(result.lastInsertRowid));
});

app.delete('/api/broadcasts/:id', (req, res) => {
  db.prepare('DELETE FROM broadcasts WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- CALLS / COMMS ---
app.post('/api/calls', (req, res) => {
  const {
    direction = 'outbound',
    channel = 'phone',
    contact_name,
    contact_phone,
    contact_type = 'customer',
    vehicle_id = null,
    summary,
    outcome = 'Connected',
    follow_up_needed = 0,
  } = req.body;

  if (!contact_name || !contact_phone || !summary) {
    return res.status(400).json({ error: 'Contact name, phone, and summary are required' });
  }

  const result = db
    .prepare(
      `INSERT INTO call_logs (direction, channel, contact_name, contact_phone, contact_type, vehicle_id, summary, outcome, follow_up_needed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      direction,
      channel,
      contact_name,
      contact_phone,
      contact_type,
      vehicle_id ? Number(vehicle_id) : null,
      summary,
      outcome,
      follow_up_needed ? 1 : 0,
      nowTimestamp()
    );
  res.status(201).json(db.prepare('SELECT * FROM call_logs WHERE id = ?').get(result.lastInsertRowid));
});

app.patch('/api/calls/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM call_logs WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Call log not found' });
  const { follow_up_needed, outcome } = req.body;
  db.prepare('UPDATE call_logs SET follow_up_needed = ?, outcome = ? WHERE id = ?').run(
    follow_up_needed !== undefined ? (follow_up_needed ? 1 : 0) : existing.follow_up_needed,
    outcome ?? existing.outcome,
    id
  );
  res.json(db.prepare('SELECT * FROM call_logs WHERE id = ?').get(id));
});

// --- FINANCE & AUDIT ---
app.post('/api/finance', (req, res) => {
  const {
    tx_type,
    party_name,
    amount,
    tx_date,
    category,
    payment_method = 'Cash',
    vehicle_id = null,
    worker_id = null,
    description,
    receipt_ref = '',
    actor = 'Owner (Admin)',
  } = req.body;

  if (!tx_type || !party_name || !amount || !category || !description) {
    return res.status(400).json({ error: 'Type, party name, amount, category, and description are required' });
  }

  const ts = nowTimestamp();
  const numAmount = Number(amount);
  const result = db
    .prepare(
      `INSERT INTO finance_transactions (tx_type, party_name, amount, tx_date, category, payment_method, vehicle_id, worker_id, description, receipt_ref, audit_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
    )
    .run(
      tx_type,
      party_name,
      numAmount,
      tx_date || getTodayISO(),
      category,
      payment_method,
      vehicle_id ? Number(vehicle_id) : null,
      worker_id ? Number(worker_id) : null,
      description,
      receipt_ref,
      ts
    );

  const txId = result.lastInsertRowid;
  db.prepare('INSERT INTO finance_audit_trail (transaction_id, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?)').run(
    txId,
    'CREATED',
    actor,
    `Logged ${tx_type.toUpperCase()} of ₹${numAmount.toLocaleString('en-IN')} (${party_name}) — ${description}`,
    ts
  );

  res.status(201).json(db.prepare('SELECT * FROM finance_transactions WHERE id = ?').get(txId));
});

app.patch('/api/finance/:id/audit', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM finance_transactions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Transaction not found' });

  const { audit_status, audit_notes = '', audited_by = 'Owner (Admin)' } = req.body;
  if (!['pending', 'verified', 'flagged'].includes(audit_status)) {
    return res.status(400).json({ error: 'Invalid audit status' });
  }

  const ts = nowTimestamp();
  db.prepare(
    'UPDATE finance_transactions SET audit_status = ?, audit_notes = ?, audited_by = ?, audited_at = ? WHERE id = ?'
  ).run(audit_status, audit_notes, audited_by, ts, id);

  db.prepare('INSERT INTO finance_audit_trail (transaction_id, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    audit_status.toUpperCase(),
    audited_by,
    `Marked #${id} (${existing.party_name}, ₹${existing.amount}) as ${audit_status.toUpperCase()}${audit_notes ? `: ${audit_notes}` : ''}`,
    ts
  );

  res.json(db.prepare('SELECT * FROM finance_transactions WHERE id = ?').get(id));
});

app.delete('/api/finance/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM finance_transactions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Transaction not found' });

  db.prepare('DELETE FROM finance_transactions WHERE id = ?').run(id);
  db.prepare('INSERT INTO finance_audit_trail (transaction_id, action, actor, details, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    'DELETED',
    'Owner (Admin)',
    `Deleted ${existing.tx_type.toUpperCase()} #${id} (${existing.party_name}, ₹${existing.amount})`,
    nowTimestamp()
  );
  res.json({ deleted: true });
});

// --- CSV EXPORTS ---
app.get('/api/export/work-logs', (req, res) => {
  const date = req.query.date || getTodayISO();
  const rows = db
    .prepare(
      `SELECT wl.id, wl.work_date, v.bay_number, v.plate_number, v.model, v.owner_name,
              w.name AS worker_name, wl.category, wl.task_title, wl.duration_mins, wl.status,
              wl.tools_used, wl.issue_flagged, wl.notes, wl.created_at
       FROM work_logs wl
       JOIN vehicles v ON wl.vehicle_id = v.id
       JOIN workers w ON wl.worker_id = w.id
       WHERE wl.work_date = ?
       ORDER BY v.bay_number ASC, wl.created_at ASC`
    )
    .all(date);

  const headers = [
    'Log ID',
    'Date',
    'Bay',
    'Plate Number',
    'Vehicle Model',
    'Owner',
    'Worker',
    'Category',
    'Task Title',
    'Duration (mins)',
    'Status',
    'Tools Used',
    'Issue Flagged',
    'Notes',
    'Logged At',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.work_date,
        r.bay_number,
        r.plate_number,
        r.model,
        r.owner_name,
        r.worker_name,
        r.category,
        r.task_title,
        r.duration_mins,
        r.status,
        r.tools_used,
        r.issue_flagged ? 'YES' : 'NO',
        r.notes,
        r.created_at,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="workshop-jobs-${date}.csv"`);
  res.send(lines.join('\n'));
});

app.get('/api/export/finance', (req, res) => {
  const rows = db
    .prepare(
      `SELECT ft.*, v.plate_number, w.name AS worker_name
       FROM finance_transactions ft
       LEFT JOIN vehicles v ON ft.vehicle_id = v.id
       LEFT JOIN workers w ON ft.worker_id = w.id
       ORDER BY ft.tx_date DESC, ft.id DESC`
    )
    .all();

  const headers = [
    'Tx ID',
    'Date',
    'Type',
    'Party / Person',
    'Amount',
    'Category',
    'Payment Method',
    'Vehicle Plate',
    'Worker',
    'Receipt Ref',
    'Description',
    'Audit Status',
    'Audited By',
    'Audit Notes',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.tx_date,
        r.tx_type.toUpperCase(),
        r.party_name,
        r.amount,
        r.category,
        r.payment_method,
        r.plate_number || '',
        r.worker_name || '',
        r.receipt_ref,
        r.description,
        r.audit_status.toUpperCase(),
        r.audited_by,
        r.audit_notes,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="workshop-finance-audit-${getTodayISO()}.csv"`);
  res.send(lines.join('\n'));
});

// Serve built frontend in production if dist exists
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`ZYRON Workshop OS API running on http://localhost:${PORT}`);
});
