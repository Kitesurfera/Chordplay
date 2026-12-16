// Instruments, tunings and chord shapes (curated + generated).
import { chordPcs, mod12, parseChord } from './music';

export type InstrumentId = 'guitar' | 'ukulele';

export interface Tuning {
  id: string;
  name: string;
  /** MIDI notes from the lowest-pitched string position (6th on guitar, 4th on uke) to the 1st string. */
  notes: number[];
}

export interface Instrument {
  id: InstrumentId;
  name: string;
  strings: number;
  frets: number;
  tunings: Tuning[];
}

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  guitar: {
    id: 'guitar',
    name: 'Guitarra',
    strings: 6,
    frets: 15,
    tunings: [
      { id: 'standard', name: 'Estándar (E A D G B E)', notes: [40, 45, 50, 55, 59, 64] },
      { id: 'dropd', name: 'Drop D (D A D G B E)', notes: [38, 45, 50, 55, 59, 64] },
      { id: 'halfdown', name: 'Medio tono abajo (Eb)', notes: [39, 44, 49, 54, 58, 63] },
      { id: 'openg', name: 'Open G (D G D G B D)', notes: [38, 43, 50, 55, 59, 62] },
      { id: 'dadgad', name: 'DADGAD', notes: [38, 45, 50, 55, 57, 62] },
      { id: 'opend', name: 'Open D (D A D F# A D)', notes: [38, 45, 50, 54, 57, 62] },
    ],
  },
  ukulele: {
    id: 'ukulele',
    name: 'Ukelele',
    strings: 4,
    frets: 12,
    tunings: [
      { id: 'standard', name: 'Estándar (G C E A)', notes: [67, 60, 64, 69] },
      { id: 'lowg', name: 'Sol grave (low G)', notes: [55, 60, 64, 69] },
      { id: 'baritone', name: 'Barítono (D G B E)', notes: [50, 55, 59, 64] },
      { id: 'd', name: 'Re (A D F# B)', notes: [69, 62, 66, 71] },
    ],
  },
};

export function getTuning(inst: InstrumentId, id: string): Tuning {
  return INSTRUMENTS[inst].tunings.find((t) => t.id === id) ?? INSTRUMENTS[inst].tunings[0];
}

/** -1 = muted, 0 = open, n = fret. Indexed like Tuning.notes. */
export interface ChordShape {
  frets: number[];
  fingers: number[]; // 0 = none
  barre?: { fret: number; from: number; to: number }; // string indexes (inclusive)
  baseFret: number; // first fret shown in the diagram
}

type Curated = Record<string, [string, string][]>; // symbol → [frets, fingers][]

// Frets written low→high string, 'x' muted. Fingers 0 = open/none.
const GUITAR_CURATED: Curated = {
  C: [['x32010', '032010']],
  D: [['xx0232', '000132']],
  E: [['022100', '023100']],
  F: [['133211', '134211'], ['xx3211', '003211']],
  G: [['320003', '210003'], ['320033', '210034']],
  A: [['x02220', '001230']],
  B: [['x24442', '012341']],
  Bb: [['x13331', '012341']],
  Am: [['x02210', '002310']],
  Bm: [['x24432', '013421'], ['xx4432', '003421']],
  Cm: [['x35543', '013421']],
  Dm: [['xx0231', '000231']],
  Em: [['022000', '023000']],
  Fm: [['133111', '134111']],
  Gm: [['355333', '134111']],
  'F#m': [['244222', '134111']],
  'C#m': [['x46654', '013421']],
  'G#m': [['466444', '134111']],
  A7: [['x02020', '002030']],
  B7: [['x21202', '021304']],
  C7: [['x32310', '032410']],
  D7: [['xx0212', '000213']],
  E7: [['020100', '020100']],
  F7: [['131211', '131211']],
  G7: [['320001', '320001']],
  Am7: [['x02010', '002010']],
  Dm7: [['xx0211', '000211']],
  Em7: [['022030', '012030'], ['020000', '020000']],
  Bm7: [['x24232', '013121']],
  Cmaj7: [['x32000', '032000']],
  Dmaj7: [['xx0222', '000111']],
  Fmaj7: [['xx3210', '003210']],
  Gmaj7: [['320002', '320001']],
  Amaj7: [['x02120', '002130']],
  Emaj7: [['021100', '031200']],
  Dsus2: [['xx0230', '000130']],
  Dsus4: [['xx0233', '000134']],
  Asus2: [['x02200', '001200']],
  Asus4: [['x02230', '001240']],
  Esus4: [['022200', '023400']],
  Cadd9: [['x32033', '021034']],
  Gsus4: [['330013', '230014']],
  E5: [['022xxx', '013000']],
  A5: [['x022xx', '001300']],
};

