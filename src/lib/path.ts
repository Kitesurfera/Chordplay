// Personal learning path: each song lesson picks, from the songbook, the song that best
// matches the student's music tastes and can be played with the chords learned so far.
import { useMemo } from 'react';
import { COURSES, type Lesson } from '../data/lessons';
import { SONGS, type Song } from '../data/songs';
import { tasteById, type TasteId } from '../data/tastes';
import { parseSheet, uniqueChords } from './chordpro';
import type { InstrumentId } from './instruments';
import { parseChord, simplifyChord, transposeChord } from './music';
import { useApp } from './store';

/** "A:m" style key, so Bb and A# count as the same chord. */
function key(symbol: string): string {
  const c = parseChord(symbol);
  return c ? `${c.root}:${c.quality.id}` : symbol;
}

const chordCache = new Map<string, string[]>();
/** The song's chords as a beginner plays them (sevenths and slash bass dropped). */
export function songChords(song: Song): string[] {
  let hit = chordCache.get(song.id);
  if (!hit) {
    hit = [...new Set(uniqueChords(parseSheet(song.sheet).lines).map(simplifyChord))];
    chordCache.set(song.id, hit);
  }
  return hit;
}

export interface Fit {
  /** Capo fret that turns the song into the shapes the student knows best (0 = none). */
  capo: number;
  /** Chord shapes to play with that capo. */
  shapes: string[];
  /** Shapes the student has not learned yet. */
  unknown: string[];
}

/** Finds the capo position that leaves the fewest unknown shapes. */
export function fitSong(song: Song, known: Set<string>, inst: InstrumentId): Fit {
  const chords = songChords(song);
  const maxCapo = inst === 'guitar' ? 7 : 5;
  let best: Fit | null = null;
  for (let capo = 0; capo <= maxCapo; capo++) {
    const shapes = chords.map((c) => transposeChord(c, -capo));
    const unknown = shapes.filter((s) => !known.has(key(s)));
    // A capo is worth it only when it saves a chord to learn.
    if (!best || unknown.length < best.unknown.length) best = { capo, shapes, unknown };
  }
  return best!;
}

/** Chords taught by the course up to (and including) the unit that holds `lessonId`. */
export function chordsTaught(inst: InstrumentId, lessonId: string): Set<string> {
  const out = new Set<string>();
  for (const unit of COURSES[inst]) {
    for (const l of unit.lessons) {
      if (l.chord) out.add(key(simplifyChord(l.chord)));
      l.chords?.forEach((c) => out.add(key(simplifyChord(c))));
    }
    if (unit.lessons.some((l) => l.id === lessonId)) break;
  }
  return out;
}

export interface SongPick {
  song: Song;
  fit: Fit;
  /** The taste it was chosen for (undefined when no taste matched). */
  taste?: TasteId;
}

function tasteOf(song: Song, tastes: TasteId[]): TasteId | undefined {
  return tastes.find((t) => song.tastes.includes(t));
}

/** Ranks songs for a student: their tastes first, then the fewest new chords, then the easiest. */
export function rankSongs(inst: InstrumentId, tastes: TasteId[], known: Set<string>, exclude = new Set<string>()): SongPick[] {
  const picks: { p: SongPick; score: number }[] = [];
  for (const song of SONGS) {
    if (exclude.has(song.id)) continue;
    const fit = fitSong(song, known, inst);
    const taste = tasteOf(song, tastes);
    // Songs from the student's tastes, with tastes listed first weighing a little more.
    const tasteScore = taste ? 100 - tastes.indexOf(taste) * 4 : tastes.length ? 0 : 50;
    const score = tasteScore - fit.unknown.length * 30 - fit.capo * 1.5 - song.difficulty * 4 - fit.shapes.length;
    picks.push({ p: { song, fit, taste }, score });
  }
  return picks.sort((a, b) => b.score - a.score).map((x) => x.p);
}

export const isSongLesson = (l: Lesson) => l.kind === 'song';

/**
 * Resolves every song lesson of a course in order, so two lessons never get
 * the same song. A completed lesson keeps the song it was played with.
 */
export function resolvePath(inst: InstrumentId, tastes: TasteId[], done: Record<string, { song?: string }>): Map<string, SongPick> {
  const out = new Map<string, SongPick>();
  const used = new Set<string>();
  for (const unit of COURSES[inst]) {
    for (const l of unit.lessons) {
      if (!isSongLesson(l)) continue;
      const known = chordsTaught(inst, l.id);
      // Lessons completed before songs were picked by taste keep the song they were played with.
      const pinned = done[l.id]?.song ?? (!l.pick || done[l.id] ? l.song : undefined);
      const pinnedSong = pinned ? SONGS.find((s) => s.id === pinned) : undefined;
      if (pinnedSong) {
        out.set(l.id, { song: pinnedSong, fit: fitSong(pinnedSong, known, inst), taste: tasteOf(pinnedSong, tastes) });
        used.add(pinnedSong.id);
        continue;
      }
      // Songs completed in other lessons are kept out so the path keeps bringing new music.
      for (const v of Object.values(done)) if (v.song) used.add(v.song);
      const pick = rankSongs(inst, tastes, known, used)[0];
      if (pick) {
        out.set(l.id, pick);
        used.add(pick.song.id);
      }
    }
  }
  return out;
}

export function usePath(inst: InstrumentId) {
  const tastes = useApp((s) => s.tastes);
  const lessons = useApp((s) => s.lessons);
  return useMemo(() => resolvePath(inst, tastes, lessons), [inst, tastes, lessons]);
}

/** How a lesson reads in the path: song lessons show the song picked for the student. */
export function lessonLabel(l: Lesson, pick?: SongPick): { title: string; subtitle: string } {
  if (!isSongLesson(l) || !pick) return { title: l.title, subtitle: l.subtitle };
  const why = pick.taste ? ` · porque te gusta ${tasteById(pick.taste)?.label.toLowerCase()}` : '';
  return { title: pick.song.title, subtitle: `${pick.song.artist}${why}` };
}
