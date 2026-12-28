import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Image as ImageIcon,
  Volume2,
  CheckCircle2,
  X,
  ClipboardCheck,
} from 'lucide-react';
import { useI18n } from '../i18n';
import AudioPlayerWithStop from './AudioPlayerWithStop';

export default function ReviewTodayPage({ data, onBack }) {
  const { t } = useI18n();
  const { workers = [], workLogs = [], selectedDate } = data;
  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [zoomPhoto, setZoomPhoto] = useState(null);

  const workerSummaries = useMemo(() => {
    return workers.map((w) => {
      const logs = workLogs.filter((l) => l.worker_id === w.id);
      const photos = logs.filter((l) => Boolean(l.photo_data)).length;
      const audios = logs.filter((l) => Boolean(l.voice_note_data)).length;
      const completed = logs.filter((l) => l.status === 'completed').length;
      return {
        worker: w,
        logs,
        photos,
        audios,
        completed,
      };
    });
  }, [workers, workLogs]);

  const activeDetail = useMemo(
    () => workerSummaries.find((s) => s.worker.id === selectedWorkerId) || null,
    [workerSummaries, selectedWorkerId]
  );

  // LEVEL 2: Inside a particular worker's card
  if (activeDetail) {
    const { worker, logs, photos, audios } = activeDetail;
    return (
      <div className="space-y-5">
        <div className="apple-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedWorkerId(null)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t('back_all_workers')}
            </button>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{worker.name}</h2>
              <p className="text-xs text-slate-500">
                {worker.role} • {selectedDate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700">{logs.length} works</span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{photos} photos</span>
            <span className="rounded-full bg-violet-50 px-3 py-1 text-violet-700">{audios} audio</span>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="apple-card rounded-3xl p-10 text-center text-sm text-slate-400">
            No work submitted by {worker.name} on {selectedDate}.
          </div>
        ) : (
          <div className="space-y-3.5">
            {logs.map((log) => (
              <div key={log.id} className="apple-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        {log.bay_number} • {log.plate_number}
                      </span>
                      <span className="text-xs text-slate-500">{log.vehicle_model}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900">{log.task_title}</h3>
                    {log.notes && (
                      <p className="mt-1 text-xs text-slate-600">{log.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        log.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : log.status === 'partial'
                          ? 'bg-violet-100 text-violet-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {log.status === 'in_progress' ? 'Progress' : log.status}
                    </span>
                    <span className="text-[11px] text-slate-400">{log.created_at.slice(11, 16)}</span>
                  </div>
                </div>

                {/* Attached Audio & Image */}
                {(log.voice_note_data || log.photo_data) && (
                  <div className="flex flex-col gap-3 rounded-2xl bg-[#F5F5F7] p-3.5 sm:flex-row sm:items-center">
                    {log.voice_note_data && (
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                          <Volume2 className="h-3.5 w-3.5 text-blue-600" /> Voice Recording
                        </div>
                        <AudioPlayerWithStop src={log.voice_note_data} label={t('voice_recording')} />
                      </div>
                    )}
                    {log.photo_data && (
                      <div>
                        <button
                          type="button"
                          onClick={() => setZoomPhoto(log.photo_data)}
                          className="group relative overflow-hidden rounded-2xl border border-black/[0.08]"
                        >
                          <img
                            src={log.photo_data}
                            alt="Worker attachment"
                            className="h-24 w-36 object-cover transition group-hover:scale-105"
                          />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Photo Lightbox */}
        {zoomPhoto && (
          <div
            onClick={() => setZoomPhoto(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <button
              onClick={() => setZoomPhoto(null)}
              className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            <img src={zoomPhoto} alt="Full view" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          </div>
        )}
      </div>
    );
  }

  // LEVEL 1: Worker Cards Grid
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
              <ClipboardCheck className="h-4 w-4 text-blue-600" />
              {t('review_today_work')}
            </h2>
            <p className="text-xs text-slate-500">
              {t('review_sub')} ({selectedDate}).
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {workerSummaries.map(({ worker, logs, photos, audios, completed }) => (
          <button
            type="button"
            key={worker.id}
            onClick={() => setSelectedWorkerId(worker.id)}
            className="apple-card group flex flex-col justify-between rounded-3xl p-5 text-left transition hover:ring-2 hover:ring-blue-600/25"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-sm font-bold text-white">
                  {worker.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
              </div>

              <div className="mt-3 text-base font-semibold text-slate-900">{worker.name}</div>
              <div className="text-xs text-slate-500">{worker.role}</div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-black/[0.06] pt-3.5 text-center">
              <div className="rounded-2xl bg-[#F5F5F7] py-2">
                <div className="text-sm font-bold text-slate-900">{logs.length}</div>
                <div className="text-[10px] font-medium text-slate-500">Jobs ({completed}✓)</div>
              </div>
              <div className="rounded-2xl bg-[#F5F5F7] py-2">
                <div className="flex items-center justify-center gap-1 text-sm font-bold text-emerald-600">
                  <ImageIcon className="h-3.5 w-3.5" /> {photos}
                </div>
                <div className="text-[10px] font-medium text-slate-500">Photos</div>
              </div>
              <div className="rounded-2xl bg-[#F5F5F7] py-2">
                <div className="flex items-center justify-center gap-1 text-sm font-bold text-blue-600">
                  <Volume2 className="h-3.5 w-3.5" /> {audios}
                </div>
                <div className="text-[10px] font-medium text-slate-500">Audio</div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