// Ukulele frets written G C E A (4th → 1st string).
const UKULELE_CURATED: Curated = {
  C: [['0003', '0003']],
  D: [['2220', '1230']],
  E: [['1402', '1402'], ['4442', '2341']],
  F: [['2010', '2010']],
  G: [['0232', '0132']],
  A: [['2100', '2100']],
  B: [['4322', '3211']],
  Bb: [['3211', '3211']],
  Cm: [['0333', '0111']],
  Dm: [['2210', '2310']],
  Em: [['0432', '0321']],
  Fm: [['1013', '1024']],
  Gm: [['0231', '0231']],
  Am: [['2000', '2000']],
  Bm: [['4222', '3111']],
  'F#m': [['2120', '2130']],
  'C#m': [['1104', '1104']],
  C7: [['0001', '0001']],
  D7: [['2223', '1112']],
  E7: [['1202', '1203']],
  F7: [['2313', '2314']],
  G7: [['0212', '0213']],
  A7: [['0100', '0100']],
  B7: [['2322', '1211']],
  Am7: [['0000', '0000']],
  Dm7: [['2213', '2314']],
  Em7: [['0202', '0102']],
  Cmaj7: [['0002', '0001']],
  Fmaj7: [['2413', '2413']],
  Gmaj7: [['0222', '0111']],
  Dsus4: [['0230', '0120']],
  Csus4: [['0013', '0013']],
  Gsus4: [['0233', '0123']],
  Asus4: [['2200', '1200']],
  Dsus2: [['2200', '1200']],
  Asus2: [['2452', '1341']],
};

function parseShapeString(frets: string, fingers: string): ChordShape {
  const f = frets.split('').map((c) => (c === 'x' ? -1 : parseInt(c, 36)));
  const fg = fingers.split('').map((c) => parseInt(c, 10) || 0);
  return finalizeShape(f, fg);
}

function finalizeShape(frets: number[], fingers: number[]): ChordShape {
  const fretted = frets.filter((x) => x > 0);
  const max = fretted.length ? Math.max(...fretted) : 0;
  const min = fretted.length ? Math.min(...fretted) : 0;
  const baseFret = max <= 4 ? 1 : min;
  // Barre: the same finger used on several strings at the same fret.
  let barre: ChordShape['barre'];
  const byFinger = new Map<number, number[]>();
  fingers.forEach((fg, i) => {
    if (fg > 0 && frets[i] > 0) byFinger.set(fg, [...(byFinger.get(fg) ?? []), i]);
  });
  for (const [, idxs] of byFinger) {
    if (idxs.length >= 2) {
      const fret = frets[idxs[0]];
      if (idxs.every((i) => frets[i] === fret)) {
        barre = { fret, from: Math.min(...idxs), to: Math.max(...idxs) };
        break;
      }
    }
  }
  return { frets, fingers, barre, baseFret };
}

