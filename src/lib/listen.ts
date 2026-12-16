// Listening engine for the Studio: recognises the chords of a recording through the mic.
//
// Compared with picking the best template frame by frame, it:
//  - tracks the recording's tuning (many records are not at A=440),
//  - adds a bass chroma so C and Am, or G and Em, are told apart by their bass note,
//  - decodes with a hidden Markov model, so a chord must keep winning to be accepted
//    and the moment it started is dated back to where it really began,
//  - estimates the key and favours the chords that belong to it, and
//  - when the song's chords were found on the internet, listens only for those
//    chords, in the order they usually follow each other, after checking how many
//    semitones the recording sits above or below the chart (capo, other key).
import { chordTemplate, computeChroma, similarity, vocabulary, type Chroma, type TuningSums } from './chroma';
import { mod12, parseChord, transposeChord } from './music';

export interface Features {
  chroma: Chroma;
  bass: Chroma;
  energy: number;
  bassEnergy: number;
  rms: number;
}

/** Computes the features of one spectrum frame. `tune` collects tuning statistics. */
export function extractFeatures(spec: Float32Array, time: Float32Array, sampleRate: number, fftSize: number, a4: number, tune?: TuningSums): Features {
  let rms = 0;
  for (let i = 0; i < time.length; i += 2) rms += time[i] * time[i];
  rms = Math.sqrt(rms / (time.length / 2));
  const { chroma, energy } = computeChroma(spec, sampleRate, fftSize, a4, 75, 2100, tune);
  const low = computeChroma(spec, sampleRate, fftSize, a4, 40, 220);
  return { chroma, bass: low.chroma, energy, bassEnergy: low.energy, rms };
}

// ---------------------------------------------------------------------------
// Key estimation (Krumhansl–Kessler profiles)

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export interface KeyGuess {
  tonic: number;
  minor: boolean;
  confidence: number;
}

