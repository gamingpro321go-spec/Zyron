import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Car,
  Users,
  Clock,
  AlertTriangle,
  Download,
  Printer,
  Video,
  Radio,
  Phone,
  PhoneCall,
  MessageSquare,
  Plus,
  CheckCircle2,
  Eye,
  Settings2,
  Film,
  Search,
  X,
  ClipboardCheck,
  ChevronRight,
  SendHorizonal,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';
import AudioPlayerWithStop from './AudioPlayerWithStop';

export default function AdminDashboard({ data, onRefresh, notify, onOpenCameras, onOpenReview, onOpenAssign }) {
  const { t } = useI18n();
  const { workers, vehicles, workLogs, cameras, broadcasts, callLogs, financeTransactions = [], assignedWorks = [], selectedDate } = data;

  const [selectedVehicleFilter, setSelectedVehicleFilter] = useState('all');
  const [selectedWorkerFilter, setSelectedWorkerFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showStaffCard, setShowStaffCard] = useState(false);
  const [inspectedWorkerId, setInspectedWorkerId] = useState(null);

  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehicle, setNewVehicle] = useState({
    plate_number: '',
    model: '',
    owner_name: '',
    owner_phone: '',
    bay_number: 'Bay 5',
    priority: 'normal',
    notes: '',
  });

  const [activeCamId, setActiveCamId] = useState(cameras[0]?.id || 1);
  const [editingCam, setEditingCam] = useState(null);
  const [showAddBroadcast, setShowAddBroadcast] = useState(false);
  const [newBroadcast, setNewBroadcast] = useState({
    camera_id: cameras[0]?.id || 1,
    vehicle_id: '',
    title: '',
    duration_secs: 180,
    video_url: '',
    notes: '',
    event_tags: 'dusting,qc',
  });
  const [playingBroadcast, setPlayingBroadcast] = useState(null);

  const [showAddCall, setShowAddCall] = useState(false);
  const [newCall, setNewCall] = useState({
    direction: 'outbound',
    channel: 'phone',
    contact_name: '',
    contact_phone: '',
    contact_type: 'customer',
    vehicle_id: '',
    summary: '',
    outcome: 'Connected',
    follow_up_needed: false,
  });

  const activeCamera = useMemo(
    () => cameras.find((c) => c.id === Number(activeCamId)) || cameras[0],
    [cameras, activeCamId]
  );

  const jobsByVehicle = useMemo(() => {
    const map = {};
    for (const v of vehicles) map[v.id] = [];
    for (const log of workLogs) {
      if (!map[log.vehicle_id]) map[log.vehicle_id] = [];
      map[log.vehicle_id].push(log);
    }
    return map;
  }, [vehicles, workLogs]);

  const filteredLogs = useMemo(() => {
    return workLogs.filter((l) => {
      if (selectedVehicleFilter !== 'all' && l.vehicle_id !== Number(selectedVehicleFilter)) return false;
      if (selectedWorkerFilter !== 'all' && l.worker_id !== Number(selectedWorkerFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${l.plate_number} ${l.vehicle_model} ${l.worker_name} ${l.task_title} ${l.category} ${l.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [workLogs, selectedVehicleFilter, selectedWorkerFilter, searchQuery]);

  const totalMins = workLogs.reduce((acc, l) => acc + (l.duration_mins || 0), 0);
  const clockedInWorkers = workers.filter((w) => w.shift_status === 'clocked_in').length;
  const flaggedIssues = workLogs.filter((l) => l.issue_flagged).length;

  const todayIncome = financeTransactions
    .filter((t) => t.tx_type === 'income' && t.tx_date === selectedDate)
    .reduce((a, b) => a + b.amount, 0);
  const todayExpense = financeTransactions
    .filter((t) => t.tx_type === 'expense' && t.tx_date === selectedDate)
    .reduce((a, b) => a + b.amount, 0);
  const pendingAudits = financeTransactions.filter((t) => t.audit_status === 'pending').length;

  async function handleAddVehicle(e) {
    e.preventDefault();
    try {
      await api.createVehicle(newVehicle);
      setNewVehicle({
        plate_number: '',
        model: '',
        owner_name: '',
        owner_phone: '',
        bay_number: 'Bay 5',
        priority: 'normal',
        notes: '',
      });
      setShowAddVehicle(false);
      notify('Vehicle checked into bay', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleVehicleStatus(vehicleId, status) {
    await api.updateVehicle(vehicleId, { status });
    notify(`Status updated to ${status.replace('_', ' ')}`, 'success');
    await onRefresh();
  }

  async function handleSaveCameraConfig(e) {
    e.preventDefault();
    if (!editingCam) return;
    await api.updateCamera(editingCam.id, editingCam);
    setEditingCam(null);
    notify('Camera source saved', 'success');
    await onRefresh();
  }

  async function handleCaptureBroadcast(e) {
    e.preventDefault();
    try {
      await api.createBroadcast(newBroadcast);
      setShowAddBroadcast(false);
      setNewBroadcast({
        camera_id: activeCamera?.id || 1,
        vehicle_id: '',
        title: '',
        duration_secs: 180,
        video_url: '',
        notes: '',
        event_tags: 'dusting,qc',
      });
      notify('Broadcast clip saved', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAddCall(e) {
    e.preventDefault();
    try {
      await api.createCall(newCall);
      setShowAddCall(false);
      setNewCall({
        direction: 'outbound',
        channel: 'phone',
        contact_name: '',
        contact_phone: '',
        contact_type: 'customer',
        vehicle_id: '',
        summary: '',
        outcome: 'Connected',
        follow_up_needed: false,
      });
      notify('Call logged', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleToggleFollowUp(call) {
    await api.updateCall(call.id, { follow_up_needed: !call.follow_up_needed });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Special Hero Cards: Review Today's Work + Assign Work */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onOpenReview}
          className="apple-card group flex w-full items-center justify-between gap-3 rounded-3xl p-4 sm:p-5 text-left transition hover:ring-2 hover:ring-blue-600/25"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">{t('review_today_work')}</div>
              <div className="text-xs text-slate-500">
                {workers.length} {t('worker')} • {workLogs.length} {t('jobs_label')} •{' '}
                {workLogs.filter((l) => l.photo_data).length} {t('photos_label')}
              </div>
            </div>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-slate-600 transition group-hover:bg-blue-600 group-hover:text-white">
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAssign}
          className="apple-card group flex w-full items-center justify-between gap-3 rounded-3xl p-4 sm:p-5 text-left transition hover:ring-2 hover:ring-emerald-600/25"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
              <SendHorizonal className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">{t('assign_work')}</div>
              <div className="text-xs text-slate-500">
                {t('send_voice_photos')} • {assignedWorks.filter((a) => a.status !== 'completed').length} {t('active')}
              </div>
            </div>
          </div>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-slate-600 transition group-hover:bg-slate-900 group-hover:text-white">
            <ChevronRight className="h-4 w-4" />
          </div>
        </button>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('vehicles_in_bays')}</span>
            <Car className="h-4 w-4 text-blue-600 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{vehicles.length}</div>
          <div className="mt-0.5 text-[11px] font-medium text-emerald-600">
            {vehicles.filter((v) => v.status === 'completed').length} {t('ready_pickup')}
          </div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('jobs_today')}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{workLogs.length}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {workLogs.filter((l) => l.status === 'in_progress').length} {t('in_progress')}
          </div>
        </div>

        <div className="apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('voice_and_photos')}</span>
            <Clock className="h-4 w-4 text-indigo-600 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {workLogs.filter((l) => l.voice_note_data || l.photo_data).length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{t('media_updates')}</div>
        </div>

        <button
          type="button"
          onClick={() => setShowStaffCard((v) => !v)}
          className={`apple-card rounded-3xl p-4 sm:p-5 text-left transition-all ${
            showStaffCard ? 'ring-2 ring-blue-600/30 bg-blue-50/30' : 'hover:bg-white'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('active_staff')}</span>
            <Users className="h-4 w-4 text-violet-600 shrink-0" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
            {clockedInWorkers} / {workers.length}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-blue-600">
            {showStaffCard ? t('hide_list') : t('tap_view_all')}
          </div>
        </button>

        <div className="col-span-2 lg:col-span-1 apple-card rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('flagged_issues')}</span>
            <AlertTriangle className={`h-4 w-4 shrink-0 ${flaggedIssues > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
          <div className={`mt-1.5 text-2xl font-bold tracking-tight ${flaggedIssues > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {flaggedIssues}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">{t('needs_attention')}</div>
        </div>
      </div>

      {/* Company Pulse Strip (Pure Overview Snapshot) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <div className="apple-card rounded-2xl p-3 sm:p-4">
          <div className="text-[11px] font-medium text-slate-500 leading-snug">{t('today_revenue')}</div>
          <div className="mt-0.5 text-sm sm:text-lg font-bold text-emerald-600">
            ₹{todayIncome.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="apple-card rounded-2xl p-3 sm:p-4">
          <div className="text-[11px] font-medium text-slate-500 leading-snug">{t('today_spent')}</div>
          <div className="mt-0.5 text-sm sm:text-lg font-bold text-rose-600">
            ₹{todayExpense.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="apple-card rounded-2xl p-3 sm:p-4">
          <div className="text-[11px] font-medium text-slate-500 leading-snug">{t('pending_audits')}</div>
          <div className="mt-0.5 text-sm sm:text-lg font-bold text-amber-600">
            {pendingAudits} {t('items')}
          </div>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT 8 COLS */}
        <div className="xl:col-span-8 space-y-6">
          {/* Vehicle-Separated Tracker */}
          <div className="apple-card rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Vehicles ({vehicles.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Tap any vehicle to isolate all jobs done on it today.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedVehicleFilter !== 'all' && (
                  <button
                    onClick={() => setSelectedVehicleFilter('all')}
                    className="rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Show All
                  </button>
                )}
                <button
                  onClick={() => setShowAddVehicle((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Check-In Vehicle
                </button>
              </div>
            </div>

            {showAddVehicle && (
              <form
                onSubmit={handleAddVehicle}
                className="mb-5 rounded-2xl bg-[#F5F5F7] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="Plate Number (KA-01-AB-1234)"
                    value={newVehicle.plate_number}
                    onChange={(e) => setNewVehicle({ ...newVehicle, plate_number: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Model (e.g. Kia Seltos)"
                    value={newVehicle.model}
                    onChange={(e) => setNewVehicle({ ...newVehicle, model: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    required
                  />
                  <select
                    value={newVehicle.bay_number}
                    onChange={(e) => setNewVehicle({ ...newVehicle, bay_number: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {['Bay 1', 'Bay 2', 'Bay 3', 'Bay 4', 'Bay 5', 'Bay 6'].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Owner Name"
                    value={newVehicle.owner_name}
                    onChange={(e) => setNewVehicle({ ...newVehicle, owner_name: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Owner Phone"
                    value={newVehicle.owner_phone}
                    onChange={(e) => setNewVehicle({ ...newVehicle, owner_phone: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                  />
                  <div className="flex gap-2">
                    <select
                      value={newVehicle.priority}
                      onChange={(e) => setNewVehicle({ ...newVehicle, priority: e.target.value })}
                      className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="normal">Normal</option>
                      <option value="urgent">Urgent</option>
                    </select>
                    <button
                      type="submit"
                      className="shrink-0 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {vehicles.map((v) => {
                const vJobs = jobsByVehicle[v.id] || [];
                const vWorkers = [...new Set(vJobs.map((j) => j.worker_name.split(' ')[0]))];
                const vMins = vJobs.reduce((a, b) => a + (b.duration_mins || 0), 0);
                const isSelected = Number(selectedVehicleFilter) === v.id;

                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVehicleFilter(isSelected ? 'all' : String(v.id))}
                    className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600/20'
                        : 'border-black/[0.05] bg-[#F5F5F7] hover:bg-slate-100/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs">
                            {v.bay_number}
                          </span>
                          <span className="font-mono text-sm font-semibold text-slate-900">{v.plate_number}</span>
                          {v.priority === 'urgent' && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                              Urgent
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 text-xs font-medium text-slate-600">
                          {v.model} • <span className="text-slate-400">{v.owner_name}</span>
                        </div>
                      </div>

                      <select
                        value={v.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => handleVehicleStatus(v.id, e.target.value)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold focus:outline-none ${
                          v.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-700'
                            : v.status === 'in_progress'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-white text-slate-700'
                        }`}
                      >
                        <option value="waiting">Waiting</option>
                        <option value="in_progress">In Progress</option>
                        <option value="qc_pending">QC Pending</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-black/[0.06] pt-2.5">
                      {vJobs.length === 0 ? (
                        <div className="text-[11px] text-slate-400">No jobs logged yet today</div>
                      ) : (
                        vJobs.slice(0, 3).map((j) => (
                          <div key={j.id} className="flex items-center justify-between text-xs">
                            <span className="truncate text-slate-700">
                              <span className="font-semibold text-slate-900">{j.worker_name.split(' ')[0]}:</span>{' '}
                              {j.task_title}
                            </span>
                            <span className="ml-2 shrink-0 text-[11px] font-medium text-slate-400">
                              {j.duration_mins}m
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Workers: {vWorkers.length ? vWorkers.join(', ') : 'None'}</span>
                      <span className="font-medium text-slate-700">
                        {vJobs.length} jobs • {vMins}m
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Daily Work Breakdown & Export */}
          <div className="apple-card rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Daily Work Log ({filteredLogs.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Filter by vehicle or worker and export reports.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/api/export/work-logs?date=${encodeURIComponent(selectedDate)}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV
                </a>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
              </div>
            </div>

            <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search plate, task..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-full border border-black/[0.08] bg-[#F5F5F7] pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={selectedVehicleFilter}
                onChange={(e) => setSelectedVehicleFilter(e.target.value)}
                className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="all">All Vehicles ({vehicles.length})</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.bay_number} — {v.plate_number}
                  </option>
                ))}
              </select>
              <select
                value={selectedWorkerFilter}
                onChange={(e) => setSelectedWorkerFilter(e.target.value)}
                className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs font-medium text-slate-800 focus:outline-none"
              >
                <option value="all">All Workers ({workers.length})</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-black/[0.06] text-[11px] font-medium text-slate-400">
                    <th className="py-2.5 pr-3">Vehicle</th>
                    <th className="py-2.5 pr-3">Worker</th>
                    <th className="py-2.5 pr-3">Work / Audio / Photo</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#F5F5F7]/60">
                      <td className="py-3 pr-3 align-top">
                        <div className="font-mono font-semibold text-slate-900">{log.plate_number}</div>
                        <div className="text-[11px] text-slate-500">
                          {log.bay_number} • {log.vehicle_model}
                        </div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-semibold text-slate-900">{log.worker_name}</div>
                        <div className="text-[11px] text-slate-400">{log.created_at.slice(11, 16)}</div>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <div className="font-medium text-slate-900">{log.task_title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {log.category} {log.tools_used ? `• ${log.tools_used}` : ''}
                        </div>
                        {log.notes && <div className="mt-0.5 text-[11px] text-slate-400">{log.notes}</div>}
                        {log.photo_data && (
                          <img
                            src={log.photo_data}
                            alt="Work proof"
                            className="mt-1.5 h-14 w-20 rounded-xl object-cover border border-black/[0.08]"
                          />
                        )}
                        {log.voice_note_data && (
                          <div className="mt-1.5 max-w-[220px]">
                            <AudioPlayerWithStop src={log.voice_note_data} />
                          </div>
                        )}
                      </td>
                      <td className="py-3 align-top">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize ${
                            log.issue_flagged
                              ? 'bg-rose-100 text-rose-700'
                              : log.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {log.status === 'completed' ? 'Done' : log.status === 'in_progress' ? 'Working' : log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No work logs match your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT 4 COLS: LIVE CAMERA & RECORDED BROADCASTS + COMMS */}
        <div className="xl:col-span-4 space-y-6">
          <div className="apple-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Video className="h-4 w-4 text-rose-500" />
                Live Cameras & Broadcasts
              </h2>
              <button
                onClick={onOpenCameras}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Open All →
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {cameras.map((cam) => (
                <button
                  key={cam.id}
                  onClick={() => setActiveCamId(cam.id)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    activeCamera?.id === cam.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-[#F5F5F7] text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cam.bay_number}
                </button>
              ))}
            </div>

            {activeCamera && (
              <div className="overflow-hidden rounded-2xl border border-black/[0.08] bg-slate-900">
                <div className="relative aspect-video w-full p-3.5 flex flex-col justify-between">
                  {activeCamera.stream_url && activeCamera.stream_type !== 'simulated' && (
                    <img
                      src={activeCamera.stream_url}
                      alt={activeCamera.name}
                      className="absolute inset-0 h-full w-full object-cover opacity-85"
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                      <Radio className="h-3 w-3 animate-pulse" />
                      {activeCamera.status.toUpperCase()}
                    </span>
                    <span className="rounded-full bg-black/50 px-2.5 py-0.5 font-mono text-[10px] text-white backdrop-blur-md">
                      {activeCamera.bay_number} • {activeCamera.plate_number || 'Empty'}
                    </span>
                  </div>

                  <div className="relative z-10 flex items-end justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">{activeCamera.name}</div>
                      <div className="text-[11px] text-slate-300">
                        {activeCamera.last_event || 'Monitoring bay'}
                      </div>
                    </div>
                    <button
                      onClick={() => setEditingCam({ ...activeCamera })}
                      className="rounded-full bg-white/15 p-1.5 text-white backdrop-blur-md hover:bg-white/25"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between bg-white px-3.5 py-2.5">
                  <span className="text-[11px] font-medium text-slate-500">
                    Source: {activeCamera.stream_type}
                  </span>
                  <button
                    onClick={() => {
                      setNewBroadcast((b) => ({
                        ...b,
                        camera_id: activeCamera.id,
                        vehicle_id: activeCamera.vehicle_id || '',
                        title: `${activeCamera.bay_number} Clip — ${activeCamera.plate_number || 'Activity'}`,
                      }));
                      setShowAddBroadcast((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-200"
                  >
                    <Film className="h-3 w-3 text-blue-600" /> Save Clip
                  </button>
                </div>
              </div>
            )}

            {editingCam && (
              <form onSubmit={handleSaveCameraConfig} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>Camera Source</span>
                  <button type="button" onClick={() => setEditingCam(null)}>
                    <X className="h-3.5 w-3.5 text-slate-500" />
                  </button>
                </div>
                <input
                  type="text"
                  placeholder="Stream URL (MJPEG / HLS)"
                  value={editingCam.stream_url || ''}
                  onChange={(e) => setEditingCam({ ...editingCam, stream_url: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={editingCam.stream_type}
                    onChange={(e) => setEditingCam({ ...editingCam, stream_type: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="simulated">Simulated</option>
                    <option value="mjpeg">IP Cam (MJPEG)</option>
                    <option value="hls">HLS Stream</option>
                    <option value="webcam">Webcam</option>
                  </select>
                  <select
                    value={editingCam.vehicle_id || ''}
                    onChange={(e) => setEditingCam({ ...editingCam, vehicle_id: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="">Unlinked</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.plate_number}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="w-full rounded-xl bg-blue-600 py-1.5 text-xs font-semibold text-white">
                  Save Camera
                </button>
              </form>
            )}

            {showAddBroadcast && (
              <form onSubmit={handleCaptureBroadcast} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                <div className="text-xs font-semibold text-slate-900">Save Recorded Broadcast</div>
                <input
                  type="text"
                  placeholder="Broadcast Title"
                  value={newBroadcast.title}
                  onChange={(e) => setNewBroadcast({ ...newBroadcast, title: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                  required
                />
                <input
                  type="text"
                  placeholder="Video URL (optional)"
                  value={newBroadcast.video_url}
                  onChange={(e) => setNewBroadcast({ ...newBroadcast, video_url: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <textarea
                  rows={2}
                  placeholder="Notes..."
                  value={newBroadcast.notes}
                  onChange={(e) => setNewBroadcast({ ...newBroadcast, notes: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <div className="flex gap-2">
                  <button type="submit" className="flex-1 rounded-xl bg-blue-600 py-1.5 text-xs font-semibold text-white">
                    Save
                  </button>
                  <button type="button" onClick={() => setShowAddBroadcast(false)} className="rounded-xl bg-white px-3 py-1.5 text-xs text-slate-600">
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div>
              <div className="mb-2 text-xs font-medium text-slate-500">
                Recorded Broadcasts ({broadcasts.length})
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {broadcasts.map((b) => (
                  <div key={b.id} className="flex items-start justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-3">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900">{b.title}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {b.bay_number} • {b.recorded_at}
                      </div>
                      {b.plate_number && (
                        <span className="mt-1 inline-block rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                          {b.plate_number}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setPlayingBroadcast(b)}
                      className="shrink-0 rounded-full bg-white p-1.5 text-blue-600 shadow-2xs hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Multi-Phone & Comms Hub */}
          <div className="apple-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <PhoneCall className="h-4 w-4 text-emerald-600" />
                Calls & Comms
              </h2>
              <button
                onClick={() => setShowAddCall((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <Plus className="h-3 w-3" /> Log Call
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {vehicles.slice(0, 3).map((v) => (
                <a
                  key={v.id}
                  href={`tel:${v.owner_phone}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                >
                  <Phone className="h-3 w-3 text-emerald-600" />
                  {v.owner_name.split(' ')[0]} ({v.bay_number})
                </a>
              ))}
            </div>

            {showAddCall && (
              <form onSubmit={handleAddCall} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newCall.channel}
                    onChange={(e) => setNewCall({ ...newCall, channel: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="phone">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="intercom">Intercom</option>
                  </select>
                  <select
                    value={newCall.direction}
                    onChange={(e) => setNewCall({ ...newCall, direction: e.target.value })}
                    className="rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="outbound">Outbound</option>
                    <option value="inbound">Inbound</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Contact Name"
                  value={newCall.contact_name}
                  onChange={(e) => setNewCall({ ...newCall, contact_name: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                  required
                />
                <input
                  type="text"
                  placeholder="Phone Number"
                  value={newCall.contact_phone}
                  onChange={(e) => setNewCall({ ...newCall, contact_phone: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                  required
                />
                <select
                  value={newCall.vehicle_id}
                  onChange={(e) => setNewCall({ ...newCall, vehicle_id: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value="">Link Vehicle (Optional)</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_number} — {v.owner_name}</option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  placeholder="Summary..."
                  value={newCall.summary}
                  onChange={(e) => setNewCall({ ...newCall, summary: e.target.value })}
                  className="w-full rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs text-slate-900"
                  required
                />
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={newCall.follow_up_needed}
                    onChange={(e) => setNewCall({ ...newCall, follow_up_needed: e.target.checked })}
                  />
                  Follow-up required
                </label>
                <button type="submit" className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white">
                  Save Call
                </button>
              </form>
            )}

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {callLogs.map((c) => (
                <div key={c.id} className="rounded-2xl bg-[#F5F5F7] p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      {c.channel === 'whatsapp' ? (
                        <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Phone className="h-3.5 w-3.5 text-blue-600" />
                      )}
                      <span className="text-xs font-semibold text-slate-900">{c.contact_name}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium capitalize text-slate-500">
                        {c.direction}
                      </span>
                    </div>
                    <a href={`tel:${c.contact_phone}`} className="text-[11px] font-medium text-blue-600 hover:underline">
                      {c.contact_phone}
                    </a>
                  </div>
                  <p className="text-xs text-slate-600">{c.summary}</p>
                  <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                    <span>
                      {c.plate_number ? `${c.plate_number} • ` : ''}
                      {c.created_at.slice(11, 16)}
                    </span>
                    <button
                      onClick={() => handleToggleFollowUp(c)}
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        c.follow_up_needed ? 'bg-amber-100 text-amber-700' : 'bg-white text-slate-500'
                      }`}
                    >
                      {c.follow_up_needed ? 'Follow-up Open' : c.outcome}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Active Staff Overlay Modal (Portaled to document.body so transform never clips it) */}
      {showStaffCard &&
        !inspectedWorkerId &&
        createPortal(
          <div
            onClick={() => setShowStaffCard(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Workshop Staff Status</h3>
                <p className="text-xs text-slate-500">Tap any person to view details & today&apos;s jobs.</p>
              </div>
              <button
                onClick={() => setShowStaffCard(false)}
                className="rounded-full bg-[#F5F5F7] p-2 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                  <span>Active ({workers.filter((w) => w.shift_status === 'clocked_in').length})</span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                </div>
                {workers.filter((w) => w.shift_status === 'clocked_in').length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">No one clocked in right now.</div>
                ) : (
                  workers
                    .filter((w) => w.shift_status === 'clocked_in')
                    .map((w) => {
                      const count = workLogs.filter((l) => l.worker_id === w.id).length;
                      return (
                        <button
                          type="button"
                          key={w.id}
                          onClick={() => setInspectedWorkerId(w.id)}
                          className="flex w-full items-center justify-between rounded-2xl bg-white p-3 text-left shadow-2xs hover:ring-1 hover:ring-blue-500/40 transition"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate text-xs font-semibold text-slate-900">{w.name}</div>
                            <div className="truncate text-[11px] text-slate-500">{w.role}</div>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            {count} jobs →
                          </span>
                        </button>
                      );
                    })
                )}
              </div>

              <div className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>Not Active ({workers.filter((w) => w.shift_status !== 'clocked_in').length})</span>
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                </div>
                {workers.filter((w) => w.shift_status !== 'clocked_in').length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">All staff are active!</div>
                ) : (
                  workers
                    .filter((w) => w.shift_status !== 'clocked_in')
                    .map((w) => {
                      const count = workLogs.filter((l) => l.worker_id === w.id).length;
                      return (
                        <button
                          type="button"
                          key={w.id}
                          onClick={() => setInspectedWorkerId(w.id)}
                          className="flex w-full items-center justify-between rounded-2xl bg-white p-3 text-left shadow-2xs hover:ring-1 hover:ring-blue-500/40 transition"
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate text-xs font-semibold text-slate-900">{w.name}</div>
                            <div className="truncate text-[11px] text-slate-500">
                              {w.role} • {w.shift_status.replace('_', ' ')}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {count} jobs →
                          </span>
                        </button>
                      );
                    })
                )}
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}

      {/* Worker Detail Modal (Portaled to document.body) */}
      {inspectedWorkerId &&
        (() => {
          const person = workers.find((w) => w.id === inspectedWorkerId);
          if (!person) return null;
          const personLogs = workLogs.filter((l) => l.worker_id === person.id);
          return createPortal(
            <div
              onClick={() => setInspectedWorkerId(null)}
              className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
              >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{person.name}</h3>
                  <p className="text-xs text-slate-500">{person.role} • PIN: {person.pin}</p>
                </div>
                <button
                  onClick={() => setInspectedWorkerId(null)}
                  className="rounded-full bg-[#F5F5F7] p-2 text-slate-500 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-3.5">
                <a href={`tel:${person.phone}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                  <Phone className="h-3.5 w-3.5" /> {person.phone}
                </a>
                <select
                  value={person.shift_status}
                  onChange={async (e) => {
                    await api.updateWorker(person.id, { shift_status: e.target.value });
                    notify(`${person.name} marked ${e.target.value.replace('_', ' ')}`, 'success');
                    await onRefresh();
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    person.shift_status === 'clocked_in'
                      ? 'bg-emerald-100 text-emerald-700'
                      : person.shift_status === 'on_break'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-white text-slate-700'
                  }`}
                >
                  <option value="clocked_in">Active (Clocked In)</option>
                  <option value="on_break">On Break</option>
                  <option value="clocked_out">Clocked Out</option>
                </select>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Jobs Done Today ({personLogs.length})
                  </span>
                  <button
                    onClick={() => {
                      setSelectedWorkerFilter(String(person.id));
                      setInspectedWorkerId(null);
                    }}
                    className="text-xs font-semibold text-blue-600"
                  >
                    Filter Table to {person.name.split(' ')[0]} →
                  </button>
                </div>

                {personLogs.length === 0 ? (
                  <div className="rounded-2xl bg-[#F5F5F7] p-5 text-center text-xs text-slate-400">
                    No jobs logged today.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {personLogs.map((l) => (
                      <div key={l.id} className="rounded-2xl bg-[#F5F5F7] p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[11px] font-semibold text-slate-800">
                            {l.bay_number} • {l.plate_number}
                          </span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-slate-600">
                            {l.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-900">{l.task_title}</div>
                        {l.notes && <div className="mt-0.5 text-[11px] text-slate-500">{l.notes}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
            document.body
          );
        })()}

      {/* Broadcast Modal */}
      {playingBroadcast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-md">
          <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">{playingBroadcast.title}</h3>
                <p className="text-xs text-slate-500">
                  {playingBroadcast.camera_name} • {playingBroadcast.recorded_at}
                </p>
              </div>
              <button
                onClick={() => setPlayingBroadcast(null)}
                className="rounded-full bg-[#F5F5F7] p-2 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
              {playingBroadcast.video_url ? (
                <video src={playingBroadcast.video_url} controls autoPlay className="h-full w-full rounded-xl object-contain" />
              ) : (
                <>
                  <Film className="h-10 w-10 text-blue-400 mb-2" />
                  <div className="text-sm font-semibold text-white">
                    Recorded Broadcast #{playingBroadcast.id}
                  </div>
                  <p className="mt-1 max-w-sm text-xs text-slate-400">
                    Duration: {Math.floor(playingBroadcast.duration_secs / 60)}m {playingBroadcast.duration_secs % 60}s.
                  </p>
                </>
              )}
            </div>
            {playingBroadcast.notes && (
              <div className="rounded-2xl bg-[#F5F5F7] p-3.5 text-xs text-slate-700">
                <span className="font-semibold text-slate-900">Notes:</span> {playingBroadcast.notes}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
