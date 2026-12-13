// Synthesised sound: every effect and the ambient sea are generated with
// WebAudio oscillators and filtered noise — no audio files, no network.
// The context is created on the first user gesture (browser autoplay rules)
// and a mute toggle persists in localStorage.

let ctx = null;
let master = null;
let ambientStarted = false;
export let muted = typeof localStorage !== 'undefined' && localStorage.getItem('tidebound-muted') === '1';

export function setMuted(value) {
  muted = value;
  try { localStorage.setItem('tidebound-muted', value ? '1' : '0'); } catch { /* private mode */ }
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startAmbient();
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.2, freq = 800, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

/** Rolling surf + a slow two-chord pad in D dorian. Quiet, looped by LFOs. */
function startAmbient() {
  if (!ctx || ambientStarted) return;
  ambientStarted = true;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { // brownish noise for surf
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const surf = ctx.createBufferSource();
  surf.buffer = buffer; surf.loop = true;
  const surfFilter = ctx.createBiquadFilter();
  surfFilter.type = 'lowpass'; surfFilter.frequency.value = 420;
  const surfGain = ctx.createGain(); surfGain.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.028;
  lfo.connect(lfoGain).connect(surfGain.gain);
  surf.connect(surfFilter).connect(surfGain).connect(master);
  surf.start(); lfo.start();

  const chords = [[146.83, 220, 293.66, 349.23], [130.81, 196, 261.63, 329.63]];
  let step = 0;
  const playChord = () => {
    if (!ctx) return;
    const chord = chords[step++ % chords.length];
    for (const f of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = f;
      const g = ctx.createGain();
      const t0 = ctx.currentTime;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.016, t0 + 2.4);
      g.gain.linearRampToValueAtTime(0, t0 + 7.5);
      osc.connect(g).connect(master);
      osc.start(t0); osc.stop(t0 + 7.6);
    }
    setTimeout(playChord, 7000);
  };
  playChord();
}

export const sfx = {
  click() { tone(660, 0.06, { type: 'triangle', gain: 0.08 }); },
  select() { tone(520, 0.09, { type: 'triangle', gain: 0.1, slideTo: 780 }); },
  step() { noise(0.09, { gain: 0.05, freq: 500 }); },
  swing() { noise(0.16, { gain: 0.12, freq: 1400, q: 2 }); },
  hit() { noise(0.14, { gain: 0.22, freq: 300, type: 'lowpass' }); tone(120, 0.16, { type: 'square', gain: 0.1, slideTo: 60 }); },
  crit() { noise(0.2, { gain: 0.26, freq: 900 }); tone(880, 0.22, { type: 'sawtooth', gain: 0.08, slideTo: 220 }); },
  miss() { noise(0.2, { gain: 0.08, freq: 2000, q: 3 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.35, { type: 'sine', gain: 0.09, delay: i * 0.09 })); },
  shield() { tone(392, 0.3, { type: 'triangle', gain: 0.1 }); tone(587, 0.35, { type: 'triangle', gain: 0.08, delay: 0.07 }); },
  death() { tone(220, 0.7, { type: 'sawtooth', gain: 0.09, slideTo: 55 }); noise(0.5, { gain: 0.1, freq: 400, type: 'lowpass' }); },
  splash() { noise(0.45, { gain: 0.16, freq: 700, q: 0.6 }); },
  tide() { noise(1.6, { gain: 0.24, freq: 380, q: 0.5 }); tone(73, 1.8, { type: 'sine', gain: 0.16 }); },
  bell() { tone(196, 2.2, { type: 'sine', gain: 0.2 }); tone(294, 1.6, { type: 'sine', gain: 0.1 }); tone(587, 0.9, { type: 'sine', gain: 0.05 }); },
  boom() { noise(0.6, { gain: 0.3, freq: 160, type: 'lowpass' }); tone(55, 0.6, { type: 'sine', gain: 0.24, slideTo: 32 }); },
  beacon() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.1, delay: i * 0.11 })); },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.1, delay: i * 0.09 })); },
  victory() { [293, 370, 440, 587, 740].forEach((f, i) => tone(f, 0.8, { type: 'triangle', gain: 0.12, delay: i * 0.14 })); },
  defeat() { [220, 208, 196, 147].forEach((f, i) => tone(f, 0.9, { type: 'triangle', gain: 0.11, delay: i * 0.22 })); },
  turn() { tone(440, 0.12, { type: 'triangle', gain: 0.07 }); tone(660, 0.14, { type: 'triangle', gain: 0.07, delay: 0.08 }); },
};