function pearson(a: ArrayLike<number>, b: number[], shift: number): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < 12; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= 12;
  mb /= 12;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < 12; i++) {
    const x = a[mod12(i + shift)] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export function estimateKey(acc: ArrayLike<number>): KeyGuess | null {
  const scores: { tonic: number; minor: boolean; r: number }[] = [];
  for (let k = 0; k < 12; k++) {
    scores.push({ tonic: k, minor: false, r: pearson(acc, MAJOR, k) });
    scores.push({ tonic: k, minor: true, r: pearson(acc, MINOR, k) });
  }
  scores.sort((a, b) => b.r - a.r);
  const [best, second] = scores;
  if (best.r < 0.4) return null;
  // The relative key shares every chord, so it does not count as a rival.
  const rival = scores.find((s) => mod12(s.tonic - (s.minor ? 3 : 0) - (best.tonic - (best.minor ? 3 : 0))) !== 0) ?? second;
  return { tonic: best.tonic, minor: best.minor, confidence: best.r - rival.r };
}

/** How expected a chord is in a key (relative major tonic). */
function keyWeight(symbol: string, key: KeyGuess | null): number {
  if (!key) return 1;
  const c = parseChord(symbol);
  if (!c) return 0.1;
  const major = mod12(key.tonic - (key.minor ? 3 : 0));
  const deg = mod12(c.root - major);
  const minorish = c.quality.intervals.includes(3);
  const table: Record<number, number> = minorish ? { 2: 0.85, 4: 0.55, 9: 0.95, 5: 0.2, 0: 0.12, 7: 0.25 } : { 0: 1, 5: 1, 7: 1, 10: 0.35, 2: 0.3, 4: 0.3, 8: 0.25, 3: 0.15 };
  let w = table[deg] ?? 0.07;
  if (key.minor && !minorish && deg === 4) w = 0.8; // the major V of a minor key (E in A minor)
  return c.quality.intervals.length > 3 ? w * 0.75 : w;
}

// ---------------------------------------------------------------------------

export interface ChordChange {
  chord: string;
  t: number;
}

export type ListenMode = 'free' | 'checking' | 'chart';

interface Model {
  states: string[];
  tpl: Float32Array[];
  bassPc: number[];
  logA: Float32Array;
  inChart: boolean[];
}

/** Model constants (exported so offline tests can tune them). */
export const LISTEN_PARAMS = {
  kappa: 28, // how sharply emissions separate chords
  bass: 0.1, // weight of the bass note in the emission
  stay: 0.94, // probability of keeping the chord from one frame (~0.1 s) to the next
};
const MIN_FRAMES_TO_CHECK = 35; // ~3.5 s of music before trusting the chart's key
const FIT_MARGIN = 0.035; // how much worse than free listening the chart may explain the audio
const SMOOTH = 0.5;

function triads(): string[] {
  return vocabulary(false);
}

function sameChord(a: string, b: string): boolean {
  const x = parseChord(a);
  const y = parseChord(b);
  return !!x && !!y && x.root === y.root && x.quality.id === y.quality.id && x.bass === y.bass;
}

export class ChordListener {
  mode: ListenMode = 'free';
  /** Semitones the recording sits above the chart (0 when it matches). */
  offset = 0;
  key: KeyGuess | null = null;
  current: string | null = null;
  /** Estimated tuning of the recording, in semitones from A=440 (±0.5). */
  tuning = 0;

  private readonly latency: number;
  private readonly chartUniq: string[] = [];
  private readonly chartTpl: Float32Array[][] = [];
  private readonly bigrams = new Map<string, Map<string, number>>();
  private readonly unigram = new Map<string, number>();
  private readonly freeVocab: string[];
  private model: Model;
  private alpha: Float64Array | null = null;
  private hist: { t: number; ll: Float32Array }[] = [];
  private lastChangeAt = -Infinity;
  private lastT = -1;
  private pending: { chord: string; n: number } | null = null;
  private smooth: Float32Array | null = null;
  private keyAcc = new Float64Array(12);
  private frames = 0;
  private chartScore = new Float64Array(12);
  private freeScore = 0;
  private checkFrames = 0;

  constructor(opts: { sevenths?: boolean; chart?: string[]; latency?: number } = {}) {
    this.freeVocab = vocabulary(!!opts.sevenths);
    this.latency = opts.latency ?? 0.38;
    const seq = (opts.chart ?? []).filter((c) => parseChord(c));
    for (let i = 0; i < seq.length; i++) {
      const c = seq[i];
      if (!this.chartUniq.includes(c)) this.chartUniq.push(c);
      this.unigram.set(c, (this.unigram.get(c) ?? 0) + 1);
      const n = seq[i + 1];
      if (n && n !== c) {
        const m = this.bigrams.get(c) ?? new Map<string, number>();
        m.set(n, (m.get(n) ?? 0) + 1);
        this.bigrams.set(c, m);
      }
    }
    for (let k = 0; k < 12; k++) this.chartTpl.push(this.chartUniq.map((c) => chordTemplate(transposeChord(c, k))).filter((t): t is Float32Array => !!t));
    if (this.chartUniq.length) this.mode = 'checking';
    this.model = this.build();
  }

  get hasChart(): boolean {
    return this.chartUniq.length > 0;
  }

  /** The chart's chords as they sound in the recording. */
  get chartChords(): string[] {
    return this.chartUniq.map((c) => transposeChord(c, this.offset));
  }

  /** Reference pitch to use for the next frame (follows the recording's tuning). */
  a4(base = 440): number {
    return base * Math.pow(2, this.tuning / 12);
  }

  updateTuning(t: TuningSums) {
    if (!(t.w > 0) || !Number.isFinite(t.c) || !Number.isFinite(t.s)) return;
    const r = Math.hypot(t.c, t.s) / t.w; // how consistent the peaks are (0..1)
    if (r < 0.25) return;
    const resid = Math.atan2(t.s, t.c) / (2 * Math.PI); // semitones, relative to the a4 used
    this.tuning = Math.max(-0.5, Math.min(0.5, this.tuning + 0.08 * resid * Math.min(1, r * 1.5)));
  }

  /** Most likely next chord according to the chart (null in free listening). */
  predictNext(): string | null {
    if (this.mode !== 'chart' || !this.current) return null;
    const here = this.chartUniq.find((c) => sameChord(transposeChord(c, this.offset), this.current!));
    const m = here ? this.bigrams.get(here) : undefined;
    if (!m) return null;
    let best = '';
    let n = 0;
    m.forEach((v, k) => {
      if (v > n) {
        n = v;
        best = k;
      }
    });
    return best ? transposeChord(best, this.offset) : null;
  }

  private build(): Model {
    const chart = this.mode === 'chart';
    const states: string[] = [];
    const inChart: boolean[] = [];
    if (chart) {
      for (const c of this.chartChords) {
        states.push(c);
        inChart.push(true);
      }
      // Chords the chart missed stay possible, but unlikely.
      for (const c of triads()) {
        if (!states.some((s) => sameChord(s, c))) {
          states.push(c);
          inChart.push(false);
        }
      }
    } else {
      for (const c of this.freeVocab) {
        states.push(c);
        inChart.push(false);
      }
    }
    const n = states.length;
    const tpl = states.map((s) => chordTemplate(s) ?? new Float32Array(12));
    const bassPc = states.map((s) => {
      const c = parseChord(s);
      return c ? (c.bass ?? c.root) : 0;
    });
    const logA = new Float32Array(n * n);
    const inside = inChart.filter(Boolean).length;
    const outside = n - inside;
    for (let i = 0; i < n; i++) {
      const w = new Float64Array(n);
      if (chart) {
        const from = inChart[i] ? this.chartUniq[i] : null;
        const big = from ? this.bigrams.get(from) : undefined;
        let inMass = 0;
        for (let j = 0; j < inside; j++) {
          if (j === i) continue;
          const to = this.chartUniq[j];
          w[j] = from ? (big?.get(to) ?? 0) + 0.3 : (this.unigram.get(to) ?? 1);
          inMass += w[j];
        }
        const outShare = from ? 0.05 : 0.15;
        for (let j = 0; j < inside; j++) if (j !== i) w[j] = (w[j] / (inMass || 1)) * (1 - outShare);
        for (let j = inside; j < n; j++) if (j !== i) w[j] = outShare / Math.max(1, outside - (inChart[i] ? 0 : 1));
      } else {
        let mass = 0;
        for (let j = 0; j < n; j++) {
          if (j === i) continue;
          w[j] = keyWeight(states[j], this.key);
          mass += w[j];
        }
        for (let j = 0; j < n; j++) if (j !== i) w[j] /= mass;
      }
      for (let j = 0; j < n; j++) logA[i * n + j] = Math.log(j === i ? LISTEN_PARAMS.stay : (1 - LISTEN_PARAMS.stay) * Math.max(w[j], 1e-6));
    }
    return { states, tpl, bassPc, logA, inChart };
  }

  private rebuild() {
    const prev = this.current;
    this.model = this.build();
    this.alpha = null;
    this.pending = null;
    // Keep the current chord if it still exists, so a rebuild does not create a fake change.
    if (prev && !this.model.states.some((s) => sameChord(s, prev))) this.current = null;
  }

  /**
   * Feeds one frame taken at media time `t` (seconds). Returns a chord change
   * when a new chord has been recognised, with the time it really started.
   */
  push(f: Features, t: number): ChordChange | null {
    if (this.lastT >= 0 && (t < this.lastT - 0.25 || t > this.lastT + 1.5)) {
      // Seek: start the history again at the new position.
      this.hist = [];
      this.current = null;
      this.pending = null;
      this.lastChangeAt = -Infinity;
    }
    this.lastT = t;
    if (!(f.rms >= 0.004) || !(f.energy >= 0.8)) return null;

    // Light smoothing; the model does the rest.
    if (!this.smooth) this.smooth = new Float32Array(f.chroma);
    else for (let i = 0; i < 12; i++) this.smooth[i] = this.smooth[i] * (1 - SMOOTH) + f.chroma[i] * SMOOTH;
    const x = normalized(this.smooth);
    let bmax = 0;
    for (let i = 0; i < 12; i++) bmax = Math.max(bmax, f.bass[i]);
    const useBass = f.bassEnergy > 0.6 && bmax > 0;

    this.frames++;
    for (let i = 0; i < 12; i++) this.keyAcc[i] += x[i];
    if (this.mode !== 'chart' && this.frames % 25 === 0) this.updateKey();
    if (this.hasChart) this.checkChart(x);

    // Emissions.
    const { states, tpl, bassPc, logA } = this.model;
    const n = states.length;
    const ll = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const bassTerm = useBass ? f.bass[bassPc[j]] / bmax - 0.5 : 0;
      ll[j] = LISTEN_PARAMS.kappa * (similarity(x, tpl[j]) + LISTEN_PARAMS.bass * bassTerm);
    }
    this.hist.push({ t, ll });
    if (this.hist.length > 40) this.hist.shift();

    // Forward step in the log domain.
    const next = new Float64Array(n);
    if (!this.alpha || this.alpha.length !== n) {
      for (let j = 0; j < n; j++) next[j] = ll[j];
    } else {
      const a = this.alpha;
      for (let j = 0; j < n; j++) {
        let m = -Infinity;
        for (let i = 0; i < n; i++) m = Math.max(m, a[i] + logA[i * n + j]);
        let s = 0;
        for (let i = 0; i < n; i++) s += Math.exp(a[i] + logA[i * n + j] - m);
        next[j] = ll[j] + m + Math.log(s);
      }
    }
    let mx = -Infinity;
    let best = 0;
    for (let j = 0; j < n; j++) {
      if (next[j] > mx) {
        mx = next[j];
        best = j;
      }
    }
    let z = 0;
    for (let j = 0; j < n; j++) {
      next[j] -= mx;
      z += Math.exp(next[j]);
    }
    this.alpha = next;
    const post = 1 / z;
    const chord = states[best];

    if (this.current && sameChord(chord, this.current)) {
      this.pending = null;
      return null;
    }
    // Accept a new chord once it is clearly the most likely, for two frames in a row.
    if (post < 0.5) return null;
    if (!this.pending || this.pending.chord !== chord) this.pending = { chord, n: 0 };
    this.pending.n++;
    if (this.pending.n < 2 && post < 0.85) return null;

    const start = this.changeTime(best);
    this.current = chord;
    this.pending = null;
    this.lastChangeAt = start;
    return { chord, t: Math.max(0, start - this.latency) };
  }

  private keyVotes = 0;

  /** Re-estimates the key; a change must hold for a few estimates (~7 s) so the label does not flicker. */
  private updateKey() {
    const k = estimateKey(this.keyAcc);
    if (!k || k.confidence <= 0.02) return;
    const cur = this.key;
    if (cur && k.tonic === cur.tonic && k.minor === cur.minor) {
      this.keyVotes = 0;
      return;
    }
    // A relative key (C major / A minor) uses the same chords: be slower to switch between them.
    const relative = !!cur && mod12(k.tonic - (k.minor ? 3 : 0)) === mod12(cur.tonic - (cur.minor ? 3 : 0));
    if (cur && ++this.keyVotes < (relative ? 4 : 2)) return;
    this.keyVotes = 0;
    this.key = k;
    if (!relative) this.rebuild(); // relative keys favour the same chords: no need to rebuild
  }

  /** Walks back while the new chord already beat the previous one: that is where it began. */
  private changeTime(j: number): number {
    const prevIdx = this.current ? this.model.states.findIndex((s) => sameChord(s, this.current!)) : -1;
    let start = this.hist[this.hist.length - 1].t;
    for (let k = this.hist.length - 1; k >= 0; k--) {
      const h = this.hist[k];
      if (h.t <= this.lastChangeAt + 0.3) break;
      const rival = prevIdx >= 0 ? h.ll[prevIdx] : Math.max(...h.ll);
      if (h.ll[j] + 0.4 < rival) break;
      start = h.t;
    }
    return start;
  }

  /** Measures how well the chart explains the audio at each transposition. */
  private checkChart(x: Float32Array) {
    let free = 0;
    for (const c of this.freeVocab) free = Math.max(free, similarity(x, chordTemplate(c)!));
    this.freeScore += free;
    for (let k = 0; k < 12; k++) {
      let b = 0;
      for (const t of this.chartTpl[k]) b = Math.max(b, similarity(x, t));
      this.chartScore[k] += b;
    }
    this.checkFrames++;
    if (this.checkFrames < MIN_FRAMES_TO_CHECK || this.checkFrames % 10) return;
    const n = this.checkFrames;
    // Prefer the chart as written unless another key clearly explains the audio better.
    let k = 0;
    for (let i = 1; i < 12; i++) if (this.chartScore[i] > this.chartScore[k] + 0.006 * n) k = i;
    const fits = (this.chartScore[k] - this.freeScore) / n > -FIT_MARGIN;
    if (fits && (this.mode !== 'chart' || k !== this.offset)) {
      // Do not flip between keys on a hair's difference once settled.
      if (this.mode === 'chart' && this.chartScore[k] - this.chartScore[this.offset] < 0.004 * n) return;
      this.offset = k;
      this.mode = 'chart';
      this.rebuild();
    } else if (!fits && this.mode !== 'free') {
      this.mode = 'free';
      this.rebuild();
    }
  }
}

function normalized(v: Float32Array): Float32Array {
  const out = new Float32Array(v);
  let s = 0;
  for (let i = 0; i < 12; i++) s += out[i] * out[i];
  s = Math.sqrt(s);
  if (s > 0) for (let i = 0; i < 12; i++) out[i] /= s;
  return out;
}
