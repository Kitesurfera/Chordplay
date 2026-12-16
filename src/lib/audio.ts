// Web Audio: shared context, plucked-string synth (Karplus-Strong),
// UI sound effects and a sample-accurate metronome scheduler.
import { midiToFreq } from './music';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
  }
  return ctx;
}

/** Must be called from a user gesture on iOS before any sound plays. */
export async function unlockAudio(): Promise<AudioContext> {
  const c = getAudioContext();
  if (c.state !== 'running') {
    try {
      await c.resume();
    } catch {
      /* ignored: some browsers refuse outside a gesture */
    }
  }
  return c;
}

export function setMuted(m: boolean) {
  muted = m;
}

function out(): AudioNode {
  getAudioContext();
  return master!;
}

// ---------------------------------------------------------------------------
// Plucked strings

export type Timbre = 'guitar' | 'ukulele';
const bufferCache = new Map<string, AudioBuffer>();

function pluckBuffer(midi: number, timbre: Timbre): AudioBuffer {
  const key = timbre + midi;
  const hit = bufferCache.get(key);
  if (hit) return hit;
  const c = getAudioContext();
  const sr = c.sampleRate;
  const freq = midiToFreq(midi);
  const seconds = timbre === 'guitar' ? 3.2 : 1.8;
  const len = Math.floor(sr * seconds);
  const buf = c.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  // Loop delay = N (line) + 0.5 (two-point average) + d (all-pass) = exact period,
  // so reference tones are in tune to well under a cent.
  const P = sr / freq;
  let N = Math.floor(P - 0.5);
  let d = P - N - 0.5;
  if (d < 0.15) {
    N -= 1;
    d += 1;
  }
  const C = (1 - d) / (1 + d);
  const line = new Float32Array(N);
  // Excitation: low-passed noise, softer for nylon/ukulele.
  let prev = 0;
  const bright = timbre === 'guitar' ? 0.6 : 0.38;
  for (let i = 0; i < N; i++) {
    prev = prev + bright * (Math.random() * 2 - 1 - prev);
    line[i] = prev;
  }
  const t60 = timbre === 'guitar' ? 4.5 : 2.4;
  const damp = Math.pow(0.001, 1 / (t60 * freq));
  let ptr = 0;
  let prevX = 0;
  let apX1 = 0;
  let apY1 = 0;
  for (let i = 0; i < len; i++) {
    const x = line[ptr];
    data[i] = x;
    const lp = 0.5 * (x + prevX) * damp;
    prevX = x;
    const ap = C * lp + apX1 - C * apY1;
    apX1 = lp;
    apY1 = ap;
    line[ptr] = ap;
    ptr = (ptr + 1) % N;
  }
  // Short attack fade to avoid clicks + slight body resonance via DC removal.
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < len; i++) {
    const y = data[i] - x1 + 0.995 * y1;
    x1 = data[i];
    y1 = y;
    data[i] = y * (i < 64 ? i / 64 : 1);
  }
  bufferCache.set(key, buf);
  return buf;
}

export function pluck(midi: number, when = 0, gain = 0.6, timbre: Timbre = 'guitar', duration?: number) {
  if (muted) return;
  const c = getAudioContext();
  const src = c.createBufferSource();
  src.buffer = pluckBuffer(midi, timbre);
  const g = c.createGain();
  const t = Math.max(c.currentTime, when || c.currentTime);
  g.gain.setValueAtTime(gain, t);
  if (duration) {
    g.gain.setValueAtTime(gain, t + duration);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.15);
  }
  const body = c.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = timbre === 'guitar' ? 180 : 420;
  body.Q.value = 1.2;
  body.gain.value = 4;
  src.connect(body).connect(g).connect(out());
  src.start(t);
  if (duration) src.stop(t + duration + 0.2);
}

/** Strums a chord: down = low→high string, up = high→low. */
export function strum(midis: number[], opts: { when?: number; direction?: 'down' | 'up'; spread?: number; gain?: number; timbre?: Timbre; duration?: number } = {}) {
  const c = getAudioContext();
  const { direction = 'down', spread = 0.022, gain = 0.45, timbre = 'guitar', duration } = opts;
  const start = opts.when ?? c.currentTime + 0.02;
  const order = direction === 'down' ? midis : [...midis].reverse();
  const g = gain / Math.sqrt(Math.max(1, order.length) / 2);
  order.forEach((m, i) => pluck(m, start + i * spread, g * (direction === 'up' ? 0.75 : 1), timbre, duration));
}

