import { usePreferencesStore } from '@/store/usePreferencesStore';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (usePreferencesStore.getState().soundMuted) return null;
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

/**
 * Synthesizes a realistic dual-tone referee pea whistle (like a Fox 40 / Acme Thunderer) via Web Audio API.
 * Zero MP3 assets required — works 100% offline in PWA.
 */
function blowWhistleBurst(ctx: AudioContext, startTime: number, durationSec: number): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const masterGain = ctx.createGain();

  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(2820, startTime);
  osc2.frequency.setValueAtTime(3080, startTime);

  // Pea trill modulation (~38 Hz)
  lfo.frequency.setValueAtTime(38, startTime);
  lfoGain.gain.setValueAtTime(95, startTime);
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);
  lfoGain.connect(osc2.frequency);

  masterGain.gain.setValueAtTime(0.001, startTime);
  masterGain.gain.exponentialRampToValueAtTime(0.14, startTime + 0.025);
  masterGain.gain.setValueAtTime(0.13, Math.max(startTime + 0.03, startTime + durationSec - 0.04));
  masterGain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

  osc1.connect(masterGain);
  osc2.connect(masterGain);
  masterGain.connect(ctx.destination);

  osc1.start(startTime);
  osc2.start(startTime);
  lfo.start(startTime);

  osc1.stop(startTime + durationSec);
  osc2.stop(startTime + durationSec);
  lfo.stop(startTime + durationSec);
}

export function playRefereeWhistle(kind: 'start' | 'end'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (kind === 'start') {
    blowWhistleBurst(ctx, now, 0.36);
  } else {
    // Classic referee full-time / round-end whistle: two short blasts + one long blast
    blowWhistleBurst(ctx, now, 0.16);
    blowWhistleBurst(ctx, now + 0.22, 0.16);
    blowWhistleBurst(ctx, now + 0.45, 0.45);
  }
}

export function playCountdownTick(urgent = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(urgent ? 980 : 660, now);

  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.075);
}

export function playStopFootbusAlert(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Urgent double horn + whistle cue
  [440, 554.37].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now + idx * 0.12);
    gain.gain.setValueAtTime(0.09, now + idx * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.12);
    osc.stop(now + idx * 0.12 + 0.23);
  });
}

export function playVarChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  [587.33, 880].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.11);
    gain.gain.setValueAtTime(0.1, now + idx * 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.11);
    osc.stop(now + idx * 0.11 + 0.19);
  });
}

export function playVictoryFanfare(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + idx * 0.11;
    const dur = idx === notes.length - 1 ? 0.45 : 0.14;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  });
}
