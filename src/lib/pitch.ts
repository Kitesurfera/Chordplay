// Monophonic pitch detection (YIN) for the tuner and string-by-string checks.

export interface PitchResult {
  freq: number; // Hz, 0 when nothing reliable
  clarity: number; // 0..1
  rms: number;
}

let diff: Float32Array | null = null;

/**
 * YIN (de Cheveigné & Kawahara, 2002) with parabolic interpolation.
 * minFreq/maxFreq bound the search to the instrument's range so it stays cheap.
 */
export function detectPitch(buf: Float32Array, sampleRate: number, minFreq = 60, maxFreq = 1400, threshold = 0.12): PitchResult {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.006) return { freq: 0, clarity: 0, rms };

  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  const tauMax = Math.min(Math.floor(sampleRate / minFreq), Math.floor(buf.length / 2));
  const W = buf.length - tauMax;
  if (!diff || diff.length < tauMax + 1) diff = new Float32Array(tauMax + 1);
  const d = diff;

  // Difference function.
  for (let tau = tauMin; tau <= tauMax; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const delta = buf[i] - buf[i + tau];
      sum += delta * delta;
    }
    d[tau] = sum;
  }
  // Cumulative mean normalized difference.
  let running = 0;
  for (let tau = 1; tau < tauMin; tau++) {
    let sum = 0;
    for (let i = 0; i < W; i++) {
      const delta = buf[i] - buf[i + tau];
      sum += delta * delta;
    }
    running += sum;
  }
  for (let tau = tauMin; tau <= tauMax; tau++) {
    running += d[tau];
    d[tau] = running > 0 ? (d[tau] * tau) / running : 1;
  }
  // Absolute threshold: first dip below threshold, then walk to its minimum.
  let tauEst = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (d[tau] < threshold) {
      while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++;
      tauEst = tau;
      break;
    }
  }
  if (tauEst < 0) {
    // Fall back to the global minimum if it is reasonably clear.
    let best = tauMin;
    for (let tau = tauMin; tau <= tauMax; tau++) if (d[tau] < d[best]) best = tau;
    if (d[best] > 0.3) return { freq: 0, clarity: 0, rms };
    tauEst = best;
  }
  // Parabolic interpolation.
  let better = tauEst;
  if (tauEst > tauMin && tauEst < tauMax) {
    const s0 = d[tauEst - 1];
    const s1 = d[tauEst];
    const s2 = d[tauEst + 1];
    const den = 2 * (2 * s1 - s2 - s0);
    if (den !== 0) better = tauEst + (s2 - s0) / den;
  }
  return { freq: sampleRate / better, clarity: Math.max(0, 1 - d[tauEst]), rms };
}

/** Rolling median smoother that resets when the pitch jumps by more than a semitone-ish. */
export class PitchSmoother {
  private hist: number[] = [];
  constructor(private size = 5) {}
  push(freq: number): number {
    if (freq <= 0) return 0;
    const last = this.hist[this.hist.length - 1];
    if (last && Math.abs(1200 * Math.log2(freq / last)) > 80) this.hist = [];
    this.hist.push(freq);
    if (this.hist.length > this.size) this.hist.shift();
    const s = [...this.hist].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }
  reset() {
    this.hist = [];
  }
}
