// UI tones and the SoundLab buffers share one audio context and mute control.
import { fileBytes } from './assets.js';
// A part is a tone or a noise: tone and to are the pitch at the start and at the end, noise is the middle of its filter.
// at and long are in seconds, and loud is the strength. hold keeps the strength until the end, and rise is the time to get there.
const SOUNDS = {
  tap: [{ tone: 1150, to: 720, long: 0.035, loud: 0.028 }],
  go: [{ tone: 520, to: 700, long: 0.09, loud: 0.026, rise: 0.012 }],
  open: [{ tone: 587, long: 0.15, loud: 0.02 }, { tone: 880, at: 0.045, long: 0.2, loud: 0.018 }],
  close: [{ tone: 880, long: 0.1, loud: 0.016 }, { tone: 587, at: 0.045, long: 0.16, loud: 0.018 }],
  plop: [{ tone: 340, to: 92, long: .135, loud: .095 }, { tone: 165, to: 123, at: .063, long: .095, loud: .045 },
    { noise: 820, to: 310, long: .036, loud: .026 }],
  put: [{ tone: 210, to: 88, long: 0.12, loud: 0.11 }, { noise: 1100, to: 400, long: 0.04, loud: 0.05 }],
  no: [{ tone: 208, long: 0.13, loud: 0.035, wave: 'triangle' }, { tone: 185, at: 0.11, long: 0.17, loud: 0.035, wave: 'triangle' }],
};

let audio = null, hiss = null, on = (() => { try { return localStorage.getItem('houseapp-sound') !== 'off'; } catch { return true; } })();
let master;
const buffers = new Map(), voices = new Set();
function context() {
  if (!audio) {
    audio = new AudioContext();
    master = audio.createGain();
    master.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  return audio;
}

function buffer(name) {
  if (!buffers.has(name)) {
    const loading = fileBytes(`assets/audio/${name}.wav`).then(data => audio.decodeAudioData(data))
      .catch(() => { buffers.delete(name); return null; });
    buffers.set(name, loading);
  }
  return buffers.get(name);
}

// The caller can fade or cancel a voice even while it is still loading.
export function clip(name, { volume = 1, loop = false, delay = 0, rate = 1 } = {}) {
  if (!on) return;
  try {
    const ctx = context(), gain = ctx.createGain(), source = ctx.createBufferSource();
    const start = ctx.currentTime + delay;
    let stopped = false;
    gain.gain.value = volume;
    source.loop = loop;
    source.playbackRate.value = rate;
    const ready = buffer(name).then(data => {
      if (!data || stopped || !on) { voices.delete(voice); return false; }
      source.buffer = data;
      source.connect(gain).connect(master);
      source.onended = () => { stopped = true; voices.delete(voice); gain.disconnect(); };
      // If a score layer decoded late, join the current beat.
      source.start(Math.max(start, ctx.currentTime), loop ? Math.max(0, ctx.currentTime - start) % data.duration : 0);
      return true;
    });
    const voice = {
      ready,
      level(value, seconds = 0.2) {
        if (!stopped) gain.gain.setTargetAtTime(value, ctx.currentTime, seconds);
      },
      stop() {
        if (stopped) return;
        stopped = true;
        voices.delete(voice);
        if (!source.buffer) return;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
        source.stop(ctx.currentTime + 0.1);
      },
    };
    voices.add(voice);
    return voice;
  } catch { return; } // No audio device. The tour still works.
}

// Decode the small mechanical sounds after the first input, off the loading path.
function prepare() {
  if (!on) return;
  try {
    context();
    for (const action of ['handle', 'open', 'swing', 'close'])
      for (let take = 1; take <= 3; ++take) buffer(`door/${action}-${take}`);
  } catch { /* no sound */ }
}
addEventListener('pointerdown', prepare, { once: true });
addEventListener('keydown', prepare, { once: true });
function noise() {
  if (hiss) return hiss;
  hiss = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return hiss;
}

// Returns { stop() }, or nothing when there is no sound.
export function play(parts, volume = 1) {
  if (!on) return;
  const all = [];
  try {
    context();
    for (const { tone, noise: middle, to, at = 0, long, loud, wave = 'sine', rise = 0.005, filter = 'bandpass', q = 0.8, hold } of parts) {
      const t = audio.currentTime + at, gain = audio.createGain();
      let source;
      if (middle) {
        const f = audio.createBiquadFilter();
        source = audio.createBufferSource();
        source.buffer = noise();
        source.loop = true;
        f.type = filter;
        f.Q.value = q;
        f.frequency.setValueAtTime(middle, t);
        if (to) f.frequency.exponentialRampToValueAtTime(to, t + long);
        source.connect(f).connect(gain);
      } else {
        source = audio.createOscillator();
        source.type = wave;
        source.frequency.setValueAtTime(tone, t);
        if (to) source.frequency.exponentialRampToValueAtTime(to, t + long);
        source.connect(gain);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(loud * volume, t + rise);
      if (hold) gain.gain.setValueAtTime(loud * volume, t + long - 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(rise + 0.01, long));
      gain.connect(master);
      source.start(t);
      source.stop(t + long + 0.03);
      all.push([source, gain.gain]);
    }
  } catch { /* a PC without sound */ }
  return { stop() { try { const now = audio.currentTime; for (const [source, loud] of all) { loud.cancelScheduledValues(now); loud.setTargetAtTime(0, now, 0.05); source.stop(now + 0.35); } } catch { /* it is over */ } } };
}
export const sound = name => { if (SOUNDS[name]) play(SOUNDS[name]); };
export const soundOn = () => on;
export function setSound(value) {
  on = value;
  if (master) master.gain.setTargetAtTime(on ? 1 : 0, audio.currentTime, 0.01);
  if (!on) for (const voice of voices) voice.stop();
  try { localStorage.setItem('houseapp-sound', on ? 'on' : 'off'); } catch { /* a private window */ }
  if (on) { prepare(); sound('tap'); }
}
