// Polyphonic chord recognition from the microphone: chromagram + harmonic templates.
import { chordPcs, chordSymbol, mod12, parseChord, QUALITIES } from './music';

export type Chroma = Float32Array; // 12 bins, normalized (L2)

/**
 * Builds a chromagram from an AnalyserNode frequency frame (dB values).
 * Only spectral peaks well above the local noise floor are counted,
 * weighted by how close they sit to an equal-tempered pitch.
 */
export interface TuningSums {
  c: number;
  s: number;
  w: number;
}

export function computeChroma(spectrumDb: Float32Array, sampleRate: number, fftSize: number, a4 = 440, minHz = 75, maxHz = 2100, tune?: TuningSums): { chroma: Chroma; energy: number } {
  const chroma = new Float32Array(12);
  const binHz = sampleRate / fftSize;
  const kMin = Math.max(2, Math.floor(minHz / binHz));
  const kMax = Math.min(spectrumDb.length - 2, Math.ceil(maxHz / binHz));
  // Noise floor: median dB in range.
  const vals: number[] = [];
  for (let k = kMin; k <= kMax; k += 4) if (Number.isFinite(spectrumDb[k])) vals.push(spectrumDb[k]);
  vals.sort((a, b) => a - b);
  const floor = vals[Math.floor(vals.length * 0.5)] ?? -100;
  let energy = 0;
  // Digital silence (e.g. the first frames after the mic opens) reads as -Infinity dB.
  if (!vals.length) return { chroma, energy };
  for (let k = kMin; k <= kMax; k++) {
    const db = spectrumDb[k];
    if (!(db >= floor + 18) || !Number.isFinite(spectrumDb[k - 1]) || !Number.isFinite(spectrumDb[k + 1])) continue;
    if (db < spectrumDb[k - 1] || db < spectrumDb[k + 1]) continue; // local maximum only
    // Quadratic peak interpolation for a better frequency estimate.
    const a = spectrumDb[k - 1];
    const b = db;
    const c = spectrumDb[k + 1];
    const p = (0.5 * (a - c)) / (a - 2 * b + c || 1);
    const f = (k + p) * binHz;
    const midi = 69 + 12 * Math.log2(f / a4);
    const nearest = Math.round(midi);
    const dev = Math.abs(midi - nearest); // 0..0.5 semitone
    const w = Math.exp(-(dev * dev) / (2 * 0.18 * 0.18));
    const mag = Math.pow(10, (db - floor) / 20);
    if (tune) {
      // Circular statistics of how far peaks sit from the grid (estimates the recording's tuning).
      const ang = 2 * Math.PI * (midi - nearest);
      const tw = Math.sqrt(mag);
      tune.c += tw * Math.cos(ang);
      tune.s += tw * Math.sin(ang);
      tune.w += tw;
    }
    // Slightly de-emphasize very high partials.
    const hiCut = f > 1000 ? 0.6 : 1;
    const v = Math.sqrt(mag) * w * hiCut;
    chroma[mod12(nearest)] += v;
    energy += v;
  }
  normalize(chroma);
  return { chroma, energy };
}

function normalize(v: Float32Array) {
  let n = 0;
  for (let i = 0; i < v.length; i++) n += v[i] * v[i];
  n = Math.sqrt(n);
  if (n > 0) for (let i = 0; i < v.length; i++) v[i] /= n;
}

const templateCache = new Map<string, Float32Array>();

/** Chord template including decaying harmonics of each chord tone (Gómez, 2006). */
export function chordTemplate(symbol: string): Float32Array | null {
  const hit = templateCache.get(symbol);
  if (hit) return hit;
  const chord = parseChord(symbol);
  if (!chord) return null;
  const t = new Float32Array(12);
  const harmonics = [0, 12, 19, 24, 28, 31]; // semitone offsets of harmonics 1..6
  for (const pc of chordPcs(chord)) {
    const rootBoost = pc === chord.root ? 1.25 : 1;
    harmonics.forEach((h, i) => {
      t[mod12(pc + h)] += Math.pow(0.6, i) * rootBoost;
    });
  }
  normalize(t);
  templateCache.set(symbol, t);
  return t;
}

export function similarity(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < 12; i++) s += a[i] * b[i];
  return s;
}

/** Vocabulary for free recognition (songs): majors, minors and sevenths. */
export function vocabulary(withSevenths = true): string[] {
  const out: string[] = [];
  const qs = withSevenths ? ['', 'm', '7', 'm7'] : ['', 'm'];
  for (let r = 0; r < 12; r++) for (const q of qs) out.push(chordSymbol(r, q, undefined, r === 3 || r === 10));
  return out;
}

export interface Match {
  chord: string;
  score: number;
}

export function rankChords(chroma: Chroma, candidates: string[]): Match[] {
  const res: Match[] = [];
  for (const c of candidates) {
    const t = chordTemplate(c);
    if (t) res.push({ chord: c, score: similarity(chroma, t) });
  }
  return res.sort((a, b) => b.score - a.score);
}

/**
 * Checks whether the chroma frame matches the expected chord better than the
 * plausible confusions (same root other quality, neighbours, common chords).
 */
export function verifyChord(chroma: Chroma, target: string): { ok: boolean; score: number; best: string } {
  const t = parseChord(target);
  if (!t) return { ok: false, score: 0, best: '' };
  const rivals = new Set<string>(vocabulary(false));
  for (const q of QUALITIES.slice(0, 8)) rivals.add(chordSymbol(t.root, q.id));
  rivals.add(target);
  const ranked = rankChords(chroma, [...rivals]);
  const mine = ranked.find((r) => r.chord === target)?.score ?? 0;
  const best = ranked[0];
  // Accept when the target is the best, or a near tie with a chord sharing most notes
  // (e.g. G vs G7 when the 7th is weak, Am vs Am7).
  const tie = best.chord !== target && best.score - mine < 0.025 && sharesTriad(best.chord, target);
  return { ok: mine > 0.72 && (best.chord === target || tie), score: mine, best: best.chord };
}

function sharesTriad(a: string, b: string): boolean {
  const ca = parseChord(a);
  const cb = parseChord(b);
  if (!ca || !cb || ca.root !== cb.root) return false;
  const minorA = ca.quality.intervals.includes(3);
  const minorB = cb.quality.intervals.includes(3);
  return minorA === minorB;
}

/** Exponential moving average of chroma frames (keeps recognition stable). */
export class ChromaAverager {
  private acc = new Float32Array(12);
  private has = false;
  constructor(private alpha = 0.35) {}
  push(c: Chroma): Chroma {
    if (!this.has) {
      this.acc.set(c);
      this.has = true;
    } else for (let i = 0; i < 12; i++) this.acc[i] = this.acc[i] * (1 - this.alpha) + c[i] * this.alpha;
    const out = new Float32Array(this.acc);
    normalize(out);
    return out;
  }
  reset() {
    this.has = false;
    this.acc.fill(0);
  }
}

/** Simple onset detector on RMS energy flux, used for rhythm scoring. */
export class OnsetDetector {
  private prev = 0;
  private lastOnset = -1;
  constructor(private ratio = 1.6, private minGap = 0.09, private minRms = 0.02) {}
  push(rms: number, time: number): boolean {
    const isOnset = rms > this.minRms && rms > this.prev * this.ratio && time - this.lastOnset > this.minGap;
    this.prev = this.prev * 0.6 + rms * 0.4;
    if (isOnset) this.lastOnset = time;
    return isOnset;
  }
}
