import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { Seg, Switch } from '../../components/ui';
import { Metronome } from '../../lib/audio';
import { tempoName } from '../../lib/music';
import { usePracticeClock, useWakeLock } from '../../lib/hooks';
import { useApp } from '../../lib/store';

const SIGNATURES = [
  { value: '2/4', beats: 2, sub: 1 },
  { value: '3/4', beats: 3, sub: 1 },
  { value: '4/4', beats: 4, sub: 1 },
  { value: '6/8', beats: 2, sub: 3 },
] as const;

export function MetronomeTool() {
  const recordTool = useApp((s) => s.recordTool);
  const [bpm, setBpm] = useState(80);
  const [sig, setSig] = useState<(typeof SIGNATURES)[number]['value']>('4/4');
  const [sub, setSub] = useState(1);
  const [accent, setAccent] = useState(true);
  const [sound, setSound] = useState<'click' | 'wood'>('wood');
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [trainer, setTrainer] = useState(false);
  const [step, setStep] = useState(4);
  const [every, setEvery] = useState(4);
  const [target, setTarget] = useState(120);
  const [bars, setBars] = useState(0);
  const metro = useRef<Metronome | null>(null);
  const taps = useRef<number[]>([]);
  const startedAt = useRef(0);
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;

  const s = SIGNATURES.find((x) => x.value === sig)!;
  const subdivision = sig === '6/8' ? 3 : sub;

  usePracticeClock(running);
  useWakeLock(running);

  useEffect(() => {
    metro.current?.update({ bpm, beatsPerBar: s.beats, subdivision, accent, sound });
  }, [bpm, s.beats, subdivision, accent, sound]);

  useEffect(() => () => metro.current?.stop(), []);

  const trainerRef = useRef({ trainer, step, every, target });
  trainerRef.current = { trainer, step, every, target };

  const toggle = async () => {
    if (running) {
      metro.current?.stop();
      setRunning(false);
      setBeat(-1);
      const mins = (performance.now() - startedAt.current) / 60000;
      if (mins > 0.5) recordTool('metronome', Math.round(bpmRef.current), mins > 3 ? 3 : mins > 1.5 ? 2 : 1, Math.min(20, Math.round(mins * 4)));
      return;
    }
    let barCount = 0;
    setBars(0);
    metro.current = new Metronome({
      bpm,
      beatsPerBar: s.beats,
      subdivision,
      accent,
      sound,
      onTick: ({ beat: b, sub: sb }) => {
        if (sb !== 0) return;
        setBeat(b);
        if (b === 0) {
          barCount++;
          setBars(barCount);
          const t = trainerRef.current;
          if (t.trainer && barCount > 1 && (barCount - 1) % t.every === 0 && bpmRef.current < t.target) {
            setBpm((v) => Math.min(t.target, v + t.step));
          }
        }
      },
    });
    startedAt.current = performance.now();
    await metro.current.start();
    setRunning(true);
  };

  const tap = () => {
    const now = performance.now();
    const arr = taps.current.filter((t) => now - t < 2500);
    arr.push(now);
    taps.current = arr;
    if (arr.length >= 2) {
      const gaps = arr.slice(1).map((t, i) => t - arr[i]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      setBpm(Math.max(30, Math.min(240, Math.round(60000 / avg))));
    }
  };

  const nudge = (d: number) => setBpm((v) => Math.max(30, Math.min(240, v + d)));

  return (
    <div className="col">
      <div className="card pad-l center" style={{ paddingTop: 24 }}>
        <div className="row center gap-s" style={{ marginBottom: 18 }}>
          {Array.from({ length: s.beats }, (_, i) => (
            <span
              key={i}
              style={{
                width: i === 0 && accent ? 26 : 20,
                height: i === 0 && accent ? 26 : 20,
                borderRadius: '50%',
                transition: 'transform .08s, background .08s',
                transform: beat === i ? 'scale(1.25)' : 'scale(1)',
                background: beat === i ? (i === 0 && accent ? 'var(--coral)' : 'var(--mint)') : 'rgba(255,255,255,.14)',
                boxShadow: beat === i ? '0 0 18px ' + (i === 0 && accent ? 'var(--coral)' : 'var(--mint)') : 'none',
              }}
            />
          ))}
        </div>
        <div className="row center" style={{ gap: 18 }}>
          <button className="icon-btn big" onClick={() => nudge(-1)} onContextMenu={(e) => (e.preventDefault(), nudge(-5))} aria-label="Bajar tempo">
            <Icon name="minus" size={26} />
          </button>
          <div>
            <div style={{ fontSize: 72, fontWeight: 850, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{bpm}</div>
            <div className="small muted">BPM · {tempoName(bpm)}</div>
          </div>
          <button className="icon-btn big" onClick={() => nudge(1)} onContextMenu={(e) => (e.preventDefault(), nudge(5))} aria-label="Subir tempo">
            <Icon name="plus" size={26} />
          </button>
        </div>
        <input type="range" min={30} max={240} value={bpm} onChange={(e) => setBpm(+e.target.value)} className="range mt" aria-label="Tempo" style={{ width: '100%' }} />
        <div className="row mt">
          <button className="btn ghost" onClick={tap} style={{ flex: 1 }}>
            <Icon name="hand" size={18} /> Marcar tempo
          </button>
          <button className={'btn ' + (running ? 'dark' : '')} onClick={toggle} style={{ flex: 1.4 }}>
            <Icon name={running ? 'pause' : 'play'} size={18} /> {running ? 'Parar' : 'Empezar'}
          </button>
        </div>
        {running && <p className="tiny dim mt-s">Compás {bars}</p>}
      </div>

      <div className="card col">
        <div className="eyebrow">Compás</div>
        <Seg value={sig} onChange={setSig} options={SIGNATURES.map((x) => ({ value: x.value, label: x.value }))} />
        {sig !== '6/8' && (
          <>
            <div className="eyebrow mt-s">Subdivisión</div>
            <Seg
              value={sub}
              onChange={setSub}
              options={[
                { value: 1, label: <span style={{ fontSize: 13 }}>Negras</span> },
                { value: 2, label: <span style={{ fontSize: 13 }}>Corcheas</span> },
                { value: 3, label: <span style={{ fontSize: 13 }}>Tresillos</span> },
                { value: 4, label: <span style={{ fontSize: 13 }}>Semicor.</span> },
              ]}
            />
          </>
        )}
        <div className="eyebrow mt-s">Sonido</div>
        <Seg
          value={sound}
          onChange={setSound}
          options={[
            { value: 'wood', label: 'Madera' },
            { value: 'click', label: 'Clic' },
          ]}
        />
        <div className="row between mt-s">
          <span>Acentuar el primer tiempo</span>
          <Switch on={accent} onChange={setAccent} label="Acentuar el primer tiempo" />
        </div>
      </div>

      <div className="card col">
        <div className="row between">
          <div>
            <div className="title-s">Entrenador de velocidad</div>
            <div className="tiny muted">Sube el tempo poco a poco mientras tocas</div>
          </div>
          <Switch on={trainer} onChange={setTrainer} label="Entrenador de velocidad" />
        </div>
        {trainer && (
          <div className="grid-3 mt-s">
            <label className="field">
              <span className="tiny muted">Subir</span>
              <select className="input" value={step} onChange={(e) => setStep(+e.target.value)}>
                {[2, 4, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    +{n} BPM
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="tiny muted">Cada</span>
              <select className="input" value={every} onChange={(e) => setEvery(+e.target.value)}>
                {[1, 2, 4, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'compás' : 'compases'}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="tiny muted">Hasta</span>
              <select className="input" value={target} onChange={(e) => setTarget(+e.target.value)}>
                {[80, 100, 120, 140, 160, 180, 200].map((n) => (
                  <option key={n} value={n}>
                    {n} BPM
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