export function arpeggio(midis: number[], timbre: Timbre = 'guitar', step = 0.22) {
  const c = getAudioContext();
  const t = c.currentTime + 0.02;
  midis.forEach((m, i) => pluck(m, t + i * step, 0.5, timbre));
}

/** Sustained reference tone for the tuner (plucked, repeated). */
export function referenceTone(midi: number, timbre: Timbre = 'guitar') {
  pluck(midi, 0, 0.8, timbre);
}

// ---------------------------------------------------------------------------
// UI sound effects

function tone(freq: number, when: number, dur: number, type: OscillatorType = 'sine', gain = 0.18) {
  if (muted) return;
  const c = getAudioContext();
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.connect(g).connect(out());
  o.start(when);
  o.stop(when + dur + 0.05);
}

export const sfx = {
  success() {
    const c = getAudioContext();
    const t = c.currentTime + 0.01;
    tone(784, t, 0.18, 'triangle');
    tone(1175, t + 0.09, 0.28, 'triangle');
  },
  error() {
    const c = getAudioContext();
    const t = c.currentTime + 0.01;
    tone(220, t, 0.18, 'sawtooth', 0.06);
    tone(185, t + 0.1, 0.22, 'sawtooth', 0.06);
  },
  tap() {
    const c = getAudioContext();
    tone(1320, c.currentTime + 0.005, 0.05, 'sine', 0.05);
  },
  coin() {
    const c = getAudioContext();
    const t = c.currentTime + 0.01;
    tone(988, t, 0.08, 'square', 0.05);
    tone(1319, t + 0.07, 0.22, 'square', 0.05);
  },
  fanfare() {
    const c = getAudioContext();
    const t = c.currentTime + 0.02;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.1, 0.35, 'triangle', 0.14));
    tone(1319, t + 0.45, 0.6, 'triangle', 0.12);
  },
  inTune() {
    const c = getAudioContext();
    const t = c.currentTime + 0.01;
    tone(1568, t, 0.25, 'sine', 0.1);
    tone(2093, t + 0.06, 0.35, 'sine', 0.08);
  },
};

// ---------------------------------------------------------------------------
// Metronome scheduler (look-ahead, sample accurate)

export interface MetronomeOptions {
  bpm: number;
  beatsPerBar: number;
  subdivision: number; // 1 = quarters, 2 = eighths…
  accent: boolean;
  sound?: 'click' | 'wood' | 'none';
  onTick?: (tick: { beat: number; sub: number; time: number; index: number }) => void;
}

export class Metronome {
  opts: MetronomeOptions;
  private timer: number | null = null;
  private nextTime = 0;
  private index = 0;
  running = false;

  constructor(opts: MetronomeOptions) {
    this.opts = opts;
  }

  update(p: Partial<MetronomeOptions>) {
    this.opts = { ...this.opts, ...p };
  }

  async start() {
    const c = await unlockAudio();
    if (this.running) return;
    this.running = true;
    this.index = 0;
    this.nextTime = c.currentTime + 0.08;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    this.running = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  /** Audio-clock time of the first scheduled tick (useful for sync). */
  get startTime() {
    return this.nextTime;
  }

  private schedule() {
    const c = getAudioContext();
    const { bpm, beatsPerBar, subdivision } = this.opts;
    const step = 60 / bpm / subdivision;
    while (this.nextTime < c.currentTime + 0.12) {
      const perBar = beatsPerBar * subdivision;
      const pos = this.index % perBar;
      const beat = Math.floor(pos / subdivision);
      const sub = pos % subdivision;
      this.click(this.nextTime, beat, sub);
      const tick = { beat, sub, time: this.nextTime, index: this.index };
      const delay = Math.max(0, (this.nextTime - c.currentTime) * 1000);
      window.setTimeout(() => this.running && this.opts.onTick?.(tick), delay);
      this.nextTime += step;
      this.index++;
    }
  }

  private click(time: number, beat: number, sub: number) {
    if (muted || this.opts.sound === 'none') return;
    const c = getAudioContext();
    const accent = this.opts.accent && beat === 0 && sub === 0;
    const o = c.createOscillator();
    const g = c.createGain();
    const wood = this.opts.sound === 'wood';
    o.type = wood ? 'triangle' : 'square';
    o.frequency.value = sub > 0 ? 900 : accent ? (wood ? 1400 : 1760) : wood ? 1000 : 1240;
    const peak = sub > 0 ? 0.08 : accent ? 0.32 : 0.2;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (wood ? 0.06 : 0.035));
    o.connect(g).connect(out());
    o.start(time);
    o.stop(time + 0.08);
  }
}
