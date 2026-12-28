import React, { useState, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Search,
  ChevronRight,
  Mic,
  Square,
  Camera,
  Image as ImageIcon,
  Send,
  X,
  Volume2,
  Trash2,
  CheckCircle2,
  Clock,
  SendHorizonal,
} from 'lucide-react';
import { api } from '../api';
import { useI18n } from '../i18n';

function compressImage(file, maxWidth = 1024, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function AssignWorkPage({ data, onRefresh, notify, onBack }) {
  const { t } = useI18n();
  const { workers = [], vehicles = [], assignedWorks = [], selectedDate } = data;

  const [search, setSearch] = useState('');
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);

  const [vehicleId, setVehicleId] = useState('');
  const [title, setTitle] = useState('');
  const [voiceNoteData, setVoiceNoteData] = useState('');
  const [images, setImages] = useState([]);
  const [sending, setSending] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const timerRef = useRef(null);
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  const filteredWorkers = useMemo(() => {
    if (!search.trim()) return workers;
    const q = search.toLowerCase();
    return workers.filter((w) => `${w.name} ${w.role}`.toLowerCase().includes(q));
  }, [workers, search]);

  const selectedWorker = useMemo(
    () => workers.find((w) => w.id === selectedWorkerId) || null,
    [workers, selectedWorkerId]
  );

  const workerAssignments = useMemo(
    () => (selectedWorker ? assignedWorks.filter((a) => a.worker_id === selectedWorker.id) : []),
    [assignedWorks, selectedWorker]
  );

  async function toggleAudioRecord() {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      clearInterval(timerRef.current);
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setVoiceNoteData(reader.result);
          notify('Voice note recorded', 'success');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecSeconds(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch {
      notify('Allow Microphone permission to record', 'error');
    }
  }

  async function handleFilesSelected(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      const compressed = await Promise.all(files.map((f) => compressImage(f)));
      setImages((prev) => [...prev, ...compressed]);
      notify(`${compressed.length} image(s) added`, 'success');
    } catch {
      notify('Could not read image', 'error');
    }
    e.target.value = '';
  }

  async function handleSendAssignment(e) {
    e.preventDefault();
    if (!selectedWorker) return;
    if (!voiceNoteData && images.length === 0 && !title.trim()) {
      notify('Record a voice note, add an image, or type an instruction.', 'error');
      return;
    }
    setSending(true);
    try {
      await api.createAssignedWork({
        worker_id: selectedWorker.id,
        vehicle_id: vehicleId || null,
        work_date: selectedDate,
        title: title.trim(),
        voice_note_data: voiceNoteData,
        images,
      });
      setTitle('');
      setVoiceNoteData('');
      setImages([]);
      setVehicleId('');
      notify(`Work sent to ${selectedWorker.name}!`, 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleDeleteAssignment(id) {
    await api.deleteAssignedWork(id);
    notify('Assignment removed', 'success');
    await onRefresh();
  }

  // STEP 2: Inside a particular worker's Assign screen
  if (selectedWorker) {
    return (
      <div className="space-y-5">
        <div className="apple-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedWorkerId(null)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Workers
            </button>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Assign to {selectedWorker.name}</h2>
              <p className="text-xs text-slate-500">{selectedWorker.role}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSendAssignment} className="apple-card rounded-3xl p-5 space-y-4">
          {/* Optional Vehicle */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Vehicle <span className="font-normal text-slate-400">(Optional)</span>
            </label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2.5 text-sm text-slate-900"
            >
              <option value="">General / Any Vehicle</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.bay_number} — {v.plate_number} ({v.model})
                </option>
              ))}
            </select>
          </div>

          {/* Voice Note */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">Voice Note</label>
            <button
              type="button"
              onClick={toggleAudioRecord}
              className={`flex w-full items-center justify-center gap-2.5 rounded-2xl py-4 text-sm font-semibold transition ${
                isRecording
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-5 w-5" /> Stop Recording ({recSeconds}s)
                </>
              ) : (
                <>
                  <Mic className="h-5 w-5" /> Tap to Record Voice Note
                </>
              )}
            </button>

            {voiceNoteData && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <Volume2 className="h-4 w-4 text-blue-600 shrink-0" />
                  <audio controls src={voiceNoteData} className="h-8 w-full" />
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceNoteData('')}
                  className="rounded-full bg-white p-1.5 text-slate-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Images (Camera or Gallery) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">Attach Images</label>
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilesSelected}
              className="hidden"
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] py-3 text-xs font-semibold text-slate-800 hover:bg-slate-200/70"
              >
                <Camera className="h-4 w-4 text-blue-600" /> Camera
              </button>
              <button
                type="button"
                onClick={() => galleryRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] py-3 text-xs font-semibold text-slate-800 hover:bg-slate-200/70"
              >
                <ImageIcon className="h-4 w-4 text-blue-600" /> Gallery
              </button>
            </div>

            {images.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {images.map((img, i) => (
                  <div key={i} className="relative overflow-hidden rounded-2xl border border-black/[0.08]">
                    <img src={img} alt="" className="h-20 w-28 object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute right-1 top-1 rounded-full bg-black/65 p-1 text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Note */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Optional short note..."
            className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />

          <button
            type="submit"
            disabled={sending}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending ? 'Sending...' : `Send to ${selectedWorker.name.split(' ')[0]}`}
          </button>
        </form>

        {/* Sent Assignments List */}
        <div className="apple-card rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Assigned to {selectedWorker.name.split(' ')[0]} Today ({workerAssignments.length})
          </h3>
          {workerAssignments.length === 0 ? (
            <div className="rounded-2xl bg-[#F5F5F7] p-6 text-center text-xs text-slate-400">
              No work assigned yet today.
            </div>
          ) : (
            <div className="space-y-2.5">
              {workerAssignments.map((a) => (
                <div key={a.id} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {a.plate_number && (
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                          {a.bay_number} • {a.plate_number}
                        </span>
                      )}
                      <div className="mt-1 text-xs font-semibold text-slate-900">{a.title}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          a.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {a.status === 'completed' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {a.status === 'completed' ? 'Done' : 'Pending'}
                      </span>
                      <button
                        onClick={() => handleDeleteAssignment(a.id)}
                        className="rounded-full p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {a.voice_note_data && <audio controls src={a.voice_note_data} className="h-8 w-full" />}
                  {a.images?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {a.images.map((img, i) => (
                        <img key={i} src={img} alt="" className="h-16 w-24 rounded-xl object-cover" />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // STEP 1: Search Bar + Special Rectangular Cards of All Workers
  return (
    <div className="space-y-5">
      <div className="apple-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t('back_overview')}
          </button>
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <SendHorizonal className="h-4 w-4 text-blue-600" />
              {t('assign_work')}
            </h2>
            <p className="text-xs text-slate-500">{t('assign_sub')}</p>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('search_worker')}
          className="w-full rounded-2xl border border-black/[0.08] bg-white pl-11 pr-4 py-3 text-sm text-slate-900 placeholder-slate-400 shadow-2xs focus:border-blue-500 focus:outline-none"
        />
      </div>

      {/* Special Rectangular Worker Cards */}
      <div className="space-y-3">
        {filteredWorkers.map((w) => {
          const pendingCount = assignedWorks.filter(
            (a) => a.worker_id === w.id && a.status !== 'completed'
          ).length;
          return (
            <button
              type="button"
              key={w.id}
              onClick={() => setSelectedWorkerId(w.id)}
              className="apple-card group flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition hover:ring-2 hover:ring-blue-600/25"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-sm font-bold text-white">
                  {w.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">{w.name}</span>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        w.shift_status === 'clocked_in' ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <div className="truncate text-xs text-slate-500">{w.role}</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {pendingCount > 0 && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                    {pendingCount} assigned
                  </span>
                )}
                <ChevronRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>
            </button>
          );
        })}
        {filteredWorkers.length === 0 && (
          <div className="apple-card rounded-2xl p-8 text-center text-xs text-slate-400">
            No workers match &ldquo;{search}&rdquo;.
          </div>
        )}
      </div>
    </div>
  );
}
