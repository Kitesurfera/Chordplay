import { useEffect, useRef } from 'react';
import { computeChroma, type Chroma } from './chroma';
import { extractFeatures, type ChordListener, type Features } from './listen';
import { mic, useFrame } from './mic';
import { useApp } from './store';
import { getShapes, getTuning, shapeDifficulty, type InstrumentId } from './instruments';
import type { Timbre } from './audio';

/** Calls cb with a chroma frame every `interval` ms while active (mic must be on). */
export function useChromaFrames(active: boolean, cb: (chroma: Chroma, energy: number, rms: number) => void, interval = 60) {
  const last = useRef(0);
  const a4 = useApp((s) => s.a4);
  useFrame((t) => {
    if (t - last.current < interval) return;
    last.current = t;
    const spec = mic.readSpectrum();
    const time = mic.readTime();
    if (!spec || !time) return;
    let rms = 0;
    for (let i = 0; i < time.length; i += 2) rms += time[i] * time[i];
    rms = Math.sqrt(rms / (time.length / 2));
    const { chroma, energy } = computeChroma(spec, mic.sampleRate, mic.fftSize, a4);
    cb(chroma, energy, rms);
  }, active);
}

/** Feeds the Studio's listening engine: features every `interval` ms, tuned to the recording. */
export function useListenFrames(active: boolean, listener: { current: ChordListener | null }, cb: (f: Features) => void, interval = 100) {
  const last = useRef(0);
  useFrame((t) => {
    if (t - last.current < interval) return;
    last.current = t;
    const l = listener.current;
    const spec = mic.readSpectrum();
    const time = mic.readTime();
    if (!l || !spec || !time) return;
    const tune = { c: 0, s: 0, w: 0 };
    const f = extractFeatures(spec, time, mic.sampleRate, mic.fftSize, l.a4(), tune);
    if (f.rms >= 0.004 && f.energy >= 0.8) l.updateTuning(tune); // tuning from music, not from silence
    cb(f);
  }, active);
}

/** Current instrument context used by most practice screens. */
export function useInstrument(override?: InstrumentId) {
  const stored = useApp((s) => s.instrument);
  const inst = override ?? stored;
  const tuningId = useApp((s) => s.tunings[inst]);
  const notation = useApp((s) => s.notation);
  const leftHanded = useApp((s) => s.leftHanded);
  const tuning = getTuning(inst, tuningId).notes;
  const timbre: Timbre = inst === 'ukulele' ? 'ukulele' : 'guitar';
  const shapeFor = (chord: string, easiest = false) => {
    const all = getShapes(inst, chord, tuning);
    if (!easiest || all.length < 2) return all[0];
    return all.reduce((a, b) => (shapeDifficulty(b) < shapeDifficulty(a) ? b : a));
  };
  return { inst, tuning, timbre, notation, leftHanded, shapeFor };
}

/** Counts practice time while mounted and the page is visible. */
export function usePracticeClock(active = true) {
  const addPractice = useApp((s) => s.addPractice);
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => document.visibilityState === 'visible' && addPractice(10), 10000);
    return () => window.clearInterval(t);
  }, [active, addPractice]);
}

/** Keeps the screen awake during practice where supported. */
export function useWakeLock(active = true) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as unknown as { wakeLock: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      .request('screen')
      .then((l) => (lock = l))
      .catch(() => {});
    return () => {
      lock?.release().catch(() => {});
    };
  }, [active]);
}
