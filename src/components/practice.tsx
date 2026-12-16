// Mic-driven practice widgets shared by lessons and tools.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { ChordDiagram } from './ChordDiagram';
import { MicPrompt, Seg } from './ui';
import { mic, useFrame, useMic } from '../lib/mic';
import { useChromaFrames, useInstrument } from '../lib/hooks';
import { verifyChord, OnsetDetector } from '../lib/chroma';
import { detectPitch } from '../lib/pitch';
import { centsBetween, displayChord, midiName, midiToFreq, parseChord } from '../lib/music';
import { shapeMidis } from '../lib/instruments';
import { Metronome, getAudioContext, sfx, strum, unlockAudio } from '../lib/audio';
import { useApp } from '../lib/store';
import { patternById, type Stroke } from '../data/patterns';

export interface PracticeResult {
  stars: number;
  score?: number;
  manual?: boolean;
}

function Checks({ total, done, size = 36 }: { total: number; done: number; size?: number }) {
  return (
    <div className="row center gap-s">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={i < done ? 'pop' : ''}
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            border: `2px solid ${i < done ? 'var(--mint)' : 'var(--line-2)'}`,
            background: i < done ? 'var(--mint)' : 'transparent',
            color: i < done ? '#06261c' : 'var(--dim)',
          }}
        >
          <Icon name="check" size={size * 0.5} stroke={3} />
        </div>
      ))}
    </div>
  );
}

