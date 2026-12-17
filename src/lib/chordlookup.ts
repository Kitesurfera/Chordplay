// Finds the chords of a song on the internet, quietly, when it is picked in the app.
//
// Source: Chordonomicon (ailsntua/Chordonomicon on Hugging Face), an open dataset of
// ~680,000 chord progressions with song sections and Spotify track IDs, licensed
// CC BY-NC 4.0. It holds chords only (no lyrics), so nothing copyrighted is copied.
// Lookups go by Spotify track ID; YouTube picks are matched to Spotify with the user's
// own Spotify connection, when there is one.
import { chordPcs, chordSymbol, mod12, parseChord, transposeChord } from './music';
import { estimateKey } from './listen';
import { isSpotifyConnected, spotify, type SpotifyTrack } from './spotify';

export interface ChartSection {
  name: string;
  chords: string[];
}

export interface SongChart {
  sections: ChartSection[];
  spotifyId: string;
  source: 'chordonomicon';
}

export const CHART_CREDIT = { name: 'Chordonomicon', license: 'CC BY-NC 4.0', url: 'https://huggingface.co/datasets/ailsntua/Chordonomicon' };

const DATASET = 'https://datasets-server.huggingface.co/filter?dataset=ailsntua%2FChordonomicon&config=default&split=train';

// ---------------------------------------------------------------------------
// Parsing the dataset's chord strings: "<verse_1> C Amin Fs7 D/Fs Csus4 Eno3d ..."

/** Dataset quality → the app's chord suffixes (extensions folded into playable shapes). */
const QUALITY_MAP: Record<string, string> = {
  '': '',
  min: 'm',
  '7': '7',
  min7: 'm7',
  maj7: 'maj7',
  no3d: '5',
  sus4: 'sus4',
  sus2: 'sus2',
  '7sus4': '7sus4',
  add9: 'add9',
  add13: '6',
  '6': '6',
  min6: 'm6',
  minadd13: 'm6',
  '9': '9',
  '11': '7',
  '13': '7',
  '7b9': '7',
  dim: 'dim',
  dim7: 'dim7',
  hdim7: 'm7b5',
  min7b5: 'm7b5',
  aug: 'aug',
  augmaj7: 'aug',
  min9: 'm7',
  min11: 'm7',
  min13: 'm7',
  minadd9: 'm',
  minadd11: 'm',
  minmaj7: 'm',
  maj9: 'maj7',
  maj11: 'maj7',
  maj13: 'maj7',
  majs9: 'maj7',
  maj7sus4: 'sus4',
  add11: '',
};

function note(letter: string, acc: string): string {
  return letter + (acc === 's' ? '#' : acc);
}

/** Converts one dataset token ("Fsmin7", "D/Fs", "Csus4", "Bbmaj7") into an app chord symbol. */
export function convertToken(tok: string): string | null {
  // "s" after the letter means sharp, except in "sus" (Csus4 = C sus4, Cssus4 = C# sus4).
  const m = /^([A-G])(b|s(?!us))?([^/]*)(?:\/([A-G])(b|s)?)?$/.exec(tok);
  if (!m) return null;
  const root = note(m[1], m[2] ?? '');
  const q = m[3];
  let suffix = Object.prototype.hasOwnProperty.call(QUALITY_MAP, q) ? QUALITY_MAP[q] : undefined;
  if (suffix === undefined) suffix = q.startsWith('min') ? 'm' : q.startsWith('dim') ? 'dim' : q.startsWith('aug') ? 'aug' : q.startsWith('maj') ? 'maj7' : /^\d/.test(q) ? '7' : '';
  const bass = m[4] ? '/' + note(m[4], m[5] ?? '') : '';
  const sym = root + suffix + bass;
  if (parseChord(sym)) return sym;
  return parseChord(root + suffix) ? root + suffix : null;
}

const SECTION_NAMES: Record<string, string> = {
  intro: 'Intro',
  verse: 'Estrofa',
  chorus: 'Estribillo',
  prechorus: 'Preestribillo',
  'pre-chorus': 'Preestribillo',
  bridge: 'Puente',
  outro: 'Final',
  solo: 'Solo',
  interlude: 'Interludio',
  instrumental: 'Instrumental',
};

export function parseChordonomicon(raw: string): ChartSection[] {
  const sections: ChartSection[] = [];
  let cur: ChartSection | null = null;
  for (const tok of raw.trim().split(/\s+/)) {
    const tag = /^<([a-z-]+?)(?:_(\d+))?>$/i.exec(tok);
    if (tag) {
      const base = tag[1].toLowerCase();
      const name = SECTION_NAMES[base] ?? base.charAt(0).toUpperCase() + base.slice(1);
      cur = { name: base === 'verse' && tag[2] ? `${name} ${tag[2]}` : name, chords: [] };
      sections.push(cur);
      continue;
    }
    const c = convertToken(tok);
    if (!c) continue;
    if (!cur) {
      cur = { name: '', chords: [] };
      sections.push(cur);
    }
    cur.chords.push(c);
  }
  return sections.filter((s) => s.chords.length);
}

export function chartSequence(chart: SongChart): string[] {
  return chart.sections.flatMap((s) => s.chords);
}

export function chartChords(chart: SongChart): string[] {
  return [...new Set(chartSequence(chart))];
}

/** Builds a ChordPro sheet (chords only, four per line) from a chart, in playing order. */
export function chartToSheet(chart: SongChart): string {
  const out: string[] = [];
  for (const s of chart.sections) {
    if (s.name) out.push(`{${s.name}}`);
    for (let i = 0; i < s.chords.length; i += 4)
      out.push(
        s.chords
          .slice(i, i + 4)
          .map((c) => `[${c}]`)
          .join('    '),
      );
    out.push('');
  }
  return out.join('\n').trim();
}

