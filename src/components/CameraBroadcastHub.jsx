import React, { useState, useRef, useEffect } from 'react';
import { Video, Radio, Camera, Film, Plus, Trash2, Link2, MonitorPlay } from 'lucide-react';
import { api } from '../api';

export default function CameraBroadcastHub({ data, onRefresh, notify }) {
  const { cameras, broadcasts, vehicles } = data;
  const [webcamActive, setWebcamActive] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [showNewCam, setShowNewCam] = useState(false);
  const [newCam, setNewCam] = useState({
    name: '',
    bay_number: 'Bay 6',
    stream_url: '',
    stream_type: 'simulated',
    vehicle_id: '',
  });

  useEffect(() => {
    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function toggleLocalWebcam() {
    if (webcamActive) {
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      setWebcamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setWebcamActive(true);
      notify('Local webcam connected', 'success');
    } catch {
      notify('Could not access browser webcam.', 'error');
    }
  }

  async function handleAddCamera(e) {
    e.preventDefault();
    try {
      await api.createCamera(newCam);
      setNewCam({ name: '', bay_number: 'Bay 6', stream_url: '', stream_type: 'simulated', vehicle_id: '' });
      setShowNewCam(false);
      notify('Camera bay added', 'success');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteBroadcast(id) {
    await api.deleteBroadcast(id);
    notify('Broadcast removed', 'success');
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <div className="apple-card flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 sm:p-6">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Video className="h-5 w-5 text-rose-500" />
            Cameras & Broadcasts
          </h2>
          <p className="text-xs text-slate-500">
            Monitor all bays live, connect IP cameras or webcams, and review recorded broadcasts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={toggleLocalWebcam}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
              webcamActive
                ? 'bg-rose-600 text-white'
                : 'bg-[#F5F5F7] text-slate-800 hover:bg-slate-200'
            }`}
          >
            <Camera className="h-4 w-4" />
            {webcamActive ? 'Stop Webcam' : 'Test Webcam'}
          </button>
          <button
            onClick={() => setShowNewCam((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Camera
          </button>
        </div>
      </div>

      {showNewCam && (
        <form onSubmit={handleAddCamera} className="apple-card rounded-3xl p-5 grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input
            type="text"
            placeholder="Camera Name"
            value={newCam.name}
            onChange={(e) => setNewCam({ ...newCam, name: e.target.value })}
            className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
            required
          />
          <input
            type="text"
            placeholder="Bay (e.g. Bay 6)"
            value={newCam.bay_number}
            onChange={(e) => setNewCam({ ...newCam, bay_number: e.target.value })}
            className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
            required
          />
          <input
            type="text"
            placeholder="Stream URL (optional)"
            value={newCam.stream_url}
            onChange={(e) => setNewCam({ ...newCam, stream_url: e.target.value })}
            className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
          />
          <select
            value={newCam.vehicle_id}
            onChange={(e) => setNewCam({ ...newCam, vehicle_id: e.target.value })}
            className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] px-3.5 py-2 text-xs text-slate-900"
          >
            <option value="">Link Vehicle</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>{v.plate_number}</option>
            ))}
          </select>
          <button type="submit" className="rounded-2xl bg-blue-600 py-2 text-xs font-semibold text-white">
            Save Camera
          </button>
        </form>
      )}

      {webcamActive && (
        <div className="apple-card rounded-3xl p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-rose-600">
            <Radio className="h-3.5 w-3.5 animate-pulse" /> Live Webcam
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="aspect-video max-h-80 w-full rounded-2xl bg-black object-cover" />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cameras.map((cam) => (
          <div key={cam.id} className="apple-card overflow-hidden rounded-3xl">
            <div className="relative aspect-video bg-slate-900 p-4 flex flex-col justify-between">
              {cam.stream_url && cam.stream_type !== 'simulated' && (
                <img src={cam.stream_url} alt={cam.name} className="absolute inset-0 h-full w-full object-cover opacity-85" />
              )}
              <div className="relative z-10 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  <Radio className="h-3 w-3 animate-pulse" /> {cam.status.toUpperCase()}
                </span>
                <span className="rounded-full bg-black/50 px-2.5 py-0.5 font-mono text-[10px] text-white backdrop-blur-md">
                  {cam.bay_number}
                </span>
              </div>
              <div className="relative z-10">
                <div className="text-sm font-semibold text-white">{cam.name}</div>
                <div className="text-xs text-slate-300">{cam.last_event || 'Monitoring bay'}</div>
              </div>
            </div>
            <div className="flex items-center justify-between bg-white px-4 py-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600">
                <Link2 className="h-3.5 w-3.5 text-blue-600" />
                {cam.plate_number ? `${cam.plate_number} (${cam.vehicle_model})` : 'No vehicle linked'}
              </span>
              <span className="text-[11px] font-medium text-slate-400">{cam.stream_type}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="apple-card rounded-3xl p-5 sm:p-6">
        <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
          <Film className="h-4 w-4 text-blue-600" />
          Recorded Broadcasts ({broadcasts.length})
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {broadcasts.map((b) => (
            <div key={b.id} className="flex items-start justify-between gap-3 rounded-2xl bg-[#F5F5F7] p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <MonitorPlay className="h-4 w-4 text-blue-600" />
                  <span className="text-sm font-semibold text-slate-900">{b.title}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {b.camera_name} • {b.recorded_at} • {Math.floor(b.duration_secs / 60)}m {b.duration_secs % 60}s
                </div>
                {b.notes && <p className="text-xs text-slate-600">{b.notes}</p>}
                {b.plate_number && (
                  <span className="inline-block rounded-full bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {b.plate_number}
                  </span>
                )}
              </div>
              <button
                onClick={() => handleDeleteBroadcast(b.id)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-rose-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
