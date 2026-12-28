import React, { useState, useRef, useEffect } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';

export default function AudioPlayerWithStop({ src, label }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        } catch {}
      }
    };
  }, [src]);

  function handlePlay() {
    if (!src) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(src);
      audioRef.current.onended = () => setPlaying(false);
      audioRef.current.onerror = () => setPlaying(false);
    }
    audioRef.current.currentTime = 0;
    audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }

  function handleStop() {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {}
    }
    setPlaying(false);
  }

  if (!src) return null;

  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3 py-2 border border-black/[0.06]">
      <div className="flex items-center gap-2 min-w-0">
        <Volume2 className={`h-4 w-4 shrink-0 ${playing ? 'text-blue-600 animate-pulse' : 'text-slate-500'}`} />
        <span className="truncate text-xs font-medium text-slate-700">
          {label || (playing ? 'Playing Audio...' : 'Voice Audio')}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {!playing ? (
          <button
            type="button"
            onClick={handlePlay}
            className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
          >
            <Play className="h-3 w-3" /> Play
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStop}
            className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
          >
            <Square className="h-3 w-3" /> Stop
          </button>
        )}
      </div>
    </div>
  );
}
