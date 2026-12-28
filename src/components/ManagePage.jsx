import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  IndianRupee,
  CalendarClock,
  ShieldCheck,
  Wrench,
  Ticket,
  Trash2,
  Plus,
  Award,
  CheckCircle2,
  AlertTriangle,
  Fingerprint,
  BellRing,
  Volume2,
  Square,
  Upload,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { playAlarmSound, stopAlarmSound } from '../alarmSound';

const SECTIONS = [
  { id: 'staff', labelKey: 'sec_staff', icon: Users },
  { id: 'pay', labelKey: 'sec_pay', icon: IndianRupee },
  { id: 'roster', labelKey: 'sec_roster', icon: CalendarClock },
  { id: 'warranties', labelKey: 'sec_warranties', icon: ShieldCheck },
];

export default function ManagePage({ data, onRefresh, notify }) {
  const { t } = useI18n();
  const {
    workers = [],
    vehicles = [],
    workerPayouts = [],
    workerRoster = [],
    workstationAssets = [],
    serviceWarranties = [],
    assignedWorks = [],
    appSettings = {},
    selectedDate,
  } = data;

  const [section, setSection] = useState('staff');
  const [quickAssignWorkerId, setQuickAssignWorkerId] = useState(null);
  const [quickAssignTitle, setQuickAssignTitle] = useState('');
  const [quickAssignVehicleId, setQuickAssignVehicleId] = useState('');
  const [alarmForm, setAlarmForm] = useState({
    alarm_enabled: appSettings.alarm_enabled !== 0,
    alarm_time: appSettings.alarm_time || '19:00',
    alarm_window_start: appSettings.alarm_window_start || '18:00',
    alarm_snooze_mins: appSettings.alarm_snooze_mins || 15,
    alarm_sound_data: appSettings.alarm_sound_data || '',
  });
  const [testingSound, setTestingSound] = useState(false);

  async function handleSoundUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      notify('Please choose an audio file under 2 MB', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAlarmForm((prev) => ({ ...prev, alarm_sound_data: reader.result }));
      notify('Custom alarm sound loaded — tap Save Settings', 'success');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleSaveAlarmSettings(e) {
    e.preventDefault();
    try {
      await api.updateSettings(alarmForm);
      notify('Daily Worker Alarm settings saved!', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }
  const [adminBioEnabled, setAdminBioEnabled] = useState(
    () => localStorage.getItem('zyron_admin_bio') !== '0'
  );

  function toggleAdminBio() {
    const next = !adminBioEnabled;
    setAdminBioEnabled(next);
    localStorage.setItem('zyron_admin_bio', next ? '1' : '0');
    notify(next ? 'Admin Fingerprint Login enabled' : 'Admin Fingerprint Login disabled', 'success');
  }

  // Add Worker State
  const [newWorker, setNewWorker] = useState({
    name: '',
    role: '',
    phone: '',
    pin: '',
    daily_target: 6,
  });

  // Payout State
  const [payoutForm, setPayoutForm] = useState({
    worker_id: workers[0]?.id || 1,
    payout_type: 'advance',
    amount: '',
    payout_date: selectedDate,
    notes: '',
  });

  // Workstation Asset State
  const [assetForm, setAssetForm] = useState({
    name: '',
    bay_number: 'Bay 1',
    condition: 'Operational',
    warranty_expiry: '',
    notes: '',
  });

  // Customer Warranty Ticket State
  const [warrantyForm, setWarrantyForm] = useState({
    vehicle_id: vehicles[0]?.id || 1,
    package_name: '',
    warranty_months: 6,
    notes: '',
  });

  const payoutTotals = useMemo(() => {
    let adv = 0;
    let bon = 0;
    let sal = 0;
    for (const p of workerPayouts) {
      if (p.payout_type === 'advance') adv += p.amount;
      else if (p.payout_type === 'bonus') bon += p.amount;
      else sal += p.amount;
    }
    return { adv, bon, sal };
  }, [workerPayouts]);

  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

  async function handleAddWorker(e) {
    e.preventDefault();
    try {
      await api.createWorker({
        ...newWorker,
        pin: newWorker.pin || '1234',
      });
      setNewWorker({ name: '', role: '', phone: '', pin: '', daily_target: 6 });
      notify('New worker added to Zyron', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAttendanceChange(workerId, shiftStatus) {
    await api.updateWorker(workerId, { shift_status: shiftStatus });
    notify(`Attendance updated to ${shiftStatus.replace('_', ' ')}`, 'success');
    await onRefresh();
  }

  async function handleDeleteWorker(id, name) {
    await api.deleteWorker(id);
    notify(`Removed ${name}`, 'success');
    await onRefresh();
  }

  async function handleCreatePayout(e) {
    e.preventDefault();
    try {
      await api.createWorkerPayout(payoutForm);
      setPayoutForm({ ...payoutForm, amount: '', notes: '' });
      notify('Payout recorded & synced to Finance', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleUpdateRoster(rosterId, patch) {
    await api.updateRoster(rosterId, patch);
    notify('Roster updated', 'success');
    await onRefresh();
  }

  async function handleAddAsset(e) {
    e.preventDefault();
    try {
      await api.createAsset(assetForm);
      setAssetForm({ name: '', bay_number: 'Bay 1', condition: 'Operational', warranty_expiry: '', notes: '' });
      notify('Workstation equipment added', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAssetCondition(id, condition) {
    await api.updateAsset(id, { condition });
    notify(`Equipment marked ${condition}`, 'success');
    await onRefresh();
  }

  async function handleDeleteAsset(id) {
    await api.deleteAsset(id);
    notify('Equipment removed', 'success');
    await onRefresh();
  }

  async function handleAddWarranty(e) {
    e.preventDefault();
    try {
      await api.createWarranty(warrantyForm);
      setWarrantyForm({ ...warrantyForm, package_name: '', notes: '' });
      notify('Service warranty ticket issued', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleWarrantyStatus(id, status) {
    await api.updateWarranty(id, { status });
    notify(`Warranty marked ${status}`, 'success');
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation Pills */}
      <div className="apple-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{t('manage_workshop')}</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            {t('manage_sub')}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleAdminBio}
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
            adminBioEnabled
              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
              : 'bg-[#F5F5F7] text-slate-600'
          }`}
        >
          <Fingerprint className="h-4 w-4 shrink-0" />
          {t('fp_login')}: {adminBioEnabled ? 'ON' : 'OFF'}
        </button>
        <div className="flex flex-wrap gap-1.5 rounded-2xl sm:rounded-full bg-[#F5F5F7] p-1 w-full sm:w-auto">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  active ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {t(s.labelKey)}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: STAFF & ATTENDANCE */}
      {section === 'staff' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddWorker} className="lg:col-span-4 apple-card rounded-3xl p-5 space-y-3.5 h-fit">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <UserPlus className="h-4 w-4 text-blue-600" /> Add New Worker
            </h3>
            <input
              type="text"
              placeholder="Full Name *"
              value={newWorker.name}
              onChange={(e) => setNewWorker({ ...newWorker, name: e.target.value })}
              className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900"
              required
            />
            <input
              type="text"
              placeholder="Role (e.g. Interior Detailer) *"
              value={newWorker.role}
              onChange={(e) => setNewWorker({ ...newWorker, role: e.target.value })}
              className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900"
              required
            />
            <input
              type="text"
              placeholder="Phone Number *"
              value={newWorker.phone}
              onChange={(e) => setNewWorker({ ...newWorker, phone: e.target.value })}
              className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900"
              required
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={4}
                placeholder="4-Digit PIN (1234)"
                value={newWorker.pin}
                onChange={(e) => setNewWorker({ ...newWorker, pin: e.target.value })}
                className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-mono text-slate-900"
              />
              <input
                type="number"
                min="1"
                placeholder="Daily Target"
                value={newWorker.daily_target}
                onChange={(e) => setNewWorker({ ...newWorker, daily_target: e.target.value })}
                className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-xs text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Add Worker
            </button>
          </form>

          <div className="lg:col-span-8 apple-card rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Live Attendance & Staff ({workers.length})
            </h3>
            <div className="space-y-2.5">
              {workers.map((w) => (
                <div
                  key={w.id}
                  className="flex flex-col gap-3 rounded-2xl bg-[#F5F5F7] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{w.name}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        PIN: {w.pin}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {w.role} • {w.phone} • Target: {w.daily_target}/day
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={w.shift_status}
                      onChange={(e) => handleAttendanceChange(w.id, e.target.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold focus:outline-none ${
                        w.shift_status === 'clocked_in'
                          ? 'bg-emerald-100 text-emerald-700'
                          : w.shift_status === 'on_break'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-white text-slate-700'
                      }`}
                    >
                      <option value="clocked_in">Present (Clocked In)</option>
                      <option value="on_break">On Break</option>
                      <option value="clocked_out">Clocked Out / Absent</option>
                    </select>
                    <button
                      onClick={() => handleDeleteWorker(w.id, w.name)}
                      className="rounded-full bg-white p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          </div>

          {/* Daily Worker Submission Alarm (Bottom of Staff & Attendance) */}
          <form onSubmit={handleSaveAlarmSettings} className="apple-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                  <BellRing className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Daily Worker Submission Alarm</h3>
                  <p className="text-xs text-slate-500">
                    Set your custom window & alarm time. Rings on Worker phones if not submitted in time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlarmForm((p) => ({ ...p, alarm_enabled: !p.alarm_enabled }))}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  alarmForm.alarm_enabled
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                Alarm: {alarmForm.alarm_enabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Window Start</label>
                <input
                  type="time"
                  value={alarmForm.alarm_window_start}
                  onChange={(e) => setAlarmForm({ ...alarmForm, alarm_window_start: e.target.value })}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Alarm Time</label>
                <input
                  type="time"
                  value={alarmForm.alarm_time}
                  onChange={(e) => setAlarmForm({ ...alarmForm, alarm_time: e.target.value })}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Snooze (Mins)</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={alarmForm.alarm_snooze_mins}
                  onChange={(e) => setAlarmForm({ ...alarmForm, alarm_snooze_mins: e.target.value })}
                  className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-500">Alarm Sound</label>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/70">
                  <Upload className="h-3.5 w-3.5 text-blue-600" />
                  {alarmForm.alarm_sound_data ? 'Custom Sound ✓' : 'Upload Audio'}
                  <input type="file" accept="audio/*" onChange={handleSoundUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (testingSound) {
                    stopAlarmSound();
                    setTestingSound(false);
                  } else {
                    playAlarmSound(alarmForm.alarm_sound_data);
                    setTestingSound(true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ${
                  testingSound ? 'bg-rose-600 text-white' : 'bg-[#F5F5F7] text-slate-800'
                }`}
              >
                {testingSound ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {testingSound ? 'Stop Sound' : 'Test Alarm Sound'}
              </button>

              {alarmForm.alarm_sound_data && (
                <button
                  type="button"
                  onClick={() => setAlarmForm({ ...alarmForm, alarm_sound_data: '' })}
                  className="rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-medium text-slate-600"
                >
                  Use Default Siren
                </button>
              )}

              <button
                type="submit"
                className="ml-auto rounded-full bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Alarm Settings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION 2: WORKER FINANCES (ADVANCES, BONUSES, SALARY) */}
      {section === 'pay' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="apple-card rounded-3xl p-4">
              <div className="text-xs font-medium text-slate-500">Advances Given</div>
              <div className="mt-1 text-2xl font-bold text-amber-600">{fmt(payoutTotals.adv)}</div>
            </div>
            <div className="apple-card rounded-3xl p-4">
              <div className="text-xs font-medium text-slate-500">Bonuses Awarded</div>
              <div className="mt-1 text-2xl font-bold text-emerald-600">{fmt(payoutTotals.bon)}</div>
            </div>
            <div className="apple-card rounded-3xl p-4">
              <div className="text-xs font-medium text-slate-500">Salaries Paid</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{fmt(payoutTotals.sal)}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={handleCreatePayout} className="lg:col-span-4 apple-card rounded-3xl p-5 space-y-3.5 h-fit">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Award className="h-4 w-4 text-blue-600" /> Record Advance / Bonus / Salary
              </h3>
              <select
                value={payoutForm.worker_id}
                onChange={(e) => setPayoutForm({ ...payoutForm, worker_id: e.target.value })}
                className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900"
              >
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-1.5">
                {['advance', 'bonus', 'salary'].map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setPayoutForm({ ...payoutForm, payout_type: t })}
                    className={`rounded-2xl py-2 text-xs font-semibold capitalize ${
                      payoutForm.payout_type === t
                        ? 'bg-slate-900 text-white'
                        : 'bg-[#F5F5F7] text-slate-700'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  placeholder="Amount (₹) *"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                  className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                  required
                />
                <input
                  type="date"
                  value={payoutForm.payout_date}
                  onChange={(e) => setPayoutForm({ ...payoutForm, payout_date: e.target.value })}
                  className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3 py-2.5 text-xs text-slate-900"
                />
              </div>
              <input
                type="text"
                placeholder="Reason / Note"
                value={payoutForm.notes}
                onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-xs text-slate-900"
              />
              <button type="submit" className="w-full rounded-2xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700">
                Save & Sync to Finance
              </button>
            </form>

            <div className="lg:col-span-8 apple-card rounded-3xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-900">Worker Payout History ({workerPayouts.length})</h3>
              {workerPayouts.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                          p.payout_type === 'bonus'
                            ? 'bg-emerald-100 text-emerald-700'
                            : p.payout_type === 'advance'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {p.payout_type}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{p.worker_name}</span>
                      <span className="text-xs text-slate-400">• {p.payout_date}</span>
                    </div>
                    {p.notes && <div className="mt-1 text-xs text-slate-500">{p.notes}</div>}
                  </div>
                  <div className="text-base font-bold text-slate-900">{fmt(p.amount)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: ROSTER & INWARD ASSIGN WORK (No time/bay clutter) */}
      {section === 'roster' && (
        <div className="apple-card rounded-3xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Roster & Inward Work Assignment</h3>
            <p className="text-xs text-slate-500">Toggle duty status or assign work directly for {selectedDate}.</p>
          </div>
          <div className="space-y-3">
            {workerRoster.map((r) => {
              const count = assignedWorks.filter((a) => a.worker_id === r.worker_id && a.status !== 'completed').length;
              const isAssigning = quickAssignWorkerId === r.worker_id;
              return (
                <div key={r.id} className="rounded-2xl bg-[#F5F5F7] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{r.worker_name}</div>
                      <div className="text-xs text-slate-500">
                        {r.worker_role} {count > 0 ? `• ${count} assigned` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleUpdateRoster(r.id, { is_off: !r.is_off })}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          r.is_off ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {r.is_off ? 'Day Off' : 'On Duty'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAssignWorkerId(isAssigning ? null : r.worker_id);
                          setQuickAssignTitle('');
                          setQuickAssignVehicleId('');
                        }}
                        className="rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        {isAssigning ? 'Close' : '+ Assign Work'}
                      </button>
                    </div>
                  </div>

                  {isAssigning && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!quickAssignTitle.trim()) return;
                        await api.createAssignedWork({
                          worker_id: r.worker_id,
                          vehicle_id: quickAssignVehicleId || null,
                          work_date: selectedDate,
                          title: quickAssignTitle.trim(),
                        });
                        setQuickAssignTitle('');
                        setQuickAssignVehicleId('');
                        setQuickAssignWorkerId(null);
                        notify(`Work assigned to ${r.worker_name}`, 'success');
                        await onRefresh();
                      }}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-3 border-t border-black/[0.06] pt-3"
                    >
                      <select
                        value={quickAssignVehicleId}
                        onChange={(e) => setQuickAssignVehicleId(e.target.value)}
                        className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                      >
                        <option value="">General / Any Vehicle</option>
                        {vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.bay_number} — {v.plate_number}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Work instruction *"
                        value={quickAssignTitle}
                        onChange={(e) => setQuickAssignTitle(e.target.value)}
                        className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                        required
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
                      >
                        Send to {r.worker_name.split(' ')[0]}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 4: WORKSTATION ASSETS & WARRANTIES */}
      {section === 'warranties' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Workstation Equipment & Tool Warranties */}
          <div className="apple-card rounded-3xl p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Wrench className="h-4 w-4 text-blue-600" /> Workstation Equipment & Warranties
            </h3>
            <form onSubmit={handleAddAsset} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Machine / Tool Name *"
                  value={assetForm.name}
                  onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                  className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                  required
                />
                <select
                  value={assetForm.bay_number}
                  onChange={(e) => setAssetForm({ ...assetForm, bay_number: e.target.value })}
                  className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {['Bay 1', 'Bay 2', 'Bay 3', 'Bay 4', 'Bay 5', 'Tool Room'].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  title="Warranty Expiry"
                  value={assetForm.warranty_expiry}
                  onChange={(e) => setAssetForm({ ...assetForm, warranty_expiry: e.target.value })}
                  className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                />
                <button type="submit" className="rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white">
                  Add Equipment
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {workstationAssets.map((a) => (
                <div key={a.id} className="flex items-start justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {a.bay_number}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{a.name}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Warranty until: {a.warranty_expiry || 'N/A'} • Serviced: {a.last_serviced}
                    </div>
                    {a.notes && <div className="mt-0.5 text-[11px] text-slate-400">{a.notes}</div>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={a.condition}
                      onChange={(e) => handleAssetCondition(a.id, e.target.value)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                        a.condition === 'Operational'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      <option value="Operational">Operational</option>
                      <option value="Needs Service">Needs Service</option>
                      <option value="Out of Order">Out of Order</option>
                    </select>
                    <button onClick={() => handleDeleteAsset(a.id)} className="p-1 text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Customer Service Warranties & Tickets */}
          <div className="apple-card rounded-3xl p-5 space-y-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Ticket className="h-4 w-4 text-emerald-600" /> Customer Service Warranties & Tickets
            </h3>
            <form onSubmit={handleAddWarranty} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={warrantyForm.vehicle_id}
                  onChange={(e) => setWarrantyForm({ ...warrantyForm, vehicle_id: e.target.value })}
                  className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_number} — {v.model}</option>
                  ))}
                </select>
                <select
                  value={warrantyForm.warranty_months}
                  onChange={(e) => setWarrantyForm({ ...warrantyForm, warranty_months: e.target.value })}
                  className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value={3}>3 Months</option>
                  <option value={6}>6 Months</option>
                  <option value={12}>12 Months</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Package (e.g. Ceramic Dust Shield) *"
                  value={warrantyForm.package_name}
                  onChange={(e) => setWarrantyForm({ ...warrantyForm, package_name: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                  required
                />
                <button type="submit" className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white">
                  Issue Ticket
                </button>
              </div>
            </form>

            <div className="space-y-2.5">
              {serviceWarranties.map((w) => (
                <div key={w.id} className="flex items-start justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700">
                        {w.ticket_number}
                      </span>
                      <span className="text-xs font-semibold text-slate-900">{w.package_name}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {w.plate_number} ({w.owner_name}) • Valid until {w.valid_until}
                    </div>
                  </div>
                  <button
                    onClick={() => handleWarrantyStatus(w.id, w.status === 'Active' ? 'Claimed' : 'Active')}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                      w.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {w.status === 'Active' ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {w.status}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
