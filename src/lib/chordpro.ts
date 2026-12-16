// ChordPro-style sheets: "[Am]Letra con [C]acordes", "{Estribillo}" for sections.
import { parseChord, simplifyChord, transposeChord } from './music';

export interface Segment {
  chord?: string;
  text: string;
}

export type SheetLine =
  | { kind: 'section'; name: string }
  | { kind: 'lyric'; segments: Segment[] }
  | { kind: 'blank' };

export interface SheetMeta {
  title?: string;
  artist?: string;
  key?: string;
  capo?: number;
  bpm?: number;
}

const DIRECTIVE = /^\{\s*([^:}]+?)\s*(?::\s*([^}]*))?\}\s*$/;
const SECTION_ALIASES: Record<string, string> = {
  soc: 'Estribillo',
  start_of_chorus: 'Estribillo',
  sov: 'Estrofa',
  start_of_verse: 'Estrofa',
  sob: 'Puente',
  start_of_bridge: 'Puente',
};

export function parseSheet(text: string): { lines: SheetLine[]; meta: SheetMeta } {
  const meta: SheetMeta = {};
  const lines: SheetLine[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const d = DIRECTIVE.exec(line.trim());
    if (d) {
      const key = d[1].toLowerCase();
      const val = (d[2] ?? '').trim();
      if (key === 'title' || key === 't') meta.title = val;
      else if (key === 'artist' || key === 'a' || key === 'subtitle' || key === 'st') meta.artist = val;
      else if (key === 'key') meta.key = val;
      else if (key === 'capo') meta.capo = parseInt(val, 10) || 0;
      else if (key === 'bpm' || key === 'tempo') meta.bpm = parseInt(val, 10) || undefined;
      else if (key.startsWith('eo') || key.startsWith('end_of')) continue;
      else if (SECTION_ALIASES[key]) lines.push({ kind: 'section', name: val || SECTION_ALIASES[key] });
      else if (key === 'c' || key === 'comment') lines.push({ kind: 'section', name: val });
      else lines.push({ kind: 'section', name: d[2] ? `${d[1]} ${val}` : d[1] });
      continue;
    }
    if (!line.trim()) {
      if (lines.length && lines[lines.length - 1].kind !== 'blank') lines.push({ kind: 'blank' });
      continue;
    }
    lines.push({ kind: 'lyric', segments: parseSegments(line) });
  }
  return { lines, meta };
}

function parseSegments(line: string): Segment[] {
  const segs: Segment[] = [];
  const re = /\[([^\]]+)\]/g;
  let last = 0;
  let pending: string | undefined;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const text = line.slice(last, m.index);
    if (text || pending) segs.push({ chord: pending, text });
    pending = m[1].trim();
    last = m.index + m[0].length;
  }
  const tail = line.slice(last);
  if (tail || pending) segs.push({ chord: pending, text: tail });
  return segs;
}

export function mapChords(lines: SheetLine[], fn: (c: string) => string): SheetLine[] {
  return lines.map((l) => (l.kind === 'lyric' ? { ...l, segments: l.segments.map((s) => (s.chord ? { ...s, chord: fn(s.chord) } : s)) } : l));
}

export function transformSheet(lines: SheetLine[], transpose: number, simplified: boolean): SheetLine[] {
  return mapChords(lines, (c) => {
    if (!parseChord(c)) return c;
    let x = c;
    if (simplified) x = simplifyChord(x);
    return transposeChord(x, transpose);
  });
}

/** Transposes every [chord] of a ChordPro text by n semitones. */
export function transposeSheetText(text: string, n: number): string {
  if (!n) return text;
  return text.replace(/\[([^\]]+)\]/g, (m, c: string) => (parseChord(c.trim()) ? `[${transposeChord(c.trim(), n)}]` : m));
}

export function uniqueChords(lines: SheetLine[]): string[] {
  const out: string[] = [];
  for (const l of lines) if (l.kind === 'lyric') for (const s of l.segments) if (s.chord && parseChord(s.chord) && !out.includes(s.chord)) out.push(s.chord);
  return out;
}

export interface ChordRef {
  line: number;
  seg: number;
  chord: string;
}

export function chordSequence(lines: SheetLine[]): ChordRef[] {
  const out: ChordRef[] = [];
  lines.forEach((l, li) => {
    if (l.kind === 'lyric') l.segments.forEach((s, si) => s.chord && parseChord(s.chord) && out.push({ line: li, seg: si, chord: s.chord }));
  });
  return out;
}

// ---------------------------------------------------------------------------
// Import helpers for pasted chord sheets ("chords over lyrics" format).

const CHORD_TOKEN = /^\(?[A-G][#b]?[a-zA-Z0-9+°ø#b]*(\/[A-G][#b]?)?\)?$/;

export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter((t) => t && !/^[|\-/x\d.:]+$/i.test(t));
  return tokens.length > 0 && tokens.every((t) => CHORD_TOKEN.test(t) && !!parseChord(t.replace(/[()]/g, '')));
}

const SECTION_WORDS = /^\s*\[?\(?(intro|verso|verse|estrofa|coro|chorus|estribillo|puente|bridge|outro|final|solo|pre-?coro|pre-?chorus|interludio)[^\]\)]*[\]\)]?:?\s*$/i;

/** Converts a pasted sheet with chords above lyrics into inline ChordPro. */
export function toChordPro(input: string): string {
  const src = input.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  // Already ChordPro? keep it.
  if (src.some((l) => /\[[A-G][#b]?[^\]]*\]\S/.test(l))) return input.trim();
  const out: string[] = [];
  for (let i = 0; i < src.length; i++) {
    const line = src[i];
    if (SECTION_WORDS.test(line)) {
      out.push(`{${line.trim().replace(/^[[(]|[\])]:?$|:$/g, '')}}`);
      continue;
    }
    if (isChordLine(line)) {
      const next = src[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !SECTION_WORDS.test(next)) {
        out.push(mergeChordLine(line, next));
        i++;
      } else {
        out.push(
          line
            .trim()
            .split(/\s+/)
            .filter((t) => parseChord(t.replace(/[()]/g, '')))
            .map((t) => `[${t.replace(/[()]/g, '')}]`)
            .join(' '),
        );
      }
      continue;
    }
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function mergeChordLine(chords: string, lyric: string): string {
  const marks: { pos: number; chord: string }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chords))) {
    const c = m[0].replace(/[()]/g, '');
    if (parseChord(c)) marks.push({ pos: m.index, chord: c });
  }
  let text = lyric;
  if (text.length < chords.length) text = text.padEnd(chords.length, ' ');
  for (let k = marks.length - 1; k >= 0; k--) {
    const { pos, chord } = marks[k];
    text = text.slice(0, pos) + `[${chord}]` + text.slice(pos);
  }
  return text.replace(/\s+$/, '');
}

/** Builds a simple sheet from a detected chord timeline (one line per 4 chords). */
export function timelineToSheet(chords: string[]): string {
  const lines: string[] = [];
  for (let i = 0; i < chords.length; i += 4) lines.push(chords.slice(i, i + 4).map((c) => `[${c}]`).join('    '));
  return lines.join('\n');
}
