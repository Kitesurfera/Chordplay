// Persistent app state (profile, progress, gamification) with zustand.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { InstrumentId } from './instruments';
import type { Notation } from './music';
import type { SongChart } from './chordlookup';
import type { TasteId } from '../data/tastes';
import { ACHIEVEMENTS } from '../data/achievements';

export type SkillLevel = 'first' | 'beginner' | 'casual' | 'intermediate';

export type SongSource =
  | { type: 'youtube'; videoId: string }
  | { type: 'spotify'; uri: string }
  | { type: 'none' };

export interface TimedChord {
  t: number; // seconds into the track
  chord: string;
}

export interface UserSong {
  id: string;
  title: string;
  artist: string;
  source: SongSource;
  image?: string;
  sheet: string; // ChordPro-style text: "[Am]Letra [C]aquí"
  timeline: TimedChord[];
  bpm?: number;
  createdAt: number;
  /** Chords found on the internet for this song (chords only, no lyrics). */
  chart?: SongChart;
  /** What the last lookup searched for, so it is not repeated. */
  chartTried?: string;
}

export interface DayStat {
  xp: number;
  sec: number;
}

export interface ToolStat {
  best: number;
  stars: number;
  plays: number;
}

interface Persisted {
  onboarded: boolean;
  name: string;
  instrument: InstrumentId;
  skill: SkillLevel;
  dailyGoal: number; // minutes
  /** Music the student likes: picks the songs of the learning path. */
  tastes: TasteId[];
  notation: Notation;
  leftHanded: boolean;
  a4: number;
  sound: boolean;
  tunings: Record<InstrumentId, string>;
  xp: number;
  streak: number;
  bestStreak: number;
  lastDay: string;
  days: Record<string, DayStat>;
  /** Completed lessons; song lessons remember which song was played. */
  lessons: Record<string, { stars: number; at: number; song?: string }>;
  tools: Record<string, ToolStat>;
  achievements: Record<string, number>;
  chordsMastered: string[];
  mySongs: UserSong[];
  favorites: string[];
  spotifyClientId: string;
  songsPlayed: string[];
}

interface Actions {
  patch: (p: Partial<Persisted>) => void;
  addXp: (amount: number) => void;
  addPractice: (seconds: number) => void;
  completeLesson: (id: string, stars: number, xp: number, song?: string) => void;
  recordTool: (id: string, score: number, stars: number, xp: number) => void;
  unlock: (id: string) => void;
  masterChord: (chord: string) => void;
  markSongPlayed: (id: string) => void;
  saveSong: (s: UserSong) => void;
  deleteSong: (id: string) => void;
  toggleFavorite: (id: string) => void;
  resetProgress: () => void;
}

export type AppState = Persisted & Actions;

export function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return todayKey(d);
}

export function xpForLevel(level: number): number {
  return 50 * (level - 1) * level;
}

export function levelFromXp(xp: number): { level: number; into: number; span: number; title: string } {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  const span = xpForLevel(level + 1) - base;
  return { level, into: xp - base, span, title: LEVEL_TITLES[Math.min(level, LEVEL_TITLES.length) - 1] };
}

export const LEVEL_TITLES = ['Novato', 'Aprendiz', 'Rasgueador', 'Trovador', 'Juglar', 'Cantautor', 'Solista', 'Virtuoso', 'Maestro', 'Leyenda'];

const initial: Persisted = {
  onboarded: false,
  name: '',
  instrument: 'guitar',
  skill: 'first',
  dailyGoal: 10,
  tastes: [],
  notation: 'latin',
  leftHanded: false,
  a4: 440,
  sound: true,
  tunings: { guitar: 'standard', ukulele: 'standard' },
  xp: 0,
  streak: 0,
  bestStreak: 0,
  lastDay: '',
  days: {},
  lessons: {},
  tools: {},
  achievements: {},
  chordsMastered: [],
  mySongs: [],
  favorites: [],
  spotifyClientId: '',
  songsPlayed: [],
};

// ---------------------------------------------------------------------------
// Ephemeral UI events (toasts, XP bursts, level ups, achievements)

export type UiEvent =
  | { kind: 'xp'; amount: number; id: number }
  | { kind: 'level'; level: number; title: string; id: number }
  | { kind: 'achievement'; achievementId: string; id: number }
  | { kind: 'toast'; text: string; id: number };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

interface UiState {
  events: UiEvent[];
  push: (e: DistributiveOmit<UiEvent, 'id'>) => void;
  dismiss: (id: number) => void;
}

let eventId = 1;
export const useUi = create<UiState>((set) => ({
  events: [],
  push: (e) => set((s) => ({ events: [...s.events, { ...e, id: eventId++ } as UiEvent] })),
  dismiss: (id) => set((s) => ({ events: s.events.filter((x) => x.id !== id) })),
}));

export const toast = (text: string) => useUi.getState().push({ kind: 'toast', text });

