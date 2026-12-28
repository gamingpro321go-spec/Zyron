import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable');
  }
  return createClient(url, key);
}

function getTodayISO() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function nowTimestamp() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date());
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    today: getTodayISO(),
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)),
  });
});

app.get('/api/bootstrap', async (req, res) => {
  try {
    const supabase = getSupabase();
    const date = req.query.date || getTodayISO();

    const [
      { data: workers = [] },
      { data: vehicles = [] },
      { data: rawLogs = [] },
      { data: shifts = [] },
      { data: rawCameras = [] },
      { data: rawBroadcasts = [] },
      { data: rawCalls = [] },
      { data: rawFinance = [] },
      { data: auditTrail = [] },
      { data: rawPayouts = [] },
      { data: rawRoster = [] },
      { data: workstationAssets = [] },
      { data: rawWarranties = [] },
      { data: rawAssigned = [] },
      { data: rawSettings = [] },
    ] = await Promise.all([
      supabase.from('workers').select('*').order('id'),
      supabase.from('vehicles').select('*').order('bay_number'),
      supabase.from('work_logs').select('*').eq('work_date', date).order('id', { ascending: false }),
      supabase.from('shifts').select('*').eq('work_date', date).order('id', { ascending: false }),
      supabase.from('cameras').select('*').order('bay_number'),
      supabase.from('broadcasts').select('*').order('id', { ascending: false }),
      supabase.from('call_logs').select('*').order('id', { ascending: false }),
      supabase.from('finance_transactions').select('*').order('tx_date', { ascending: false }).order('id', { ascending: false }),
      supabase.from('finance_audit_trail').select('*').order('id', { ascending: false }).limit(100),
      supabase.from('worker_payouts').select('*').order('id', { ascending: false }),
      supabase.from('worker_roster').select('*').order('id'),
      supabase.from('workstation_assets').select('*').order('bay_number'),
      supabase.from('service_warranties').select('*').order('id', { ascending: false }),
      supabase.from('assigned_works').select('*').eq('work_date', date).order('id', { ascending: false }),
      supabase.from('app_settings').select('*').eq('id', 1),
    ]);

    const wMap = Object.fromEntries(workers.map((w) => [w.id, w]));
    const vMap = Object.fromEntries(vehicles.map((v) => [v.id, v]));
    const cMap = Object.fromEntries(rawCameras.map((c) => [c.id, c]));

    const workLogs = rawLogs.map((l) => ({
      ...l,
      plate_number: vMap[l.vehicle_id]?.plate_number || '',
      vehicle_model: vMap[l.vehicle_id]?.model || '',
      bay_number: vMap[l.vehicle_id]?.bay_number || '',
      vehicle_owner: vMap[l.vehicle_id]?.owner_name || '',
      worker_name: wMap[l.worker_id]?.name || '',
      worker_role: wMap[l.worker_id]?.role || '',
    }));

    const cameras = rawCameras.map((c) => ({
      ...c,
      plate_number: vMap[c.vehicle_id]?.plate_number || '',
      vehicle_model: vMap[c.vehicle_id]?.model || '',
    }));

    const broadcasts = rawBroadcasts.map((b) => ({
      ...b,
      camera_name: cMap[b.camera_id]?.name || '',
      bay_number: cMap[b.camera_id]?.bay_number || '',
      plate_number: vMap[b.vehicle_id]?.plate_number || '',
    }));

    const callLogs = rawCalls.map((c) => ({
      ...c,
      plate_number: vMap[c.vehicle_id]?.plate_number || '',
    }));

    const financeTransactions = rawFinance.map((f) => ({
      ...f,
      plate_number: vMap[f.vehicle_id]?.plate_number || '',
      worker_name: wMap[f.worker_id]?.name || '',
    }));

    const workerPayouts = rawPayouts.map((p) => ({
      ...p,
      worker_name: wMap[p.worker_id]?.name || '',
      worker_role: wMap[p.worker_id]?.role || '',
    }));

    const workerRoster = rawRoster.map((r) => ({
      ...r,
      worker_name: wMap[r.worker_id]?.name || '',
      worker_role: wMap[r.worker_id]?.role || '',
      shift_status: wMap[r.worker_id]?.shift_status || 'clocked_out',
    }));

    const serviceWarranties = rawWarranties.map((sw) => ({
      ...sw,
      plate_number: vMap[sw.vehicle_id]?.plate_number || '',
      vehicle_model: vMap[sw.vehicle_id]?.model || '',
      owner_name: vMap[sw.vehicle_id]?.owner_name || '',
    }));

    const assignedWorks = rawAssigned.map((aw) => ({
      ...aw,
      worker_name: wMap[aw.worker_id]?.name || '',
      plate_number: vMap[aw.vehicle_id]?.plate_number || '',
      vehicle_model: vMap[aw.vehicle_id]?.model || '',
      bay_number: vMap[aw.vehicle_id]?.bay_number || '',
      images: (() => {
        try {
          return JSON.parse(aw.images_json || '[]');
        } catch {
          return [];
        }
      })(),
    }));

    const appSettings = rawSettings?.[0] || {
      id: 1,
      alarm_enabled: 1,
      alarm_time: '19:00',
      alarm_window_start: '18:00',
      alarm_snooze_mins: 15,
      alarm_sound_data: '',
    };

    res.json({
      today: getTodayISO(),
      selectedDate: date,
      workers,
      vehicles,
      workLogs,
      vehicleStats: [],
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
      appSettings,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Workers
app.post('/api/workers', async (req, res) => {
  const supabase = getSupabase();
  const { name, role, phone, pin = '1234', daily_target = 6, avatar_color = 'amber' } = req.body;
  const { data, error } = await supabase
    .from('workers')
    .insert({ name, role, phone, pin, daily_target: Number(daily_target) || 6, avatar_color })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  await supabase.from('worker_roster').insert({ worker_id: data.id });
  res.status(201).json(data);
});

app.patch('/api/workers/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('workers').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.delete('/api/workers/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('workers').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

app.patch('/api/workers/:id/shift', async (req, res) => {
  const supabase = getSupabase();
  const id = Number(req.params.id);
  const { shift_status, handover_notes, eod_submitted } = req.body;
  const ts = nowTimestamp();
  const { data: w } = await supabase.from('workers').select('*').eq('id', id).single();
  if (!w) return res.status(404).json({ error: 'Worker not found' });
  const clockIn = shift_status === 'clocked_in' && !w.clock_in_time ? ts.slice(0, 16) : w.clock_in_time;
  const { data } = await supabase.from('workers').update({ shift_status, clock_in_time: clockIn }).eq('id', id).select().single();
  if (handover_notes !== undefined || eod_submitted !== undefined) {
    await supabase.from('shifts').insert({
      worker_id: id,
      work_date: getTodayISO(),
      clock_in: clockIn,
      handover_notes: handover_notes || '',
      eod_submitted: eod_submitted ? 1 : 0,
    });
  }
  res.json(data);
});

// Vehicles
app.post('/api/vehicles', async (req, res) => {
  const supabase = getSupabase();
  const { plate_number, model, owner_name, owner_phone = 'N/A', bay_number, priority = 'normal', notes = '' } = req.body;
  const { data, error } = await supabase
    .from('vehicles')
    .insert({ plate_number: plate_number.toUpperCase(), model, owner_name, owner_phone, bay_number, priority, check_in_date: getTodayISO(), notes })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/vehicles/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('vehicles').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.delete('/api/vehicles/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('vehicles').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

app.post('/api/admin/clear-all', async (req, res) => {
  if (req.body?.pin !== '0000') return res.status(403).json({ error: 'Unauthorized' });
  const supabase = getSupabase();
  const tables = [
    'assigned_works',
    'service_warranties',
    'workstation_assets',
    'worker_roster',
    'worker_payouts',
    'finance_audit_trail',
    'finance_transactions',
    'call_logs',
    'broadcasts',
    'cameras',
    'shifts',
    'work_logs',
    'vehicles',
    'workers',
  ];
  for (const t of tables) {
    await supabase.from(t).delete().gt('id', 0);
  }
  res.json({ cleared: true });
});

// Work Logs
app.post('/api/work-logs', async (req, res) => {
  const supabase = getSupabase();
  const b = req.body;
  const { data, error } = await supabase
    .from('work_logs')
    .insert({
      vehicle_id: Number(b.vehicle_id),
      worker_id: Number(b.worker_id),
      work_date: b.work_date || getTodayISO(),
      task_title: b.task_title,
      category: b.category || 'Daily Update',
      duration_mins: Number(b.duration_mins) || 0,
      status: b.status || 'completed',
      tools_used: b.tools_used || '',
      notes: b.notes || '',
      issue_flagged: b.issue_flagged ? 1 : 0,
      camera_bay: b.camera_bay || '',
      photo_data: b.photo_data || '',
      voice_note_data: b.voice_note_data || '',
      created_at: nowTimestamp(),
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/work-logs/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('work_logs').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.delete('/api/work-logs/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('work_logs').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

// Cameras & Broadcasts & Calls
app.post('/api/cameras', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('cameras').insert({ ...req.body, vehicle_id: req.body.vehicle_id ? Number(req.body.vehicle_id) : null }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/cameras/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('cameras').update({ ...req.body, vehicle_id: req.body.vehicle_id ? Number(req.body.vehicle_id) : null }).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.post('/api/broadcasts', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('broadcasts').insert({ ...req.body, camera_id: Number(req.body.camera_id), vehicle_id: req.body.vehicle_id ? Number(req.body.vehicle_id) : null, recorded_at: nowTimestamp().slice(0, 16) }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.delete('/api/broadcasts/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('broadcasts').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

app.post('/api/calls', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('call_logs').insert({ ...req.body, vehicle_id: req.body.vehicle_id ? Number(req.body.vehicle_id) : null, follow_up_needed: req.body.follow_up_needed ? 1 : 0, created_at: nowTimestamp() }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/calls/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('call_logs').update({ ...req.body, follow_up_needed: req.body.follow_up_needed ? 1 : 0 }).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// Finance & Audit
app.post('/api/finance', async (req, res) => {
  const supabase = getSupabase();
  const b = req.body;
  const ts = nowTimestamp();
  const { data, error } = await supabase
    .from('finance_transactions')
    .insert({
      tx_type: b.tx_type,
      party_name: b.party_name,
      amount: Number(b.amount),
      tx_date: b.tx_date || getTodayISO(),
      category: b.category,
      payment_method: b.payment_method || 'Cash',
      vehicle_id: b.vehicle_id ? Number(b.vehicle_id) : null,
      worker_id: b.worker_id ? Number(b.worker_id) : null,
      description: b.description,
      receipt_ref: b.receipt_ref || '',
      audit_status: 'pending',
      created_at: ts,
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  await supabase.from('finance_audit_trail').insert({
    transaction_id: data.id,
    action: 'CREATED',
    actor: b.actor || 'Owner (Admin)',
    details: `Logged ${b.tx_type.toUpperCase()} ₹${b.amount} (${b.party_name})`,
    created_at: ts,
  });
  res.status(201).json(data);
});

app.patch('/api/finance/:id/audit', async (req, res) => {
  const supabase = getSupabase();
  const id = Number(req.params.id);
  const ts = nowTimestamp();
  const { audit_status, audit_notes = '', audited_by = 'Owner (Admin)' } = req.body;
  const { data, error } = await supabase
    .from('finance_transactions')
    .update({ audit_status, audit_notes, audited_by, audited_at: ts })
    .eq('id', id)
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  await supabase.from('finance_audit_trail').insert({
    transaction_id: id,
    action: audit_status.toUpperCase(),
    actor: audited_by,
    details: `Marked #${id} as ${audit_status.toUpperCase()}${audit_notes ? `: ${audit_notes}` : ''}`,
    created_at: ts,
  });
  res.json(data);
});

app.delete('/api/finance/:id', async (req, res) => {
  const supabase = getSupabase();
  const id = Number(req.params.id);
  await supabase.from('finance_transactions').delete().eq('id', id);
  await supabase.from('finance_audit_trail').insert({
    transaction_id: id,
    action: 'DELETED',
    actor: 'Owner (Admin)',
    details: `Deleted transaction #${id}`,
    created_at: nowTimestamp(),
  });
  res.json({ deleted: true });
});

// Manage: Payouts, Roster, Assets, Warranties, Assigned Works
app.post('/api/worker-payouts', async (req, res) => {
  const supabase = getSupabase();
  const { worker_id, payout_type, amount, payout_date, notes = '' } = req.body;
  const ts = nowTimestamp();
  const { data: worker } = await supabase.from('workers').select('*').eq('id', Number(worker_id)).single();
  const { data, error } = await supabase.from('worker_payouts').insert({ worker_id: Number(worker_id), payout_type, amount: Number(amount), payout_date: payout_date || getTodayISO(), notes, created_at: ts }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  await supabase.from('finance_transactions').insert({
    tx_type: 'expense',
    party_name: worker?.name || 'Worker',
    amount: Number(amount),
    tx_date: payout_date || getTodayISO(),
    category: 'Wages / Payout',
    payment_method: 'Cash',
    worker_id: Number(worker_id),
    description: `${payout_type.toUpperCase()} — ${notes}`,
    audit_status: 'verified',
    created_at: ts,
  });
  res.status(201).json(data);
});

app.patch('/api/roster/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('worker_roster').update({ ...req.body, is_off: req.body.is_off !== undefined ? (req.body.is_off ? 1 : 0) : undefined }).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.post('/api/assets', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('workstation_assets').insert({ ...req.body, last_serviced: req.body.last_serviced || getTodayISO() }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/assets/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('workstation_assets').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.delete('/api/assets/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('workstation_assets').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

app.post('/api/warranties', async (req, res) => {
  const supabase = getSupabase();
  const { vehicle_id, package_name, warranty_months = 6, notes = '' } = req.body;
  const dt = new Date();
  dt.setMonth(dt.getMonth() + Number(warranty_months));
  const ticket = `ZYR-${Math.floor(1000 + Math.random() * 9000)}`;
  const { data, error } = await supabase.from('service_warranties').insert({ vehicle_id: Number(vehicle_id), ticket_number: ticket, package_name, warranty_months: Number(warranty_months), valid_until: dt.toISOString().slice(0, 10), status: 'Active', notes }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/warranties/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('service_warranties').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.post('/api/assigned-works', async (req, res) => {
  const supabase = getSupabase();
  const { worker_id, vehicle_id = null, work_date, title = '', voice_note_data = '', images = [] } = req.body;
  const { data, error } = await supabase
    .from('assigned_works')
    .insert({
      worker_id: Number(worker_id),
      vehicle_id: vehicle_id ? Number(vehicle_id) : null,
      work_date: work_date || getTodayISO(),
      title: title.trim() || 'Voice / Photo Assignment',
      voice_note_data,
      images_json: JSON.stringify(Array.isArray(images) ? images : []),
      status: 'pending',
      created_at: nowTimestamp(),
    })
    .select()
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.patch('/api/assigned-works/:id', async (req, res) => {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('assigned_works').update(req.body).eq('id', Number(req.params.id)).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

app.delete('/api/assigned-works/:id', async (req, res) => {
  const supabase = getSupabase();
  await supabase.from('assigned_works').delete().eq('id', Number(req.params.id));
  res.json({ deleted: true });
});

app.get('/api/export/work-logs', async (req, res) => {
  const supabase = getSupabase();
  const date = req.query.date || getTodayISO();
  const { data: logs = [] } = await supabase.from('work_logs').select('*').eq('work_date', date);
  const lines = ['ID,Date,Task,Status,Notes,Created'];
  for (const r of logs) {
    lines.push([r.id, r.work_date, r.task_title, r.status, r.notes, r.created_at].map(csvEscape).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="zyron-jobs-${date}.csv"`);
  res.send(lines.join('\n'));
});

app.get('/api/export/finance', async (req, res) => {
  const supabase = getSupabase();
  const { data: rows = [] } = await supabase.from('finance_transactions').select('*').order('tx_date', { ascending: false });
  const lines = ['ID,Date,Type,Party,Amount,Category,Method,AuditStatus,Description'];
  for (const r of rows) {
    lines.push([r.id, r.tx_date, r.tx_type, r.party_name, r.amount, r.category, r.payment_method, r.audit_status, r.description].map(csvEscape).join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="zyron-finance-${getTodayISO()}.csv"`);
  res.send(lines.join('\n'));
});

app.patch('/api/settings', async (req, res) => {
  const supabase = getSupabase();
  const payload = {
    id: 1,
    alarm_enabled: req.body.alarm_enabled !== undefined ? (req.body.alarm_enabled ? 1 : 0) : 1,
    alarm_time: req.body.alarm_time || '19:00',
    alarm_window_start: req.body.alarm_window_start || '18:00',
    alarm_snooze_mins: Number(req.body.alarm_snooze_mins) || 15,
    alarm_sound_data: req.body.alarm_sound_data !== undefined ? req.body.alarm_sound_data : '',
  };
  const { data, error } = await supabase.from('app_settings').upsert(payload).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

export default app;
