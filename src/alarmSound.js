// Shared Alarm Sound Player (Custom uploaded audio OR loud built-in Web Audio API siren)

let activeAudioEl = null;
let activeOscCtx = null;
let activeInterval = null;

export function stopAlarmSound() {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {}
    activeAudioEl = null;
  }
  if (activeInterval) {
    clearInterval(activeInterval);
    activeInterval = null;
  }
  if (activeOscCtx) {
    try {
      activeOscCtx.close();
    } catch {}
    activeOscCtx = null;
  }
}

export function playAlarmSound(customSoundData = '') {
  stopAlarmSound();

  if (customSoundData) {
    try {
      const audio = new Audio(customSoundData);
      audio.loop = true;
      audio.volume = 1.0;
      activeAudioEl = audio;
      audio.play().catch(() => {
        playBuiltInSiren();
      });
      return;
    } catch {
      // Fallback to built-in siren
    }
  }
  playBuiltInSiren();
}

function playBuiltInSiren() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    activeOscCtx = ctx;

    const ringBurst = () => {
      if (!activeOscCtx || activeOscCtx.state === 'closed') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1180, now + 0.18);
      osc.frequency.setValueAtTime(880, now + 0.36);
      osc.frequency.setValueAtTime(1180, now + 0.54);
      gain.gain.setValueAtTime(0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.75);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.76);
    };

    ringBurst();
    activeInterval = setInterval(ringBurst, 950);
  } catch {}
}
