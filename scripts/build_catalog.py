#!/usr/bin/env python3
"""Builds src/data/catalog.ts from scripts/catalog-songs.json.

Each entry of catalog-songs.json names a well-known song by its Spotify track ID. The chords
come from the Chordonomicon dataset (https://huggingface.co/datasets/ailsntua/Chordonomicon,
CC BY-NC 4.0): only chord symbols and section tags are stored, never lyrics.

    python3 scripts/build_catalog.py                  # fetches the chords from Hugging Face
    python3 scripts/build_catalog.py --rows rows.jsonl  # or reads rows saved before ({"song", "chords"})

Standard library only. The chord strings are trimmed for learning: repeated sections and long
repeated loops are dropped, so a song plays as intro, verse, chorus, bridge... once each.
"""
import argparse
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SELECTION = ROOT / 'scripts' / 'catalog-songs.json'
OUT = ROOT / 'src' / 'data' / 'catalog.ts'
DATASET = 'https://datasets-server.huggingface.co/filter?dataset=ailsntua%2FChordonomicon&config=default&split=train'

TASTE_LABEL = {
    'pop': 'Pop', 'latino': 'Latino', 'pop-es': 'Pop español', 'rock': 'Rock', 'rock-es': 'Rock en español',
    'rumba': 'Rumba', 'cantautor': 'Cantautor', 'folk': 'Folk e indie', 'clasicos': 'Clásico', 'infantil': 'Infantil',
}
TASTE_PATTERN = {
    'pop': 'pop', 'latino': 'pop', 'pop-es': 'pop', 'rock': 'rock', 'rock-es': 'rock',
    'rumba': 'rumba', 'cantautor': 'folk', 'folk': 'folk', 'clasicos': 'downup', 'infantil': 'down4',
}
PALETTE = ['#ff4d7e', '#ffb547', '#ff6b57', '#8b7bff', '#5ab8ff', '#ff8a3d', '#e0a3ff', '#2ee6a6', '#ffd166', '#7bd88f']

# ---------------------------------------------------------------------------
# Chord tokens: "Cs" is C#, "Bbmin7" is Bbm7, "A/Cs" has a bass, "<verse_1>" opens a section.

TOKEN = re.compile(r'^([A-G])(s(?!us)|b)?([^/]*)(?:/.*)?$')
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def triad(tok):
    """Root pitch class and minor flag of a chord token, or None for anything else."""
    m = TOKEN.match(tok)
    if not m:
        return None
    pc = (NOTE[m.group(1)] + {'s': 1, 'b': -1}.get(m.group(2) or '', 0)) % 12
    q = m.group(3)
    minor = q.startswith('min') or q.startswith('dim') or q.startswith('hdim')
    return pc, minor


def sections(raw):
    """[(tag, base, [tokens])] in order; untagged chords form a section with an empty tag."""
    out = []
    for tok in raw.split():
        t = re.match(r'^<([a-z-]+?)(?:_\d+)?>$', tok, re.I)
        if t:
            out.append([tok, t.group(1).lower(), []])
        elif triad(tok):
            if not out:
                out.append(['', '', []])
            out[-1][2].append(tok)
    return [s for s in out if s[2]]


