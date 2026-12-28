import React, { useState, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  Play,
  LogOut,
  Trash2,
  Lock,
  UserCheck,
  Mic,
  Square,
  Camera,
  Image as ImageIcon,
  X,
  Volume2,
  Clock,
  Send,
  Delete,
  Fingerprint,
  BellRing,
} from 'lucide-react';
import { api } from '../api';
import { useI18n, LanguageSwitcher } from '../i18n';
import { playAlarmSound, stopAlarmSound } from '../alarmSound';
import AudioPlayerWithStop from './AudioPlayerWithStop';

function compressImageFile(file, maxWidth = 1024, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function WorkerPortal({ data, onRefresh, notify }) {
  const { t, lang } = useI18n();
  const { workers, vehicles, workLogs, assignedWorks = [], appSettings = {}, selectedDate } = data;

  const [signedInWorkerId, setSignedInWorkerId] = useState(() => {
    const saved = sessionStorage.getItem('zyron_worker_id');
    return saved ? Number(saved) : null;
  });

  const [welcomeWorker, setWelcomeWorker] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const [lockSecsLeft, setLockSecsLeft] = useState(0);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [ownerOverridePin, setOwnerOverridePin] = useState('');
  const [alarmRinging, setAlarmRinging] = useState(false);
  const [showAssignedModal, setShowAssignedModal] = useState(false);
  const [bioWorkerId, setBioWorkerId] = useState(() => {
    const saved = localStorage.getItem('zyron_worker_bio_id');
    return saved ? Number(saved) : null;
  });
  const [showBioEnrollPrompt, setShowBioEnrollPrompt] = useState(null); // worker object awaiting first fingerprint registration

  const activeWorker = useMemo(
    () => workers.find((w) => w.id === Number(signedInWorkerId)) || null,
    [workers, signedInWorkerId]
  );

  // Ultra-simple Worker Form State (No time, no complex statuses)
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id || '');
  const [taskTitle, setTaskTitle] = useState('');
  const [status, setStatus] = useState('completed'); // 'completed' (Done) | 'in_progress' (Working)
  const [photoData, setPhotoData] = useState('');
  const [voiceSegments, setVoiceSegments] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [justLoggedBanner, setJustLoggedBanner] = useState(null);

  // Audio Recorder (Automatically splits long recordings into 90s segments so nothing is ever rejected!)
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const segmentTimerRef = useRef(null);
  const isRecordingRef = useRef(false);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  const myLogs = useMemo(
    () => (activeWorker ? workLogs.filter((l) => l.worker_id === activeWorker.id) : []),
    [workLogs, activeWorker]
  );

  const myAssigned = useMemo(
    () =>
      activeWorker
        ? assignedWorks.filter((a) => a.worker_id === activeWorker.id && a.status !== 'completed')
        : [],
    [assignedWorks, activeWorker]
  );

  const selectedVehicle = vehicles.find((v) => v.id === Number(selectedVehicleId));

  // Daily 7:00 PM Submission Alarm + 15-min Auto-Snooze (Loop-Safe)
  const localToday = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const [justSubmittedToday, setJustSubmittedToday] = useState(false);

  const hasSubmittedInWindow = useMemo(() => {
    if (!activeWorker) return false;
    if (justSubmittedToday) return true;
    const localKey = `zyron_submitted_${localToday}_${activeWorker.id}`;
    if (localStorage.getItem(localKey) === '1') return true;
    const winStart = appSettings.alarm_window_start || '18:00';
    return myLogs.some((l) => {
      const hhmm = (l.created_at || '').slice(11, 16);
      return hhmm >= winStart;
    });
  }, [activeWorker, myLogs, appSettings.alarm_window_start, justSubmittedToday, localToday]);

  function snoozeWorkerAlarm() {
    stopAlarmSound();
    setAlarmRinging(false);
    if (!activeWorker) return;
    const mins = Number(appSettings.alarm_snooze_mins) || 15;
    const key = `zyron_alarm_snooze_${data.today}_${activeWorker.id}`;
    localStorage.setItem(key, String(Date.now() + mins * 60 * 1000));
  }

  React.useEffect(() => {
    if (!activeWorker) {
      stopAlarmSound();
      setAlarmRinging(false);
      return;
    }
    const enabled = appSettings.alarm_enabled !== 0 && appSettings.alarm_enabled !== false;
    if (!enabled || hasSubmittedInWindow) {
      stopAlarmSound();
      setAlarmRinging(false);
      return;
    }

    const checkAlarm = () => {
      const now = new Date();
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const targetTime = appSettings.alarm_time || '19:00';
      if (nowHHMM < targetTime) return;

      const key = `zyron_alarm_snooze_${data.today}_${activeWorker.id}`;
      const snoozeUntil = Number(localStorage.getItem(key) || '0');
      if (Date.now() < snoozeUntil) return;

      if (!alarmRinging) {
        setAlarmRinging(true);
        playAlarmSound(appSettings.alarm_sound_data || '');
      }
    };

    checkAlarm();
    const iv = setInterval(checkAlarm, 10000);
    return () => clearInterval(iv);
  }, [
    activeWorker,
    hasSubmittedInWindow,
    appSettings.alarm_enabled,
    appSettings.alarm_time,
    appSettings.alarm_sound_data,
    data.today,
    alarmRinging,
  ]);

  // Sync Native Android Background AlarmManager whenever settings, language, or submission changes
  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.ZyronAlarm && typeof window.ZyronAlarm.syncAlarm === 'function') {
      const enabled = Boolean(activeWorker) && appSettings.alarm_enabled !== 0 && appSettings.alarm_enabled !== false;
      const targetTime = appSettings.alarm_time || '19:00';
      const snoozeMins = Number(appSettings.alarm_snooze_mins) || 15;
      try {
        window.ZyronAlarm.syncAlarm(enabled, targetTime, snoozeMins, Boolean(hasSubmittedInWindow), lang || 'en');
      } catch {}
    }
  }, [activeWorker, appSettings.alarm_enabled, appSettings.alarm_time, appSettings.alarm_snooze_mins, hasSubmittedInWindow, lang]);

  // Safety auto-snooze after 45s so sound never loops indefinitely
  React.useEffect(() => {
    if (!alarmRinging) return;
    const tmr = setTimeout(() => {
      snoozeWorkerAlarm();
    }, 45000);
    return () => clearTimeout(tmr);
  }, [alarmRinging]);

  const hasWorkingBio = Boolean(
    typeof window !== 'undefined' &&
      window.ZyronBio &&
      (typeof window.ZyronBio.isAvailable !== 'function' || window.ZyronBio.isAvailable())
  );

  // Auto-trigger Fingerprint on Sign-In screen only if hardware is supported and registered
  React.useEffect(() => {
    if (!activeWorker && !welcomeWorker && !showBioEnrollPrompt && bioWorkerId && hasWorkingBio) {
      const t = setTimeout(() => triggerWorkerBiometric(), 350);
      return () => clearTimeout(t);
    }
  }, [activeWorker, welcomeWorker, showBioEnrollPrompt, bioWorkerId, hasWorkingBio]);

  function enrollWorkerFingerprint(workerObj) {
    if (!window.ZyronBio) {
      // Browser fallback
      setShowBioEnrollPrompt(null);
      setSignedInWorkerId(workerObj.id);
      return;
    }
    window.__onZyronBioError = (msg) => {
      setPinError(msg || 'Fingerprint setup cancelled');
    };
    window.__onZyronBioResult = (ok) => {
      if (ok) {
        localStorage.setItem('zyron_worker_bio_id', String(workerObj.id));
        setBioWorkerId(workerObj.id);
        setShowBioEnrollPrompt(null);
        setSignedInWorkerId(workerObj.id);
        notify(`Fingerprint permanently linked to ${workerObj.name}!`, 'success');
      } else {
        notify('Scan cancelled — you can enable it anytime from the top bar', 'error');
      }
    };
    window.ZyronBio.authenticate(
      `Register Fingerprint`,
      `Scan your finger to permanently link ${workerObj.name}`
    );
  }

  function triggerWorkerBiometric() {
    if (!bioWorkerId) {
      setPinError('Enter your PIN first to register your fingerprint');
      return;
    }
    const candidate = workers.find((w) => w.id === Number(bioWorkerId));
    if (!candidate) {
      setPinError('Worker not found');
      return;
    }
    if (!window.ZyronBio) {
      setPinError('Fingerprint available in Zyron Android app');
      return;
    }
    window.__onZyronBioError = (msg) => {
      setPinError(msg || 'Fingerprint unavailable');
    };
    window.__onZyronBioResult = (ok) => {
      if (ok) {
        sessionStorage.setItem('zyron_worker_id', String(candidate.id));
        setPinInput('');
        setPinError('');
        setWrongAttempts(0);
        setWelcomeWorker(candidate);
        setTimeout(() => {
          setWelcomeWorker(null);
          setSignedInWorkerId(candidate.id);
        }, 1200);
      } else {
        setPinError('Fingerprint not recognized — use PIN');
      }
    };
    window.ZyronBio.authenticate('Zyron Worker', `Verify fingerprint for ${candidate.name}`);
  }

  function toggleWorkerBioSetting() {
    if (!activeWorker) return;
    if (bioWorkerId === activeWorker.id) {
      localStorage.removeItem('zyron_worker_bio_id');
      setBioWorkerId(null);
      notify('Fingerprint Login turned OFF', 'success');
    } else {
      localStorage.setItem('zyron_worker_bio_id', String(activeWorker.id));
      setBioWorkerId(activeWorker.id);
      notify('Fingerprint Login enabled for this phone!', 'success');
    }
  }

  function handlePinDigit(d) {
    if (Date.now() < lockUntil) return;
    if (pinInput.length >= 4) return;
    const next = pinInput + d;
    setPinInput(next);
    setPinError('');
    if (next.length === 4) {
      const candidate = workers.find((w) => w.pin === next);
      if (candidate) {
        sessionStorage.setItem('zyron_worker_id', String(candidate.id));
        setPinInput('');
        setPinError('');
        setWrongAttempts(0);
        setWelcomeWorker(candidate);
        setTimeout(() => {
          setWelcomeWorker(null);
          if (bioWorkerId !== candidate.id && hasWorkingBio) {
            setShowBioEnrollPrompt(candidate);
            setTimeout(() => enrollWorkerFingerprint(candidate), 250);
          } else {
            setSignedInWorkerId(candidate.id);
          }
        }, 1300);
      } else {
        const nextAttempts = wrongAttempts + 1;
        setWrongAttempts(nextAttempts);
        setTimeout(() => {
          setPinInput('');
          if (nextAttempts >= 3) {
            const until = Date.now() + 30000;
            setLockUntil(until);
            setLockSecsLeft(30);
            setWrongAttempts(0);
            setPinError('Too many wrong tries. Locked for 30s.');
            const iv = setInterval(() => {
              const rem = Math.ceil((until - Date.now()) / 1000);
              if (rem <= 0) {
                clearInterval(iv);
                setLockSecsLeft(0);
                setPinError('');
              } else {
                setLockSecsLeft(rem);
              }
            }, 1000);
          } else {
            setPinError(`Wrong PIN (${3 - nextAttempts} tries left)`);
          }
        }, 180);
      }
    }
  }

  function handlePinBackspace() {
    if (Date.now() < lockUntil) return;
    setPinInput((p) => p.slice(0, -1));
    setPinError('');
  }

  function handleConfirmOwnerSwitch(e) {
    e.preventDefault();
    if (ownerOverridePin.trim() === '0000') {
      sessionStorage.removeItem('zyron_worker_id');
      setSignedInWorkerId(null);
      setShowSwitchModal(false);
      setOwnerOverridePin('');
      setPinInput('');
      setPinError('');
      notify('Signed out', 'success');
    } else {
      notify('Wrong Owner Passcode', 'error');
    }
  }

  function handleSignOutWorker() {
    localStorage.removeItem('zyron_worker_id');
    setSignedInWorkerId(null);
    setPinInput('');
    setPinError('');
  }

  async function handlePhotoSelected(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoData(compressed);
      notify('Photo added', 'success');
    } catch {
      notify('Could not read photo', 'error');
    }
    e.target.value = '';
  }

  function startNewSegment(stream) {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setVoiceSegments((prev) => [...prev, reader.result]);
        };
        reader.readAsDataURL(blob);
      }
      if (isRecordingRef.current && streamRef.current) {
        startNewSegment(streamRef.current);
      } else if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
    mediaRecorderRef.current = recorder;
    recorder.start();
  }

  async function toggleAudioRecord() {
    if (isRecording) {
      isRecordingRef.current = false;
      clearInterval(timerRef.current);
      clearInterval(segmentTimerRef.current);
      setIsRecording(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      notify('Voice recorded!', 'success');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      isRecordingRef.current = true;
      setRecSeconds(0);
      setIsRecording(true);
      startNewSegment(stream);

      timerRef.current = setInterval(() => {
        setRecSeconds((s) => s + 1);
      }, 1000);

      // Seamlessly roll to next segment every 90s so long recordings never exceed upload limits
      segmentTimerRef.current = setInterval(() => {
        if (isRecordingRef.current && mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 90000);
    } catch {
      notify('Please allow Microphone permission', 'error');
    }
  }

  async function handleSendWork(e) {
    e.preventDefault();
    if (!activeWorker || !selectedVehicleId) {
      notify('Tap a vehicle first', 'error');
      return;
    }
    if (voiceSegments.length === 0 && !photoData && !taskTitle.trim()) {
      notify('Record a voice message, take a photo, or type a note.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const baseTitle =
        taskTitle.trim() ||
        (voiceSegments.length > 0 && photoData
          ? 'Voice + Photo Update'
          : voiceSegments.length > 0
          ? 'Voice Update'
          : 'Photo Update');

      if (voiceSegments.length <= 1) {
        await api.createWorkLog({
          vehicle_id: Number(selectedVehicleId),
          worker_id: activeWorker.id,
          work_date: selectedDate,
          task_title: baseTitle,
          category: 'Daily Update',
          duration_mins: 0,
          status,
          tools_used: '',
          notes: '',
          issue_flagged: 0,
          camera_bay: selectedVehicle?.bay_number || '',
          photo_data: photoData,
          voice_note_data: voiceSegments[0] || '',
        });
      } else {
        // Automatically send each audio segment cleanly so nothing is ever rejected
        for (let i = 0; i < voiceSegments.length; i++) {
          await api.createWorkLog({
            vehicle_id: Number(selectedVehicleId),
            worker_id: activeWorker.id,
            work_date: selectedDate,
            task_title: `${baseTitle} (Part ${i + 1}/${voiceSegments.length})`,
            category: 'Daily Update',
            duration_mins: 0,
            status,
            tools_used: '',
            notes: '',
            issue_flagged: 0,
            camera_bay: selectedVehicle?.bay_number || '',
            photo_data: i === 0 ? photoData : '',
            voice_note_data: voiceSegments[i],
          });
        }
      }

      // Immediately mark today's work submitted & cancel any pending 15-min snooze alarm!
      localStorage.setItem(`zyron_submitted_${localToday}_${activeWorker.id}`, '1');
      localStorage.removeItem(`zyron_alarm_snooze_${data.today}_${activeWorker.id}`);
      localStorage.removeItem(`zyron_alarm_snooze_${localToday}_${activeWorker.id}`);
      setJustSubmittedToday(true);
      stopAlarmSound();
      setAlarmRinging(false);
      if (window.ZyronAlarm && typeof window.ZyronAlarm.syncAlarm === 'function') {
        try {
          window.ZyronAlarm.syncAlarm(false, appSettings.alarm_time || '19:00', Number(appSettings.alarm_snooze_mins) || 15, true, lang || 'en');
        } catch {}
      }

      setJustLoggedBanner(`Sent for ${selectedVehicle?.bay_number} (${selectedVehicle?.plate_number})`);
      setTimeout(() => setJustLoggedBanner(null), 4000);
      setTaskTitle('');
      setPhotoData('');
      setVoiceSegments([]);
      setStatus('completed');
      notify('Work sent to Owner!', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleSingleShift() {
    if (!activeWorker) return;
    const isClockedIn = activeWorker.shift_status === 'clocked_in';
    const nextStatus = isClockedIn ? 'clocked_out' : 'clocked_in';
    try {
      await api.updateWorkerShift(activeWorker.id, { shift_status: nextStatus });
      notify(nextStatus === 'clocked_in' ? 'Clocked In' : 'Clocked Out', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteLog(id) {
    await api.deleteWorkLog(id);
    notify('Removed', 'success');
    await onRefresh();
  }

  // First-Time Fingerprint Registration Screen (Immediately after first PIN login)
  if (showBioEnrollPrompt) {
    return (
      <div className="mx-auto max-w-sm pt-8 pb-6">
        <div className="rounded-[36px] border border-black/[0.06] bg-white/95 p-7 shadow-[0_24px_64px_rgba(0,0,0,0.06)] backdrop-blur-2xl text-center space-y-5">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-blue-50 text-blue-600">
            <Fingerprint className="h-9 w-9" />
          </div>
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600">
              {t('one_time_setup')}
            </div>
            <h2 className="text-xl font-semibold text-slate-900">
              {t('register_fp')}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t('register_fp_desc')} ({showBioEnrollPrompt.name})
            </p>
          </div>
          <button
            type="button"
            onClick={() => enrollWorkerFingerprint(showBioEnrollPrompt)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Fingerprint className="h-5 w-5 shrink-0" /> {t('scan_fp_now')}
          </button>
          <button
            type="button"
            onClick={() => {
              const w = showBioEnrollPrompt;
              setShowBioEnrollPrompt(null);
              setSignedInWorkerId(w.id);
            }}
            className="w-full py-2 text-xs font-medium text-slate-400 hover:text-slate-600"
          >
            {t('skip_now')}
          </button>
        </div>
      </div>
    );
  }

  // Luxury Welcome Splash after PIN match
  if (welcomeWorker) {
    return (
      <div className="mx-auto max-w-sm pt-10 pb-6">
        <div className="rounded-[36px] border border-black/[0.06] bg-white/95 p-8 shadow-[0_24px_64px_rgba(0,0,0,0.06)] backdrop-blur-2xl text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-blue-700 text-xl font-bold text-white shadow-lg shadow-blue-600/25">
            {welcomeWorker.name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)}
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600">
            {t('brand')} • {t('welcome')}
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            {t('welcome_user')} {welcomeWorker.name}
          </h2>
          <p className="text-xs text-slate-500">{welcomeWorker.role}</p>
        </div>
      </div>
    );
  }

  if (!activeWorker) {
    return (
      <div className="mx-auto max-w-sm pt-4 pb-6">
        <div className="rounded-[36px] border border-black/[0.06] bg-white/95 p-7 shadow-[0_24px_64px_rgba(0,0,0,0.06)] backdrop-blur-2xl space-y-5">
          <div className="flex justify-center">
            <LanguageSwitcher compact />
          </div>

          {/* Luxury Worker Crest (No worker list!) */}
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-lg shadow-blue-600/20">
              <span className="text-xl font-semibold tracking-tight">Z</span>
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-600">
              {t('studio_floor')}
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">{t('welcome')}</h2>
            <p className="text-xs text-slate-500 leading-relaxed">{t('enter_pin')}</p>
          </div>

          {/* 4-Dot Passcode Indicator */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-center gap-4">
              {[0, 1, 2, 3].map((i) => {
                const filled = i < pinInput.length;
                return (
                  <div
                    key={i}
                    className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                      pinError
                        ? 'bg-rose-500 scale-110'
                        : filled
                        ? 'bg-blue-600 scale-110'
                        : 'bg-slate-200'
                    }`}
                  />
                );
              })}
            </div>
            <div className="h-4 text-center text-[11px] font-medium text-rose-600">
              {lockSecsLeft > 0 ? `Locked for ${lockSecsLeft}s` : pinError}
            </div>
          </div>

          {/* Tactile Luxury Keypad */}
          <div className="grid grid-cols-3 gap-2.5 px-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                disabled={lockSecsLeft > 0}
                onClick={() => handlePinDigit(d)}
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F5F7] text-lg font-medium text-slate-900 transition active:scale-95 active:bg-slate-200 hover:bg-slate-200/70 disabled:opacity-40"
              >
                {d}
              </button>
            ))}
            <div className="mx-auto flex h-14 w-14 items-center justify-center" />
            <button
              type="button"
              disabled={lockSecsLeft > 0}
              onClick={() => handlePinDigit('0')}
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F5F7] text-lg font-medium text-slate-900 transition active:scale-95 active:bg-slate-200 hover:bg-slate-200/70 disabled:opacity-40"
            >
              0
            </button>
            <button
              type="button"
              disabled={lockSecsLeft > 0}
              onClick={handlePinBackspace}
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-slate-500 transition active:scale-95 hover:bg-[#F5F5F7] disabled:opacity-40"
            >
              <Delete className="h-5 w-5" />
            </button>
          </div>

          <p className="text-center text-[10px] text-slate-400 leading-relaxed">
            {t('ask_admin_pin')}
          </p>
        </div>
      </div>
    );
  }

  const isClockedIn = activeWorker.shift_status === 'clocked_in';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Compact Worker Bar + Single Larger Clock In/Out Button */}
      <div className="apple-card flex items-center justify-between gap-2 rounded-3xl px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-sm font-bold text-white">
            {activeWorker.name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)}
          </div>
          <div className="truncate">
            <div className="truncate text-sm font-semibold text-slate-900">{activeWorker.name}</div>
            <div className="text-[11px] text-slate-500">{myLogs.length} {t('sent_today_count')}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleToggleSingleShift}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition ${
              isClockedIn
                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                : 'bg-emerald-600 text-white'
            }`}
          >
            {isClockedIn ? (
              <>
                <LogOut className="h-4 w-4 shrink-0" /> {t('clock_out')}
              </>
            ) : (
              <>
                <Play className="h-4 w-4 shrink-0" /> {t('clock_in')}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Rectangular Assigned Work Card (ONLY shown when work is assigned; tap to open details) */}
      {myAssigned.length > 0 && (
        <button
          type="button"
          onClick={() => setShowAssignedModal(true)}
          className="apple-card flex w-full items-center justify-between gap-3 rounded-2xl border-2 border-blue-500/30 p-4 text-left transition hover:ring-2 hover:ring-blue-500/25"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-blue-700">
                {t('assigned_by_owner')} ({myAssigned.length})
              </span>
              <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                {t('new_badge')}
              </span>
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-500">
              {myAssigned[0]?.title || 'Tap to view assigned work, voice & photos'}
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">
            Open →
          </span>
        </button>
      )}

      {/* MAIN SIMPLE WORK CARD: Tap Vehicle -> Record Voice -> Take Photo -> Done/Working -> Send */}
      <form onSubmit={handleSendWork} className="apple-card rounded-3xl p-5 space-y-5">
        {justLoggedBanner && (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {justLoggedBanner}
          </div>
        )}

        {/* 1. Tap Vehicle */}
        <div>
          <div className="mb-2 text-xs font-semibold text-slate-700">{t('step1_vehicle')}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {vehicles.map((v) => {
              const isSelected = Number(selectedVehicleId) === v.id;
              return (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => setSelectedVehicleId(v.id)}
                  className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/80 ring-2 ring-blue-600/20'
                      : 'border-black/[0.06] bg-[#F5F5F7]'
                  }`}
                >
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                    {v.bay_number}
                  </span>
                  <div className="mt-1.5 font-mono text-xs font-bold text-slate-900">
                    {v.plate_number}
                  </div>
                  <div className="truncate w-full text-[11px] text-slate-500">{v.model}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Speak / Record Voice (Primary!) + Optional Short Note */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">{t('step2_voice')}</div>
          <button
            type="button"
            onClick={toggleAudioRecord}
            className={`flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-4 text-sm font-semibold leading-snug text-center transition ${
              isRecording
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-5 w-5 shrink-0" /> {t('tap_stop_voice')} ({recSeconds}s)
              </>
            ) : (
              <>
                <Mic className="h-5 w-5 shrink-0" /> {t('tap_record_voice')}
              </>
            )}
          </button>

          {voiceSegments.length > 0 && (
            <div className="space-y-2">
              {voiceSegments.map((seg, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <AudioPlayerWithStop
                      src={seg}
                      label={voiceSegments.length > 1 ? `Voice Part ${idx + 1}` : 'Recorded Voice'}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoiceSegments((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-full bg-[#F5F5F7] p-2 text-slate-500"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder={t('or_type_note')}
            className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>

        {/* 3. Take Photo */}
        <div>
          <div className="mb-2 text-xs font-semibold text-slate-700">{t('step3_photo')}</div>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoSelected}
            className="hidden"
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelected}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] px-3 py-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-200/70"
            >
              <Camera className="h-5 w-5 shrink-0 text-blue-600" />
              {t('camera')}
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] px-3 py-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-200/70"
            >
              <ImageIcon className="h-5 w-5 shrink-0 text-blue-600" />
              {t('gallery')}
            </button>
          </div>

          {photoData && (
            <div className="relative mt-3 inline-block overflow-hidden rounded-2xl border border-black/[0.08]">
              <img src={photoData} alt="Attached" className="h-28 w-40 object-cover" />
              <button
                type="button"
                onClick={() => setPhotoData('')}
                className="absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* 4. Simple 2-Option Status: Done or Working */}
        <div>
          <div className="mb-2 text-xs font-semibold text-slate-700">{t('step4_status')}</div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setStatus('completed')}
              className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold transition ${
                status === 'completed'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-[#F5F5F7] text-slate-700'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" /> {t('done')}
            </button>
            <button
              type="button"
              onClick={() => setStatus('in_progress')}
              className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-semibold transition ${
                status === 'in_progress'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'bg-[#F5F5F7] text-slate-700'
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" /> {t('working')}
            </button>
          </div>
        </div>

        {/* 5. Big Send Work Button */}
        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 py-4 text-base font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition"
        >
          <Send className="h-5 w-5 shrink-0" />
          {submitting ? t('sending') : t('send_work')}
        </button>
      </form>

      {/* Simple List of Sent Updates Today */}
      <div className="apple-card rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">{t('sent_today')} ({myLogs.length})</h3>
        {myLogs.length === 0 ? (
          <div className="rounded-2xl bg-[#F5F5F7] p-6 text-center text-xs text-slate-400">
            {t('nothing_sent')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {myLogs.map((log) => (
              <div key={log.id} className="rounded-2xl bg-[#F5F5F7] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                      {log.bay_number} • {log.plate_number}
                    </span>
                    <div className="mt-1.5 text-xs font-semibold text-slate-900">{log.task_title}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        log.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {log.status === 'completed' ? 'Done' : 'Working'}
                    </span>
                    <button
                      onClick={() => handleDeleteLog(log.id)}
                      className="rounded-full p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {log.voice_note_data && (
                  <AudioPlayerWithStop src={log.voice_note_data} />
                )}
                {log.photo_data && (
                  <img
                    src={log.photo_data}
                    alt="Sent"
                    className="h-20 w-28 rounded-xl object-cover border border-black/[0.06]"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {/* Owner Passcode Modal to Switch Worker on This Phone */}
      {showSwitchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmOwnerSwitch}
            className="w-full max-w-xs rounded-3xl bg-white p-6 shadow-2xl space-y-4 text-center"
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Owner Approval Required</h3>
              <p className="mt-1 text-xs text-slate-500">
                This phone is locked to {activeWorker.name}. Enter Owner Passcode to switch worker.
              </p>
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={ownerOverridePin}
              onChange={(e) => setOwnerOverridePin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-2xl border border-black/[0.08] bg-[#F5F5F7] py-2.5 text-center font-mono text-lg tracking-[0.4em] text-slate-900 focus:outline-none"
              required
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSwitchModal(false);
                  setOwnerOverridePin('');
                }}
                className="flex-1 rounded-2xl bg-[#F5F5F7] py-2.5 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-2xl bg-slate-900 py-2.5 text-xs font-semibold text-white"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Assigned Work Detail Modal */}
      {showAssignedModal && (
        <div
          onClick={() => setShowAssignedModal(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-blue-700">
                {t('assigned_by_owner')} ({myAssigned.length})
              </h3>
              <button
                onClick={() => setShowAssignedModal(false)}
                className="rounded-full bg-[#F5F5F7] p-2 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {myAssigned.map((a) => (
                <div key={a.id} className="rounded-2xl bg-[#F5F5F7] p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      {a.plate_number && (
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800">
                          {a.bay_number} • {a.plate_number}
                        </span>
                      )}
                      <div className="mt-1 text-sm font-semibold text-slate-900">{a.title}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.updateAssignedWork(a.id, { status: 'completed' });
                        notify('Marked assigned work Done!', 'success');
                        if (myAssigned.length <= 1) setShowAssignedModal(false);
                        await onRefresh();
                      }}
                      className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t('done')}
                    </button>
                  </div>
                  {a.voice_note_data && <AudioPlayerWithStop src={a.voice_note_data} />}
                  {a.images?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {a.images.map((img, i) => (
                        <img
                          key={i}
                          src={img}
                          alt="Assigned"
                          className="h-24 w-32 rounded-xl object-cover border border-black/[0.06]"
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Daily 7:00 PM Alarm Overlay */}
      {alarmRinging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/85 p-5 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-[36px] bg-white p-7 text-center shadow-2xl space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-rose-100 text-rose-600 animate-bounce">
              <BellRing className="h-9 w-9" />
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-rose-600">
                Daily Reminder ({appSettings.alarm_time || '19:00'})
              </div>
              <h3 className="text-xl font-bold text-slate-900">Submit Today&apos;s Work!</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                You have not submitted your work between {appSettings.alarm_window_start || '18:00'} and {appSettings.alarm_time || '19:00'}. Please send your voice/photo update now.
              </p>
            </div>
            <button
              type="button"
              onClick={snoozeWorkerAlarm}
              className="w-full rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              Submit Work Now
            </button>
            <button
              type="button"
              onClick={snoozeWorkerAlarm}
              className="w-full rounded-2xl bg-[#F5F5F7] py-3 text-xs font-semibold text-slate-700"
            >
              Snooze {appSettings.alarm_snooze_mins || 15} mins
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