const ENHARMONIC: Record<string, string> = { 'A#': 'Bb', Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', Eb: 'D#', Ab: 'G#', Bb: 'A#', 'C#': 'Db', 'F#': 'Gb' };

function curatedFor(inst: InstrumentId, symbol: string): ChordShape[] {
  const db = inst === 'guitar' ? GUITAR_CURATED : UKULELE_CURATED;
  const m = /^([A-G][#b]?)(.*)$/.exec(symbol);
  if (!m) return [];
  const alt = ENHARMONIC[m[1]] ? ENHARMONIC[m[1]] + m[2] : null;
  const list = db[symbol] ?? (alt ? db[alt] : undefined);
  return list ? list.map(([f, g]) => parseShapeString(f, g)) : [];
}

// ---------------------------------------------------------------------------
// Voicing generator: finds playable shapes for any chord on any tuning.

interface Candidate {
  frets: number[];
  score: number;
}

export function generateShapes(symbol: string, tuning: number[], inst: InstrumentId, max = 6): ChordShape[] {
  const chord = parseChord(symbol);
  if (!chord) return [];
  const pcs = chordPcs(chord);
  const root = chord.bass ?? chord.root;
  const required = new Set(pcs);
  // With 4+ note chords the fifth may be omitted.
  if (pcs.length >= 4) required.delete(mod12(chord.root + 7));
  const n = tuning.length;
  const allowMute = inst === 'guitar';
  const results: Candidate[] = [];
  const seen = new Set<string>();

  for (let base = 0; base <= 9; base++) {
    const lo = Math.max(1, base);
    const hi = base + 3;
    const options: number[][] = tuning.map((open) => {
      const o: number[] = [];
      if (pcs.includes(mod12(open))) o.push(0);
      for (let f = lo; f <= hi; f++) if (pcs.includes(mod12(open + f))) o.push(f);
      if (allowMute) o.push(-1);
      return o;
    });
    const cur: number[] = new Array(n).fill(-1);
    const walk = (i: number) => {
      if (i === n) {
        evaluate(cur.slice());
        return;
      }
      for (const f of options[i]) {
        cur[i] = f;
        walk(i + 1);
      }
    };
    const evaluate = (frets: number[]) => {
      const key = frets.join(',');
      if (seen.has(key)) return;
      const sounding = frets.map((f, i) => (f >= 0 ? tuning[i] + f : -1));
      const played = sounding.filter((x) => x >= 0);
      if (inst === 'guitar') {
        if (played.length < Math.min(4, pcs.length + 1)) return;
        // Mutes only on the bass side, contiguous.
        const firstPlayed = frets.findIndex((f) => f >= 0);
        if (frets.slice(firstPlayed).some((f) => f < 0)) return;
        if (firstPlayed > 2) return;
      } else if (played.length < n) return;
      const have = new Set(played.map(mod12));
      for (const r of required) if (!have.has(r)) return;
      const fretted = frets.filter((f) => f > 0);
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (span > 3) return;
      const fingers = countFingers(frets);
      if (fingers > 4) return;
      const lowest = Math.min(...played);
      let score = span * 1.2 + fingers * 0.8 + (fretted.length ? Math.min(...fretted) : 0) * 0.35;
      if (inst === 'guitar' && mod12(lowest) !== root) score += 6;
      score += frets.filter((f) => f < 0).length * 0.6;
      score -= frets.filter((f) => f === 0).length * 0.25;
      seen.add(key);
      results.push({ frets, score });
    };
    walk(0);
  }
  results.sort((a, b) => a.score - b.score);
  return results.slice(0, max).map((c) => finalizeShape(c.frets, assignFingers(c.frets)));
}

function countFingers(frets: number[]): number {
  const fretted = frets.map((f, i) => [f, i] as const).filter(([f]) => f > 0);
  if (!fretted.length) return 0;
  const minF = Math.min(...fretted.map(([f]) => f));
  const atMin = fretted.filter(([f]) => f === minF);
  if (atMin.length >= 2 && canBarre(frets, minF, atMin[0][1])) {
    return 1 + fretted.filter(([f]) => f > minF).length;
  }
  return fretted.length;
}

function canBarre(frets: number[], fret: number, from: number): boolean {
  for (let i = from; i < frets.length; i++) if (frets[i] >= 0 && frets[i] < fret) return false;
  return true;
}

function assignFingers(frets: number[]): number[] {
  const fingers = new Array(frets.length).fill(0);
  const fretted = frets.map((f, i) => [f, i] as const).filter(([f]) => f > 0);
  if (!fretted.length) return fingers;
  const minF = Math.min(...fretted.map(([f]) => f));
  const atMin = fretted.filter(([f]) => f === minF);
  let next = 1;
  let rest = fretted;
  if (atMin.length >= 2 && canBarre(frets, minF, atMin[0][1])) {
    atMin.forEach(([, i]) => (fingers[i] = 1));
    rest = fretted.filter(([f]) => f > minF);
    next = 2;
  }
  rest
    .slice()
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .forEach(([f, i]) => {
      // Keep the finger roughly on its fret: index→minF, middle→+1...
      const ideal = Math.min(4, Math.max(next, 1 + (f - minF)));
      fingers[i] = ideal;
      next = ideal + 1;
    });
  return fingers;
}

const shapeCache = new Map<string, ChordShape[]>();

/** All shapes for a chord: curated first (standard tuning only), then generated. */
export function getShapes(inst: InstrumentId, symbol: string, tuning?: number[]): ChordShape[] {
  const t = tuning ?? INSTRUMENTS[inst].tunings[0].notes;
  const standard = t.join(',') === INSTRUMENTS[inst].tunings[0].notes.join(',');
  const key = inst + '|' + symbol + '|' + t.join(',');
  const hit = shapeCache.get(key);
  if (hit) return hit;
  const curated = standard ? curatedFor(inst, symbol) : [];
  const generated = generateShapes(symbol, t, inst, 6);
  const all = [...curated];
  for (const g of generated) {
    if (!all.some((c) => c.frets.join() === g.frets.join())) all.push(g);
  }
  const out = all.slice(0, 6);
  shapeCache.set(key, out);
  return out;
}

export function shapeMidis(shape: ChordShape, tuning: number[]): number[] {
  return shape.frets.map((f, i) => (f >= 0 ? tuning[i] + f : -1)).filter((x) => x >= 0);
}

/** Rough difficulty of a shape for a beginner (0 easy … 10 hard). */
export function shapeDifficulty(shape: ChordShape): number {
  const fretted = shape.frets.filter((f) => f > 0);
  const fingers = new Set(shape.fingers.filter((f) => f > 0)).size;
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
  return fingers * 1.2 + (fingers >= 4 ? 1.5 : 0) + span + (shape.barre ? 4 : 0) + (shape.baseFret > 1 ? 1.5 : 0);
}

export function chordDifficulty(inst: InstrumentId, symbol: string): number {
  const shapes = getShapes(inst, symbol);
  return shapes.length ? Math.min(...shapes.map(shapeDifficulty)) : 12;
}

/** Strings shown as letters for the headstock, e.g. ["E","A","D","G","B","E"]. */
export function stringLabels(notes: number[]): string[] {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  return notes.map((n) => names[mod12(n)]);
}

/** Chords used by beginner games for each instrument, easiest first. */
export const STARTER_CHORDS: Record<InstrumentId, string[]> = {
  guitar: ['Em', 'Am', 'C', 'G', 'D', 'E', 'A', 'Dm', 'E7', 'A7', 'D7', 'G7', 'C7', 'Am7', 'Em7', 'F', 'Bm', 'B7'],
  ukulele: ['C', 'Am', 'F', 'G', 'Em', 'Dm', 'A', 'D', 'G7', 'C7', 'A7', 'E7', 'Am7', 'Gm', 'Bb', 'E', 'Bm', 'D7'],
};