function touchStreak(s: Persisted): Partial<Persisted> {
  const today = todayKey();
  if (s.lastDay === today) return {};
  const streak = s.lastDay === yesterdayKey() ? s.streak + 1 : 1;
  return { lastDay: today, streak, bestStreak: Math.max(s.bestStreak, streak) };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...initial,
      patch: (p) => set(p),
      addXp: (amount) => {
        if (amount <= 0) return;
        const s = get();
        const before = levelFromXp(s.xp).level;
        const today = todayKey();
        const day = s.days[today] ?? { xp: 0, sec: 0 };
        const streakPatch = touchStreak(s);
        const xp = s.xp + amount;
        set({ xp, days: { ...s.days, [today]: { ...day, xp: day.xp + amount } }, ...streakPatch });
        useUi.getState().push({ kind: 'xp', amount });
        const after = levelFromXp(xp);
        if (after.level > before) useUi.getState().push({ kind: 'level', level: after.level, title: after.title });
        checkAchievements();
      },
      addPractice: (seconds) => {
        const s = get();
        const today = todayKey();
        const day = s.days[today] ?? { xp: 0, sec: 0 };
        const wasBelow = day.sec < s.dailyGoal * 60;
        const sec = day.sec + seconds;
        set({ days: { ...s.days, [today]: { ...day, sec } }, ...touchStreak(s) });
        if (wasBelow && sec >= s.dailyGoal * 60) {
          useUi.getState().push({ kind: 'toast', text: '¡Meta diaria cumplida! +20 XP' });
          get().addXp(20);
          get().unlock('daily-goal');
        }
        checkAchievements();
      },
      completeLesson: (id, stars, xp, song) => {
        const s = get();
        const prev = s.lessons[id];
        const best = Math.max(prev?.stars ?? 0, stars);
        // The song last played in a lesson stays as that lesson's song.
        const pinned = song ?? prev?.song;
        set({ lessons: { ...s.lessons, [id]: { stars: best, at: Date.now(), ...(pinned ? { song: pinned } : {}) } } });
        // Full XP the first time, a bonus for improving, a little for replays.
        const gain = !prev ? xp : stars > prev.stars ? Math.round(xp / 2) : Math.round(xp / 5);
        get().addXp(gain);
        get().unlock('first-lesson');
      },
      recordTool: (id, score, stars, xp) => {
        const s = get();
        const prev = s.tools[id] ?? { best: 0, stars: 0, plays: 0 };
        set({ tools: { ...s.tools, [id]: { best: Math.max(prev.best, score), stars: Math.max(prev.stars, stars), plays: prev.plays + 1 } } });
        get().addXp(xp);
      },
      unlock: (id) => {
        const s = get();
        if (s.achievements[id] || !ACHIEVEMENTS.some((a) => a.id === id)) return;
        set({ achievements: { ...s.achievements, [id]: Date.now() } });
        useUi.getState().push({ kind: 'achievement', achievementId: id });
      },
      masterChord: (chord) => {
        const s = get();
        if (s.chordsMastered.includes(chord)) return;
        set({ chordsMastered: [...s.chordsMastered, chord] });
        get().unlock('first-chord');
        checkAchievements();
      },
      markSongPlayed: (id) => {
        const s = get();
        if (!s.songsPlayed.includes(id)) set({ songsPlayed: [...s.songsPlayed, id] });
        get().unlock('first-song');
        checkAchievements();
      },
      saveSong: (song) => {
        const s = get();
        const exists = s.mySongs.some((x) => x.id === song.id);
        set({ mySongs: exists ? s.mySongs.map((x) => (x.id === song.id ? song : x)) : [song, ...s.mySongs] });
        if (song.source.type === 'spotify') get().unlock('spotify');
        if (song.source.type === 'youtube') get().unlock('youtube');
      },
      deleteSong: (id) => set((s) => ({ mySongs: s.mySongs.filter((x) => x.id !== id) })),
      toggleFavorite: (id) =>
        set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })),
      resetProgress: () =>
        set((s) => ({
          ...initial,
          onboarded: s.onboarded,
          name: s.name,
          instrument: s.instrument,
          skill: s.skill,
          tastes: s.tastes,
          notation: s.notation,
          spotifyClientId: s.spotifyClientId,
          mySongs: s.mySongs,
        })),
    }),
    { name: 'chordplay-v1', version: 1 },
  ),
);

function checkAchievements() {
  const s = useApp.getState();
  const u = s.unlock;
  if (s.streak >= 3) u('streak-3');
  if (s.streak >= 7) u('streak-7');
  if (s.streak >= 30) u('streak-30');
  if (s.chordsMastered.length >= 5) u('chords-5');
  if (s.chordsMastered.length >= 12) u('chords-12');
  if (s.songsPlayed.length >= 5) u('songs-5');
  if (levelFromXp(s.xp).level >= 5) u('level-5');
  if (Object.keys(s.lessons).length >= 10) u('lessons-10');
}

export function useLevel() {
  const xp = useApp((s) => s.xp);
  return levelFromXp(xp);
}

export function useToday(): DayStat {
  const days = useApp((s) => s.days);
  return days[todayKey()] ?? { xp: 0, sec: 0 };
}