/** Writes accidentals the way the song's key does: Bb and Ab in C or F, F# and C# in G or D. */
function respell(sections: ChartSection[]): ChartSection[] {
  const acc = new Float64Array(12);
  for (const s of sections) for (const c of s.chords) for (const pc of chordPcs(parseChord(c)!)) acc[pc]++;
  const key = estimateKey(acc);
  if (!key) return sections;
  const major = mod12(key.tonic - (key.minor ? 3 : 0));
  const flat = [0, 5, 10, 3, 8, 1].includes(major);
  const fix = (c: string) => {
    const ch = parseChord(c);
    if (!ch || !/^[A-G][#b]/.test(c) && !(ch.bass !== undefined && /\/[A-G][#b]/.test(c))) return c;
    return chordSymbol(ch.root, ch.quality.id, ch.bass, flat);
  };
  return sections.map((s) => ({ ...s, chords: s.chords.map(fix) }));
}

/** Chords-only sheet for a dataset chord string, accidentals spelled for its key. */
export function sheetFromChordonomicon(raw: string): string {
  return chartToSheet({ sections: respell(parseChordonomicon(raw)), spotifyId: '', source: 'chordonomicon' });
}

export function transposeChart(chart: SongChart, n: number): SongChart {
  return { ...chart, sections: chart.sections.map((s) => ({ ...s, chords: s.chords.map((c) => transposeChord(c, n)) })) };
}

// ---------------------------------------------------------------------------
// Matching a song to Spotify track IDs

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s[-–—]\s.*$/, ' ')
    .replace(/\b(feat|ft)\.?\s.*$/, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sameTitle(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)));
}

function artistMatches(t: SpotifyTrack, artist: string): boolean {
  const a = norm(artist);
  if (!a) return false;
  return t.artists.some((x) => {
    const n = norm(x.name);
    return !!n && (a.includes(n) || n.includes(a));
  });
}

export const spotifyTrackId = (uri: string) => /^spotify:track:([A-Za-z0-9]{22})$/.exec(uri)?.[1] ?? null;

/** Spotify IDs that may be this song: the exact track first, then other releases (remasters, live, singles). */
async function candidateIds(title: string, artist: string, exactId: string | null): Promise<string[]> {
  const ids: string[] = exactId ? [exactId] : [];
  if (!title.trim() || !isSpotifyConnected()) return ids;
  const queries = artist.trim() ? [`track:${title} artist:${artist}`, `${title} ${artist}`] : [title];
  for (const q of queries) {
    let found: SpotifyTrack[] = [];
    try {
      found = await spotify.search(q);
    } catch {
      break;
    }
    // YouTube titles are sometimes "Song - Artist" instead of "Artist - Song": accept both ways.
    const good = found.filter((t) => (sameTitle(t.name, title) && (!artist || artistMatches(t, artist))) || (artist && sameTitle(t.name, artist) && artistMatches(t, title)));
    for (const t of good) if (!ids.includes(t.id)) ids.push(t.id);
    if (good.length) break;
  }
  return ids.slice(0, 10);
}

// ---------------------------------------------------------------------------
// Querying the dataset

interface Row {
  row: { chords: string; spotify_song_id: string | null };
}

const memo = new Map<string, SongChart | null>();

async function queryDataset(ids: string[]): Promise<SongChart | null> {
  const safe = ids.filter((id) => /^[A-Za-z0-9]{22}$/.test(id));
  if (!safe.length) return null;
  const key = safe.join(',');
  if (memo.has(key)) return memo.get(key) ?? null;
  const where = safe.map((id) => `"spotify_song_id"='${id}'`).join(' OR ');
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await fetch(`${DATASET}&length=30&where=${encodeURIComponent(where)}`, { signal: ctl.signal });
    if (!r.ok) throw new Error('dataset ' + r.status);
    const j = (await r.json()) as { rows?: Row[] };
    const rows = j.rows ?? [];
    let best: { score: number; chart: SongChart } | null = null;
    for (const { row } of rows) {
      const id = row.spotify_song_id ?? '';
      const rank = safe.indexOf(id);
      if (rank < 0 || !row.chords) continue;
      const sections = respell(parseChordonomicon(row.chords));
      const n = sections.reduce((a, s) => a + s.chords.length, 0);
      if (n < 4) continue;
      // Prefer the exact track, then versions with song sections and a full-length chart.
      const score = -rank * 100 + (sections.some((s) => s.name) ? 20 : 0) + Math.min(n, 200) / 10;
      if (!best || score > best.score) best = { score, chart: { sections, spotifyId: id, source: 'chordonomicon' } };
    }
    const chart = best?.chart ?? null;
    memo.set(key, chart);
    return chart;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface LookupInput {
  title: string;
  artist: string;
  spotifyUri?: string;
}

/**
 * Looks the song up. Resolves to the chart, to null when the song is not in the
 * dataset, or rejects on network trouble (so the caller can retry later).
 */
export async function findChart({ title, artist, spotifyUri }: LookupInput): Promise<SongChart | null> {
  const exact = spotifyUri ? spotifyTrackId(spotifyUri) : null;
  const ids = await candidateIds(title, artist, exact);
  return queryDataset(ids);
}

/** Whether a lookup is possible at all for this song (needs a Spotify track or a Spotify connection). */
export function canLookup({ title, spotifyUri }: LookupInput): boolean {
  return !!(spotifyUri && spotifyTrackId(spotifyUri)) || (!!title.trim() && isSpotifyConnected());
}