def fold_loops(chords, keep=2):
    """A loop played over and over (3 or more turns in a row) keeps `keep` turns of it."""
    out, i, n = [], 0, len(chords)
    while i < n:
        for p in range(1, 9):
            reps = 1
            while i + (reps + 1) * p <= n and chords[i + reps * p : i + (reps + 1) * p] == chords[i : i + p]:
                reps += 1
            # A one or two chord vamp still lasts at least four bars.
            if reps > keep and p * keep >= min(4, p * reps):
                out += chords[i : i + p * keep]
                i += p * reps
                break
            if reps > keep and p < 4:
                turns = -(-4 // p)
                out += chords[i : i + p * min(reps, turns)]
                i += p * reps
                break
        else:
            out.append(chords[i])
            i += 1
    return out


def trim(raw, cap=72):
    """The chord string a student learns: each distinct section once, loops folded, capped."""
    kept, seen, total = [], set(), 0
    for tag, base, chords in sections(raw):
        chords = fold_loops(chords)[: cap - cap % 4]
        sig = (base, tuple(chords)) if base else tuple(chords)
        if sig in seen or tuple(chords) in seen:
            continue
        seen.add(sig)
        seen.add(tuple(chords))
        if total and total + len(chords) > cap:
            break
        kept.append([base, chords])
        total += len(chords)
    # A song that is one short loop plays it a few times, so there is time to practise.
    base_kept = list(kept)
    while 0 < total < 16:
        kept += base_kept
        total += sum(len(c) for _, c in base_kept)
    # Renumber verses: "verse_1", "verse_2"... only when there is more than one.
    verses = sum(1 for b, _ in kept if b == 'verse')
    n, out = 0, []
    for base, chords in kept:
        if base == 'verse' and verses > 1:
            n += 1
            out.append(f'<verse_{n}>')
        elif base:
            out.append(f'<{base}>')
        out.extend(chords)
    return ' '.join(out)


OPEN_GUITAR = {(0, False), (2, False), (4, False), (7, False), (9, False), (9, True), (4, True), (2, True)}  # C D E G A Am Em Dm


def difficulty(raw):
    """1 = up to 4 open chords (with a capo if needed); 2 = up to 6 with at most one barre; 3 = the rest."""
    chords = {triad(t) for _, _, cs in sections(raw) for t in cs}
    best = None
    for capo in range(0, 8):
        shapes = {((pc - capo) % 12, minor) for pc, minor in chords}
        hard = len(shapes - OPEN_GUITAR)
        if best is None or hard < best:
            best = hard
    if len(chords) <= 4 and best == 0:
        return 1
    if len(chords) <= 6 and best <= 1:
        return 2
    return 3


# ---------------------------------------------------------------------------

def fetch_rows(ids):
    rows = {}
    ids = list(ids)
    for i in range(0, len(ids), 10):
        chunk = ids[i : i + 10]
        where = ' OR '.join(f"\"spotify_song_id\"='{x}'" for x in chunk)
        url = f'{DATASET}&offset=0&length=100&where={urllib.parse.quote(where)}'
        for attempt in range(6):
            try:
                with urllib.request.urlopen(url, timeout=120) as r:
                    data = json.load(r)
                if 'rows' in data:
                    break
            except Exception as e:  # noqa: BLE001 - the server is often cold; retry
                data = {'error': str(e)}
            time.sleep(5 * (attempt + 1))
        else:
            sys.exit(f'Could not fetch rows: {data.get("error")}')
        for r in data['rows']:
            row = r['row']
            rows.setdefault(row['spotify_song_id'], []).append(row['chords'])
        print(f'  {min(i + 10, len(ids))}/{len(ids)}', file=sys.stderr)
    return rows


def load_rows(path):
    rows = {}
    for line in open(path, encoding='utf-8'):
        r = json.loads(line)
        rows.setdefault(r['song'], [])
        if r['chords'] not in rows[r['song']]:
            rows[r['song']].append(r['chords'])
    return rows


def pick_row(candidates):
    """Several people may have transcribed a song: prefer the one with sections, then the longest."""
    return max(candidates, key=lambda c: (c.count('<'), len(c.split())))


def ts(v):
    return json.dumps(v, ensure_ascii=False)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--rows', help='JSONL of rows saved before, instead of fetching')
    args = ap.parse_args()

    songs = json.load(open(SELECTION, encoding='utf-8'))
    ids = [s['spotifyId'] for s in songs]
    rows = load_rows(args.rows) if args.rows else fetch_rows(ids)

    out, missing, used = [], [], set()
    for i, s in enumerate(songs):
        cands = rows.get(s['spotifyId'])
        if not cands:
            missing.append(s['title'])
            continue
        chords = s.get('chords') or trim(pick_row(cands))
        sid = s['id']
        assert sid not in used, f'duplicate id {sid}'
        used.add(sid)
        tastes = s['tastes']
        c1 = PALETTE[(i * 3) % len(PALETTE)]
        c2 = PALETTE[(i * 3 + 4) % len(PALETTE)]
        out.append([
            sid, s['title'], s['artist'], s.get('genre') or TASTE_LABEL[tastes[0]], tastes,
            s.get('difficulty') or difficulty(chords), s.get('bpm', 100), s.get('beats', 4),
            s.get('pattern') or TASTE_PATTERN[tastes[0]], [c1, c2], s['spotifyId'], chords,
        ])
    if missing:
        print('No chords for:', ', '.join(missing), file=sys.stderr)

    lines = [
        '// Generated by scripts/build_catalog.py from scripts/catalog-songs.json: do not edit by hand.',
        '// Chords: Chordonomicon (https://huggingface.co/datasets/ailsntua/Chordonomicon), CC BY-NC 4.0,',
        '// transcribed by its community. Only chord symbols and section names are stored, no lyrics.',
        "import { sheetFromChordonomicon } from '../lib/chordlookup';",
        "import type { TasteId } from './tastes';",
        "import type { Song } from './songs';",
        '',
        'type Row = [id: string, title: string, artist: string, genre: string, tastes: TasteId[], difficulty: 1 | 2 | 3, bpm: number, beats: number, pattern: string, colors: [string, string], spotifyId: string, chords: string];',
        '',
        'const ROWS: Row[] = [',
    ]
    for r in out:
        lines.append('  [' + ', '.join(ts(v) for v in r) + '],')
    lines += [
        '];',
        '',
        'export const CATALOG: Song[] = ROWS.map(([id, title, artist, genre, tastes, difficulty, bpm, beats, pattern, colors, spotifyId, chords]) => ({',
        '  id,',
        '  title,',
        '  artist,',
        '  genre,',
        '  tastes,',
        '  difficulty,',
        '  bpm,',
        '  beats,',
        '  pattern,',
        '  colors,',
        '  spotifyId,',
        "  source: 'chordonomicon',",
        '  query: `${title} ${artist}`,',
        '  sheet: sheetFromChordonomicon(chords),',
        '}));',
        '',
    ]
    OUT.write_text('\n'.join(lines), encoding='utf-8')
    print(f'{len(out)} songs written to {OUT.relative_to(ROOT)}', file=sys.stderr)


if __name__ == '__main__':
    main()
