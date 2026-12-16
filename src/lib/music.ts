// Music theory helpers: note names, frequencies, chord parsing and naming.

export type Notation = 'en' | 'latin';

export const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LATIN_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const LATIN_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

/** Roots that read more naturally with a flat (Bb, Eb, Ab...). */
const PREFER_FLAT = new Set([1, 3, 8, 10]);

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function midiToFreq(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(freq: number, a4 = 440): number {
  return 69 + 12 * Math.log2(freq / a4);
}

export function centsBetween(freq: number, target: number): number {
  return 1200 * Math.log2(freq / target);
}

export function pcName(pc: number, notation: Notation = 'en', flat = false): string {
  const p = mod12(pc);
  if (notation === 'latin') return (flat ? LATIN_FLAT : LATIN_SHARP)[p];
  return (flat ? FLAT_NAMES : SHARP_NAMES)[p];
}

/** Note with octave, e.g. midi 40 → "E2" / "Mi2". */
export function midiName(midi: number, notation: Notation = 'en'): string {
  const octave = Math.floor(midi / 12) - 1;
  return pcName(mod12(midi), notation, false) + octave;
}

export function parsePc(name: string): number | null {
  const m = /^([A-Ga-g])([#b♯♭]?)/.exec(name.trim());
  if (!m) return null;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1].toUpperCase() as 'C'];
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return mod12(base + acc);
}

// ---------------------------------------------------------------------------
// Chords

export interface ChordQuality {
  id: string; // canonical suffix, '' for major
  label: string; // Spanish label for UI
  intervals: number[]; // semitones from root
  aliases: string[];
}

export const QUALITIES: ChordQuality[] = [
  { id: '', label: 'Mayor', intervals: [0, 4, 7], aliases: ['maj', 'M'] },
  { id: 'm', label: 'Menor', intervals: [0, 3, 7], aliases: ['min', '-', 'mi'] },
  { id: '7', label: 'Séptima', intervals: [0, 4, 7, 10], aliases: ['dom7'] },
  { id: 'maj7', label: 'Séptima mayor', intervals: [0, 4, 7, 11], aliases: ['M7', 'Δ', 'Δ7', 'ma7'] },
  { id: 'm7', label: 'Menor séptima', intervals: [0, 3, 7, 10], aliases: ['min7', '-7', 'mi7'] },
  { id: 'sus2', label: 'Sus 2', intervals: [0, 2, 7], aliases: [] },
  { id: 'sus4', label: 'Sus 4', intervals: [0, 5, 7], aliases: ['sus'] },
  { id: '7sus4', label: '7 sus 4', intervals: [0, 5, 7, 10], aliases: ['7sus'] },
  { id: 'add9', label: 'Add 9', intervals: [0, 4, 7, 2], aliases: ['add2'] },
  { id: '6', label: 'Sexta', intervals: [0, 4, 7, 9], aliases: [] },
  { id: 'm6', label: 'Menor sexta', intervals: [0, 3, 7, 9], aliases: [] },
  { id: '9', label: 'Novena', intervals: [0, 4, 7, 10, 2], aliases: [] },
  { id: 'dim', label: 'Disminuido', intervals: [0, 3, 6], aliases: ['°', 'o'] },
  { id: 'dim7', label: 'Disminuido 7', intervals: [0, 3, 6, 9], aliases: ['°7', 'o7'] },
  { id: 'm7b5', label: 'Semidisminuido', intervals: [0, 3, 6, 10], aliases: ['ø', 'ø7'] },
  { id: 'aug', label: 'Aumentado', intervals: [0, 4, 8], aliases: ['+'] },
  { id: '5', label: 'Quinta (power)', intervals: [0, 7], aliases: [] },
];

const QUALITY_BY_SUFFIX = new Map<string, ChordQuality>();
for (const q of QUALITIES) {
  QUALITY_BY_SUFFIX.set(q.id, q);
  for (const a of q.aliases) QUALITY_BY_SUFFIX.set(a, q);
}

export interface Chord {
  root: number;
  quality: ChordQuality;
  bass?: number; // slash chord bass pitch class
}

/** Parses chord symbols like "Am", "F#m7", "Bb", "D/F#", "Csus4". */
export function parseChord(symbol: string): Chord | null {
  const s = symbol.trim().replace('♯', '#').replace('♭', 'b');
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(s);
  if (!m) return null;
  const root = parsePc(m[1] + m[2]);
  if (root === null) return null;
  const quality = QUALITY_BY_SUFFIX.get(m[3]);
  if (!quality) return null;
  const bass = m[4] ? parsePc(m[4]) ?? undefined : undefined;
  return { root, quality, bass };
}

export function chordPcs(chord: Chord): number[] {
  const pcs = chord.quality.intervals.map((i) => mod12(chord.root + i));
  if (chord.bass !== undefined && !pcs.includes(chord.bass)) pcs.push(chord.bass);
  return pcs;
}

export function chordSymbol(root: number, qualityId: string, bass?: number, flat?: boolean): string {
  const r = (flat ? FLAT_NAMES : SHARP_NAMES)[mod12(root)];
  return r + qualityId + (bass !== undefined ? '/' + (flat ? FLAT_NAMES : SHARP_NAMES)[mod12(bass)] : '');
}

/** Human display: "Am" in English notation, "Lam" in latin notation. */
export function displayChord(symbol: string, notation: Notation): string {
  if (notation === 'en') return symbol;
  const c = parseChord(symbol);
  if (!c) return symbol;
  const flat = /^[A-G]b/.test(symbol);
  const root = (flat ? LATIN_FLAT : LATIN_SHARP)[c.root];
  const bass = c.bass !== undefined ? '/' + (flat ? LATIN_FLAT : LATIN_SHARP)[c.bass] : '';
  return root + c.quality.id + bass;
}

/** Transposes a chord symbol by n semitones keeping its quality. */
export function transposeChord(symbol: string, n: number): string {
  const c = parseChord(symbol);
  if (!c || n === 0) return symbol;
  const flat = /^[A-G]b/.test(symbol);
  const newRoot = mod12(c.root + n);
  const useFlat = flat || (PREFER_FLAT.has(newRoot) && newRoot !== 1 && newRoot !== 6 && newRoot !== 8);
  return chordSymbol(newRoot, c.quality.id, c.bass !== undefined ? mod12(c.bass + n) : undefined, useFlat);
}

/** Simplifies a chord for beginners: drops extensions and slash bass. */
export function simplifyChord(symbol: string): string {
  const c = parseChord(symbol);
  if (!c) return symbol;
  const flat = /^[A-G]b/.test(symbol);
  const minorish = ['m', 'm7', 'm6', 'm7b5', 'dim', 'dim7'].includes(c.quality.id);
  return chordSymbol(c.root, minorish ? 'm' : '', undefined, flat);
}

export const ITALIAN_TEMPO: [number, string][] = [
  [40, 'Grave'],
  [60, 'Largo'],
  [76, 'Adagio'],
  [108, 'Andante'],
  [120, 'Moderato'],
  [156, 'Allegro'],
  [176, 'Vivace'],
  [400, 'Presto'],
];

export function tempoName(bpm: number): string {
  for (const [max, name] of ITALIAN_TEMPO) if (bpm < max) return name;
  return 'Presto';
}

export const INTERVAL_NAMES: Record<number, string> = {
  0: 'Tónica',
  2: '9ª',
  3: '3ª menor',
  4: '3ª mayor',
  5: '4ª',
  6: '5ª disminuida',
  7: '5ª',
  8: '5ª aumentada',
  9: '6ª',
  10: '7ª',
  11: '7ª mayor',
};