function Meter({ level }: { level: number }) {
  return (
    <div className="row center" style={{ gap: 3, height: 24, alignItems: 'flex-end' }} aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => {
        const on = level * 12 > i;
        return <i key={i} style={{ width: 5, height: 6 + i * 1.5, borderRadius: 3, background: on ? (i > 9 ? 'var(--coral)' : 'var(--mint)') : 'rgba(255,255,255,.12)', transition: 'background .08s' }} />;
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function ChordPractice({
  chord,
  reps = 3,
  stringByString = true,
  showDiagram = true,
  onComplete,
  compact,
}: {
  chord: string;
  reps?: number;
  stringByString?: boolean;
  showDiagram?: boolean;
  onComplete: (r: PracticeResult) => void;
  compact?: boolean;
}) {
  const { tuning, notation, leftHanded, timbre, shapeFor } = useInstrument();
  const { status, start, error, active } = useMic();
  const shape = shapeFor(chord);
  const parsed = parseChord(chord);
  const playable = useMemo(() => shape.frets.map((f, i) => (f >= 0 ? i : -1)).filter((i) => i >= 0), [shape]);
  const [phase, setPhase] = useState<'strings' | 'strum' | 'done'>(stringByString ? 'strings' : 'strum');
  const [strIdx, setStrIdx] = useState(0);
  const [doneStrings, setDoneStrings] = useState<boolean[]>(() => tuning.map(() => false));
  const [count, setCount] = useState(0);
  const [hint, setHint] = useState('');
  const [level, setLevel] = useState(0);
  const okFrames = useRef(0);
  const cooldown = useRef(0);
  const wrong = useRef<{ chord: string; n: number }>({ chord: '', n: 0 });
  const mistakes = useRef(0);
  const started = useRef(performance.now());
  const hold = useRef(0);

  useEffect(() => {
    setPhase(stringByString ? 'strings' : 'strum');
    setStrIdx(0);
    setDoneStrings(tuning.map(() => false));
    setCount(0);
    setHint('');
    okFrames.current = 0;
    mistakes.current = 0;
    started.current = performance.now();
  }, [chord]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (manual = false) => {
    setPhase('done');
    const secs = (performance.now() - started.current) / 1000;
    const stars = manual ? 1 : secs < 25 + reps * 5 && mistakes.current < 4 ? 3 : 2;
    if (!manual) useApp.getState().masterChord(chord);
    sfx.success();
    onComplete({ stars, manual });
  };

  // String-by-string pitch check.
  useFrame(() => {
    if (phase !== 'strings') return;
    const s = playable[strIdx];
    if (s === undefined) return;
    const buf = mic.readTime();
    if (!buf) return;
    const expected = tuning[s] + shape.frets[s];
    const { freq, clarity, rms } = detectPitch(buf, mic.sampleRate, 60, 1500, 0.15);
    setLevel(Math.min(1, rms * 8));
    if (freq > 0 && clarity > 0.8) {
      const target = midiToFreq(expected, useApp.getState().a4);
      let c = centsBetween(freq, target);
      // forgive octave errors of the detector
      if (Math.abs(c - 1200) < 60) c -= 1200;
      if (Math.abs(c + 1200) < 60) c += 1200;
      if (Math.abs(c) < 45) {
        hold.current++;
        if (hold.current > 4) {
          hold.current = 0;
          sfx.tap();
          const next = doneStrings.map((v, i) => (i === s ? true : v));
          setDoneStrings(next);
          if (strIdx + 1 >= playable.length) {
            setPhase('strum');
            setHint('');
          } else setStrIdx(strIdx + 1);
        }
      } else {
        hold.current = 0;
        setHint(Math.abs(c) < 200 ? (c < 0 ? 'Un poco grave: presiona bien detrás del traste' : 'Un poco aguda') : 'Esa no es la nota: revisa la cuerda resaltada');
      }
    }
  }, active && phase === 'strings');

  // Full chord check.
  useChromaFrames(active && phase === 'strum', (chroma, energy, rms) => {
    setLevel(Math.min(1, rms * 8));
    const now = performance.now();
    if (now < cooldown.current) return;
    if (rms < 0.012 || energy < 1) {
      okFrames.current = Math.max(0, okFrames.current - 1);
      return;
    }
    const v = verifyChord(chroma, chord);
    if (v.ok) {
      okFrames.current++;
      wrong.current.n = 0;
      if (okFrames.current >= 5) {
        okFrames.current = 0;
        cooldown.current = now + 900;
        const n = count + 1;
        setCount(n);
        setHint('');
        sfx.tap();
        navigator.vibrate?.(20);
        if (n >= reps) finish();
      }
    } else {
      okFrames.current = Math.max(0, okFrames.current - 1);
      if (v.best === wrong.current.chord) wrong.current.n++;
      else wrong.current = { chord: v.best, n: 1 };
      if (wrong.current.n === 10) {
        mistakes.current++;
        setHint(`Suena a ${displayChord(v.best, notation)}. Revisa los dedos y que no se apaguen cuerdas.`);
      }
    }
  });

  const listen = async () => {
    await unlockAudio();
    strum(shapeMidis(shape, tuning), { timbre });
  };

  const sounding = phase === 'strings' ? playable[strIdx] : null;

  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="title-s center">{phase === 'strings' ? 'Toca el acorde cuerda a cuerda' : phase === 'strum' ? `Rasguea el acorde ${reps > 1 ? reps + ' veces' : ''}` : '¡Conseguido!'}</div>
      {showDiagram && (
        <div style={{ width: compact ? 170 : 210, margin: '4px auto 0' }}>
          <ChordDiagram shape={shape} tuning={tuning} rootPc={parsed?.root} leftHanded={leftHanded} showNotes notation={notation} activeString={sounding} doneStrings={doneStrings} animate />
        </div>
      )}
      <div className="center" style={{ fontSize: compact ? 40 : 52, fontWeight: 850, lineHeight: 1, letterSpacing: '-.02em' }}>
        {displayChord(chord, notation)}
      </div>
      {phase === 'strings' && sounding !== undefined && sounding !== null && (
        <div className="center small muted">
          Cuerda {tuning.length - sounding}ª · nota <b style={{ color: 'var(--amber)' }}>{midiName(tuning[sounding] + shape.frets[sounding], notation)}</b>
        </div>
      )}
      <Checks total={reps} done={count} />
      {!active ? (
        <MicPrompt status={status} error={error} onStart={start} compact>
          <button className="link-btn" onClick={() => finish(true)}>
            Sin micrófono: me ha salido
          </button>
        </MicPrompt>
      ) : (
        <>
          <Meter level={level} />
          <p className="center small" style={{ minHeight: 42, color: hint ? 'var(--amber)' : 'var(--muted)' }}>
            {hint || (phase === 'strings' ? 'Pulsa solo la cuerda resaltada y deja que suene.' : phase === 'strum' ? 'Escuchando… rasguea todas las cuerdas a la vez.' : '')}
          </p>
          <div className="row center wrap">
            <button className="btn ghost small" onClick={listen}>
              <Icon name="volume" size={18} /> Escuchar
            </button>
            {phase === 'strings' && (
              <button className="btn ghost small" onClick={() => setPhase('strum')}>
                Saltar al rasgueo
              </button>
            )}
            {phase === 'strum' && (
              <button className="btn ghost small" onClick={() => finish(true)}>
                Me ha salido
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function StringsPractice({ onComplete }: { onComplete: (r: PracticeResult) => void }) {
  const { tuning, notation } = useInstrument();
  const { status, start, error, active } = useMic();
  const [idx, setIdx] = useState(0);
  const [level, setLevel] = useState(0);
  const hold = useRef(0);
  const a4 = useApp((s) => s.a4);

  useFrame(() => {
    if (idx >= tuning.length) return;
    const buf = mic.readTime();
    if (!buf) return;
    const { freq, clarity, rms } = detectPitch(buf, mic.sampleRate, 55, 1500, 0.15);
    setLevel(Math.min(1, rms * 8));
    if (freq > 0 && clarity > 0.8) {
      let c = centsBetween(freq, midiToFreq(tuning[idx], a4));
      if (Math.abs(c - 1200) < 60) c -= 1200;
      if (Math.abs(c) < 60) {
        if (++hold.current > 4) {
          hold.current = 0;
          sfx.tap();
          const n = idx + 1;
          setIdx(n);
          if (n >= tuning.length) {
            sfx.success();
            onComplete({ stars: 3 });
          }
        }
      } else hold.current = 0;
    }
  }, active);

  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="title-s center">Toca cada cuerda al aire</div>
      <div className="row center" style={{ gap: 8, flexWrap: 'wrap' }}>
        {tuning.map((n, i) => (
          <div
            key={i}
            className={i < idx ? 'pop' : i === idx ? 'pulse' : ''}
            style={{
              width: 52,
              height: 64,
              borderRadius: 16,
              display: 'grid',
              placeItems: 'center',
              background: i < idx ? 'rgba(46,230,166,.15)' : i === idx ? 'var(--card-3)' : 'var(--card)',
              border: `2px solid ${i < idx ? 'var(--mint)' : i === idx ? 'var(--amber)' : 'var(--line)'}`,
            }}
          >
            <div style={{ fontWeight: 850, fontSize: 18 }}>{midiName(n, notation).replace(/\d+$/, '')}</div>
            <div className="tiny dim">{tuning.length - i}ª</div>
          </div>
        ))}
      </div>
      {!active ? (
        <MicPrompt status={status} error={error} onStart={start} compact>
          <button className="link-btn" onClick={() => onComplete({ stars: 1, manual: true })}>
            Sin micrófono: ya lo he hecho
          </button>
        </MicPrompt>
      ) : (
        <>
          <Meter level={level} />
          <p className="center small muted">{idx < tuning.length ? `Ahora la ${tuning.length - idx}ª cuerda (${midiName(tuning[idx], notation)})` : '¡Perfecto!'}</p>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

export function ChangesPractice({ chords, seconds = 60, onComplete }: { chords: string[]; seconds?: number; onComplete: (r: PracticeResult) => void }) {
  const { tuning, notation, leftHanded, shapeFor } = useInstrument();
  const { status, start, error, active } = useMic();
  const [state, setState] = useState<'ready' | 'count' | 'run' | 'done'>('ready');
  const [left, setLeft] = useState(seconds);
  const [count, setCount] = useState(0);
  const [countIn, setCountIn] = useState(3);
  const [manual, setManual] = useState(false);
  const okFrames = useRef(0);
  const target = chords[count % chords.length];

  useEffect(() => {
    if (state === 'count') {
      if (countIn <= 0) {
        setState('run');
        sfx.success();
        return;
      }
      sfx.tap();
      const t = window.setTimeout(() => setCountIn(countIn - 1), 800);
      return () => window.clearTimeout(t);
    }
    if (state === 'run') {
      if (left <= 0) {
        setState('done');
        const stars = count >= 30 ? 3 : count >= 18 ? 2 : 1;
        if (count >= 30) useApp.getState().unlock('changes-30');
        sfx.success();
        onComplete({ stars, score: count, manual });
        return;
      }
      const t = window.setTimeout(() => setLeft(left - 1), 1000);
      return () => window.clearTimeout(t);
    }
  }, [state, countIn, left]); // eslint-disable-line react-hooks/exhaustive-deps

  useChromaFrames(active && state === 'run' && !manual, (chroma, energy, rms) => {
    if (rms < 0.012 || energy < 1) return;
    if (verifyChord(chroma, target).ok) {
      if (++okFrames.current >= 3) {
        okFrames.current = 0;
        setCount((c) => c + 1);
        sfx.tap();
      }
    } else okFrames.current = 0;
  });

  const begin = (m: boolean) => {
    setManual(m);
    setCount(0);
    setLeft(seconds);
    setCountIn(3);
    setState('count');
    void unlockAudio();
  };

  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="grid-2">
        {chords.slice(0, 2).map((c, i) => {
          const on = state === 'run' && chords[count % chords.length] === c;
          return (
            <div key={c} className="card" style={{ textAlign: 'center', borderColor: on ? 'var(--amber)' : undefined, boxShadow: on ? '0 0 0 2px var(--amber)' : undefined, transition: 'all .2s', padding: 10 }}>
              <div style={{ fontWeight: 850, fontSize: 26 }}>{displayChord(c, notation)}</div>
              <ChordDiagram shape={shapeFor(c)} tuning={tuning} leftHanded={leftHanded} rootPc={parseChord(c)?.root} compact />
              {i === 0 && state === 'ready' && <div className="tiny dim">Empieza por este</div>}
            </div>
          );
        })}
      </div>
      <div className="row center" style={{ gap: 28 }}>
        <div className="center">
          <div style={{ fontSize: 46, fontWeight: 850, lineHeight: 1 }}>{state === 'count' ? countIn : count}</div>
          <div className="tiny muted">{state === 'count' ? 'Prepárate' : 'cambios'}</div>
        </div>
        <div className="center">
          <div style={{ fontSize: 46, fontWeight: 850, lineHeight: 1, color: left <= 10 && state === 'run' ? 'var(--coral)' : undefined }}>{left}</div>
          <div className="tiny muted">segundos</div>
        </div>
      </div>
      {state === 'ready' && (
        <>
          {!active ? (
            <MicPrompt status={status} error={error} onStart={start} compact>
              <button className="link-btn" onClick={() => begin(true)}>
                Sin micrófono: contar tocando la pantalla
              </button>
            </MicPrompt>
          ) : (
            <button className="btn block" onClick={() => begin(false)}>
              <Icon name="timer" size={20} /> Empezar el minuto
            </button>
          )}
          <p className="tiny dim center">Alterna entre los dos acordes tan rápido como puedas sin que suenen mal. El micro cuenta cada cambio limpio.</p>
        </>
      )}
      {state === 'run' && manual && (
        <button className="btn block" style={{ minHeight: 84, fontSize: 20 }} onClick={() => setCount((c) => c + 1)}>
          ¡Cambio! (toca tras cada acorde)
        </button>
      )}
      {state === 'run' && !manual && <p className="center small muted">Ahora: {displayChord(target, notation)}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------

const STROKE_ICON: Record<Stroke, string> = { D: '↓', U: '↑', B: '●', '-': '·' };

export function RhythmPractice({ patternId, chord, bars = 8, onComplete }: { patternId: string; chord: string; bars?: number; onComplete: (r: PracticeResult) => void }) {
  const pattern = patternById(patternId);
  const { tuning, timbre, notation, shapeFor } = useInstrument();
  const { status, start, error, active } = useMic();
  const [bpm, setBpm] = useState(pattern.bpm);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState(-1);
  const [bar, setBar] = useState(0);
  const [guide, setGuide] = useState(false);
  const [result, setResult] = useState<{ hits: number; total: number } | null>(null);
  const metro = useRef<Metronome | null>(null);
  const expected = useRef<{ t: number; hit: boolean }[]>([]);
  const onsets = useRef(new OnsetDetector(1.7, 0.08, 0.015));
  const countIn = pattern.steps.length; // one bar of count-in
  const midis = useMemo(() => shapeMidis(shapeFor(chord), tuning), [chord, tuning]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => metro.current?.stop(), []);

  const stop = (finished: boolean) => {
    metro.current?.stop();
    setRunning(false);
    setStep(-1);
    if (!finished) return;
    const total = expected.current.length;
    const hits = expected.current.filter((e) => e.hit).length;
    setResult({ hits, total });
    if (active && !guide) {
      const acc = total ? hits / total : 0;
      if (acc >= 0.9) useApp.getState().unlock('rhythm-90');
      onComplete({ stars: acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : 1, score: Math.round(acc * 100) });
    } else onComplete({ stars: 2, manual: true });
  };

  const run = async () => {
    await unlockAudio();
    setResult(null);
    expected.current = [];
    const perBar = pattern.steps.length;
    const sub = perBar / pattern.beats;
    const m = new Metronome({
      bpm,
      beatsPerBar: pattern.beats,
      subdivision: sub,
      accent: true,
      sound: 'click',
      onTick: ({ index, time }) => {
        const i = index - countIn;
        if (i >= bars * perBar) {
          stop(true);
          return;
        }
        setStep(i < 0 ? -1 : i % perBar);
        setBar(i < 0 ? -1 : Math.floor(i / perBar));
        if (i >= 0) {
          const st = pattern.steps[i % perBar];
          if (st !== '-') {
            expected.current.push({ t: time, hit: false });
          }
        }
      },
    });
    // Schedule audio guide strums ahead with the metronome clock.
    metro.current = m;
    await m.start();
    if (guide) {
      const step = 60 / bpm / sub;
      const t0 = m.startTime;
      for (let i = 0; i < bars * perBar; i++) {
        const st = pattern.steps[i % perBar];
        const when = t0 + (countIn + i) * step;
        if (st === 'D' || st === 'U') strum(midis, { when, direction: st === 'D' ? 'down' : 'up', timbre, gain: 0.35, duration: step * 1.8 });
        if (st === 'B') strum([midis[0]], { when, timbre, gain: 0.4 });
      }
    }
    setRunning(true);
  };

  // Onset scoring on the low-passed branch.
  useFrame(() => {
    if (!running || guide) return;
    const rms = mic.readLowRms();
    const now = getAudioContext().currentTime - 0.045; // input latency compensation
    if (onsets.current.push(rms, now)) {
      const e = expected.current.find((x) => !x.hit && Math.abs(x.t - now) < 0.12);
      if (e) e.hit = true;
    }
  }, active && running);

  const acc = result && result.total ? Math.round((result.hits / result.total) * 100) : null;

  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="center">
        <div className="title-s">{pattern.name}</div>
        <div className="tiny muted">{pattern.desc}</div>
      </div>
      <div className="row center" style={{ gap: 6 }}>
        {pattern.steps.map((s, i) => {
          const on = i === step;
          const beat = i % (pattern.steps.length / pattern.beats) === 0;
          return (
            <div key={i} style={{ textAlign: 'center', flex: 1, maxWidth: 46 }}>
              <div
                style={{
                  height: 58,
                  borderRadius: 14,
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 26,
                  fontWeight: 900,
                  background: on ? (s === '-' ? 'var(--card-3)' : 'var(--grad)') : 'var(--card)',
                  color: on && s !== '-' ? '#1a0f12' : s === '-' ? 'var(--dim)' : 'var(--text)',
                  border: '1px solid var(--line)',
                  transform: on ? 'scale(1.08)' : 'none',
                  transition: 'transform .08s',
                }}
              >
                {STROKE_ICON[s]}
              </div>
              <div className="tiny dim" style={{ marginTop: 4, fontWeight: beat ? 800 : 500 }}>
                {beat ? i / (pattern.steps.length / pattern.beats) + 1 : 'y'}
              </div>
            </div>
          );
        })}
      </div>
      <div className="row between small">
        <span className="muted">
          Acorde: <b style={{ color: 'var(--text)' }}>{displayChord(chord, notation)}</b>
        </span>
        <span className="muted">{running ? (bar < 0 ? 'Cuenta…' : `Compás ${bar + 1}/${bars}`) : `${bars} compases`}</span>
      </div>
      <div className="field">
        <label htmlFor="bpm">Tempo: {bpm} BPM</label>
        <input id="bpm" type="range" min={40} max={160} value={bpm} disabled={running} onChange={(e) => setBpm(Number(e.target.value))} />
      </div>
      <Seg
        value={guide ? 'guide' : 'mic'}
        onChange={(v) => setGuide(v === 'guide')}
        options={[
          { value: 'mic', label: 'Me evalúa el micro' },
          { value: 'guide', label: 'Guía de audio' },
        ]}
      />
      {acc !== null && !guide && active && (
        <div className="card center pop">
          <div className="eyebrow">Precisión rítmica</div>
          <div style={{ fontSize: 44, fontWeight: 850, color: acc >= 85 ? 'var(--mint)' : acc >= 60 ? 'var(--amber)' : 'var(--coral)' }}>{acc}%</div>
          <div className="tiny muted">
            {result!.hits} de {result!.total} golpes a tiempo
          </div>
        </div>
      )}
      {running ? (
        <button className="btn ghost block" onClick={() => stop(false)}>
          <Icon name="pause" size={18} /> Parar
        </button>
      ) : !active && !guide ? (
        <MicPrompt status={status} error={error} onStart={start} compact>
          <button className="link-btn" onClick={() => setGuide(true)}>
            Sin micrófono: practicar con la guía de audio
          </button>
        </MicPrompt>
      ) : (
        <button className="btn block" onClick={run}>
          <Icon name="play" size={18} /> {result ? 'Otra vez' : 'Empezar'}
        </button>
      )}
      <p className="tiny dim center">{guide ? 'Escucha el patrón y rasguea encima.' : 'Consejo: con auriculares el micro te escucha mejor. Tras un compás de cuenta, rasguea siguiendo las flechas.'}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function ProgressionPractice({ chords, loops = 2, onComplete }: { chords: string[]; loops?: number; onComplete: (r: PracticeResult) => void }) {
  const { tuning, notation, leftHanded, shapeFor, timbre } = useInstrument();
  const { status, start, error, active } = useMic();
  const [bpm, setBpm] = useState(64);
  const [idx, setIdx] = useState(-1);
  const [beat, setBeat] = useState(0);
  const [running, setRunning] = useState(false);
  const [hits, setHitsState] = useState<boolean[]>([]);
  const hitsRef = useRef<boolean[]>([]);
  const setHits = (h: boolean[]) => {
    hitsRef.current = h;
    setHitsState(h);
  };
  const metro = useRef<Metronome | null>(null);
  const total = chords.length * loops;
  const cur = idx >= 0 ? chords[idx % chords.length] : chords[0];
  const nxt = chords[(Math.max(idx, 0) + 1) % chords.length];
  const okFrames = useRef(0);

  useEffect(() => () => metro.current?.stop(), []);

  const stop = (finished: boolean, h = hitsRef.current) => {
    metro.current?.stop();
    setRunning(false);
    if (finished) {
      const score = h.filter(Boolean).length / total;
      sfx.success();
      onComplete({ stars: !active ? 1 : score >= 0.85 ? 3 : score >= 0.5 ? 2 : 1, score: Math.round(score * 100), manual: !active });
    }
  };

  const run = async () => {
    await unlockAudio();
    setHits([]);
    setIdx(-1);
    const m = new Metronome({
      bpm,
      beatsPerBar: 4,
      subdivision: 1,
      accent: true,
      onTick: ({ index }) => {
        const barIdx = Math.floor(index / 4) - 1; // first bar = count-in
        setBeat(index % 4);
        if (index % 4 === 0) {
          if (barIdx >= total) {
            stop(true);
            return;
          }
          setIdx(barIdx);
          okFrames.current = 0;
        }
      },
    });
    metro.current = m;
    await m.start();
    setRunning(true);
  };

  useChromaFrames(active && running && idx >= 0, (chroma, energy, rms) => {
    if (hits[idx] || rms < 0.012 || energy < 1) return;
    if (verifyChord(chroma, cur).ok && ++okFrames.current >= 3) {
      const n = hitsRef.current.slice();
      n[idx] = true;
      setHits(n);
      sfx.tap();
    }
  });

  return (
    <div className="col" style={{ alignItems: 'stretch' }}>
      <div className="row center gap-s wrap">
        {chords.map((c, i) => (
          <span key={i} className={'chip' + (running && idx % chords.length === i ? ' on' : '')}>
            {displayChord(c, notation)}
          </span>
        ))}
      </div>
      <div className="grid-2" style={{ alignItems: 'center' }}>
        <div className="card center" style={{ borderColor: hits[idx] ? 'var(--mint)' : 'var(--amber)', boxShadow: `0 0 0 2px ${hits[idx] ? 'var(--mint)' : 'var(--amber)'}`, padding: 10 }}>
          <div className="tiny muted">Ahora</div>
          <div style={{ fontWeight: 850, fontSize: 34, lineHeight: 1.1 }}>{displayChord(cur, notation)}</div>
          <ChordDiagram shape={shapeFor(cur)} tuning={tuning} leftHanded={leftHanded} rootPc={parseChord(cur)?.root} compact />
        </div>
        <div className="center" style={{ opacity: 0.7 }}>
          <div className="tiny muted">Siguiente</div>
          <div style={{ fontWeight: 800, fontSize: 26 }}>{displayChord(nxt, notation)}</div>
          <div style={{ width: 110, margin: '0 auto' }}>
            <ChordDiagram shape={shapeFor(nxt)} tuning={tuning} leftHanded={leftHanded} compact showFingers={false} />
          </div>
        </div>
      </div>
      <div className="row center gap-s">
        {[0, 1, 2, 3].map((b) => (
          <i key={b} style={{ width: 14, height: 14, borderRadius: 7, background: running && beat === b ? (b === 0 ? 'var(--coral)' : 'var(--amber)') : 'rgba(255,255,255,.12)', transition: 'background .06s' }} />
        ))}
      </div>
      <div className="center small muted">{running ? (idx < 0 ? 'Cuenta de entrada…' : `Compás ${idx + 1} de ${total} · ${hits.filter(Boolean).length} acordes reconocidos`) : `${total} compases a ${bpm} BPM`}</div>
      {!running && (
        <div className="field">
          <label htmlFor="pbpm">Tempo: {bpm} BPM</label>
          <input id="pbpm" type="range" min={40} max={120} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} />
        </div>
      )}
      {running ? (
        <button className="btn ghost block" onClick={() => stop(false)}>
          Parar
        </button>
      ) : !active ? (
        <MicPrompt status={status} error={error} onStart={start} compact>
          <button className="link-btn" onClick={run}>
            Sin micrófono: tocar solo con el metrónomo
          </button>
        </MicPrompt>
      ) : (
        <div className="row">
          <button className="btn ghost" onClick={() => strum(shapeMidis(shapeFor(cur), tuning), { timbre })} aria-label="Escuchar acorde">
            <Icon name="volume" size={18} />
          </button>
          <button className="btn grow" onClick={run}>
            <Icon name="play" size={18} /> Empezar
          </button>
        </div>
      )}
    </div>
  );
}
