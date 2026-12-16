// Shared microphone input with two analysers: one for pitch (time domain)
// and a high-resolution one for chord recognition (spectrum).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAudioContext, unlockAudio } from './audio';

export type MicStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'unsupported' | 'error';

class MicManager {
  status: MicStatus = 'idle';
  error = '';
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  timeAnalyser: AnalyserNode | null = null;
  specAnalyser: AnalyserNode | null = null;
  /** Low-passed branch for strum onsets: ignores the metronome's high click. */
  lowAnalyser: AnalyserNode | null = null;
  private lowBuf: Float32Array<ArrayBuffer> | null = null;
  private listeners = new Set<() => void>();
  private users = 0;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;
  private specBuf: Float32Array<ArrayBuffer> | null = null;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getStatus = () => this.status;

  private set(s: MicStatus, err = '') {
    this.status = s;
    this.error = err;
    this.listeners.forEach((l) => l());
  }

  get supported() {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  get sampleRate() {
    return getAudioContext().sampleRate;
  }

  async acquire(): Promise<boolean> {
    this.users++;
    if (this.status === 'active') return true;
    if (!this.supported) {
      this.set('unsupported', window.isSecureContext ? 'Este navegador no permite usar el micrófono.' : 'El micrófono necesita HTTPS.');
      return false;
    }
    this.set('requesting');
    try {
      const ctx = await unlockAudio();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.stream = stream;
      this.source = ctx.createMediaStreamSource(stream);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 55;
      this.timeAnalyser = ctx.createAnalyser();
      this.timeAnalyser.fftSize = 4096;
      this.specAnalyser = ctx.createAnalyser();
      this.specAnalyser.fftSize = 16384;
      this.specAnalyser.smoothingTimeConstant = 0.55;
      this.specAnalyser.minDecibels = -110;
      this.specAnalyser.maxDecibels = -10;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      this.lowAnalyser = ctx.createAnalyser();
      this.lowAnalyser.fftSize = 1024;
      this.source.connect(hp);
      hp.connect(this.timeAnalyser);
      hp.connect(this.specAnalyser);
      hp.connect(lp);
      lp.connect(this.lowAnalyser);
      this.lowBuf = new Float32Array(this.lowAnalyser.fftSize);
      this.timeBuf = new Float32Array(this.timeAnalyser.fftSize);
      this.specBuf = new Float32Array(this.specAnalyser.frequencyBinCount);
      this.set('active');
      return true;
    } catch (e) {
      const err = e as DOMException;
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') this.set('denied', 'Permiso de micrófono denegado.');
      else this.set('error', err?.message || 'No se pudo abrir el micrófono.');
      this.users = Math.max(0, this.users - 1);
      return false;
    }
  }

  release() {
    this.users = Math.max(0, this.users - 1);
    if (this.users > 0) return;
    // Small delay so quick screen switches do not re-prompt or glitch.
    window.setTimeout(() => {
      if (this.users > 0) return;
      this.stream?.getTracks().forEach((t) => t.stop());
      this.source?.disconnect();
      this.stream = null;
      this.source = null;
      this.timeAnalyser = null;
      this.specAnalyser = null;
      this.lowAnalyser = null;
      if (this.status === 'active') this.set('idle');
    }, 400);
  }

  readTime(): Float32Array | null {
    if (!this.timeAnalyser || !this.timeBuf) return null;
    this.timeAnalyser.getFloatTimeDomainData(this.timeBuf);
    return this.timeBuf;
  }

  /** RMS of the low-passed signal (most recent ~20 ms). */
  readLowRms(): number {
    if (!this.lowAnalyser || !this.lowBuf) return 0;
    this.lowAnalyser.getFloatTimeDomainData(this.lowBuf);
    let s = 0;
    for (let i = 0; i < this.lowBuf.length; i++) s += this.lowBuf[i] * this.lowBuf[i];
    return Math.sqrt(s / this.lowBuf.length);
  }

  readSpectrum(): Float32Array | null {
    if (!this.specAnalyser || !this.specBuf) return null;
    this.specAnalyser.getFloatFrequencyData(this.specBuf);
    return this.specBuf;
  }

  get fftSize() {
    return this.specAnalyser?.fftSize ?? 16384;
  }
}

export const mic = new MicManager();

/** React hook: exposes mic status and a start() to call from a tap. Releases on unmount. */
export function useMic() {
  const status = useSyncExternalStore(mic.subscribe, mic.getStatus, mic.getStatus);
  const held = useRef(false);
  const [holding, setHolding] = useState(false);
  const start = useCallback(async () => {
    if (held.current) return mic.status === 'active';
    held.current = true;
    const ok = await mic.acquire();
    if (!ok) held.current = false;
    setHolding(ok);
    return ok;
  }, []);
  const stop = useCallback(() => {
    if (!held.current) return;
    held.current = false;
    setHolding(false);
    mic.release();
  }, []);
  useEffect(
    () => () => {
      if (held.current) {
        held.current = false;
        mic.release();
      }
    },
    [],
  );
  return { status, start, stop, error: mic.error, active: status === 'active' && holding };
}

/** Runs cb on every animation frame while active. */
export function useFrame(cb: (t: number) => void, active: boolean) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const loop = (t: number) => {
      ref.current(t);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}
