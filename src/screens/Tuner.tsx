import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { MicPrompt, Seg, Sheet, Switch } from '../components/ui';
import { getTuning, INSTRUMENTS, type InstrumentId } from '../lib/instruments';
import { centsBetween, freqToMidi, midiName, midiToFreq, mod12, pcName } from '../lib/music';
import { detectPitch, PitchSmoother } from '../lib/pitch';
import { mic, useFrame, useMic } from '../lib/mic';
import { referenceTone, sfx, unlockAudio } from '../lib/audio';
import { useApp } from '../lib/store';
import { confetti } from '../lib/confetti';

const IN_TUNE = 5; // cents
const HOLD_MS = 650;

interface Props {
  instrument: InstrumentId;
  embedded?: boolean;
  onAllTuned?: () => void;
}

export function TunerPanel({ instrument, embedded, onAllTuned }: Props) {
  const { status, start, error, active } = useMic();
  const a4 = useApp((s) => s.a4);
  const notation = useApp((s) => s.notation);
  const tuningId = useApp((s) => s.tunings[instrument]);
  const tuning = getTuning(instrument, tuningId);
  const [auto, setAuto] = useState(true);
  const [chromatic, setChromatic] = useState(false);
  const [selected, setSelected] = useState(0);
  const [tuned, setTuned] = useState<boolean[]>(() => tuning.notes.map(() => false));
  const [reading, setReading] = useState<{ freq: number; cents: number; target: number; midi: number } | null>(null);
  const smoother = useRef(new PitchSmoother(5));
  const holdStart = useRef<number | null>(null);
  const lastHeard = useRef(0);
  const lastFrame = useRef(0);
  const history = useRef<number[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const completed = useRef(false);

  useEffect(() => {
    setTuned(tuning.notes.map(() => false));
    setSelected(0);
    completed.current = false;
  }, [tuning.id, instrument]); // eslint-disable-line react-hooks/exhaustive-deps

  const minFreq = midiToFreq(Math.min(...tuning.notes) - 5, a4) * 0.85;

  useFrame((t) => {
    if (t - lastFrame.current < 28) return;
    lastFrame.current = t;
    const buf = mic.readTime();
    if (!buf) return;
    const { freq, clarity } = detectPitch(buf, mic.sampleRate, Math.max(50, minFreq), 1500, 0.13);
    let entry: number | null = null;
    if (freq > 0 && clarity > 0.82) {
      const f = smoother.current.push(freq);
      lastHeard.current = t;
      let targetIdx = selected;
      let targetMidi: number;
      if (chromatic) {
        targetMidi = Math.round(freqToMidi(f, a4));
      } else {
        if (auto) {
          let best = Infinity;
          tuning.notes.forEach((n, i) => {
            const d = Math.abs(centsBetween(f, midiToFreq(n, a4)));
            if (d < best) {
              best = d;
              targetIdx = i;
            }
          });
          if (targetIdx !== selected) setSelected(targetIdx);
        }
        targetMidi = tuning.notes[targetIdx];
      }
      const cents = centsBetween(f, midiToFreq(targetMidi, a4));
      setReading({ freq: f, cents, target: targetIdx, midi: targetMidi });
      entry = Math.max(-50, Math.min(50, cents));
      if (!chromatic && Math.abs(cents) <= IN_TUNE) {
        if (holdStart.current === null) holdStart.current = t;
        else if (t - holdStart.current > HOLD_MS && !tuned[targetIdx]) {
          holdStart.current = null;
          const next = tuned.map((v, i) => (i === targetIdx ? true : v));
          setTuned(next);
          sfx.inTune();
          navigator.vibrate?.(30);
          if (next.every(Boolean) && !completed.current) {
            completed.current = true;
            confetti({ count: 140 });
            const st = useApp.getState();
            st.unlock('first-tune');
            st.addXp(15);
            onAllTuned?.();
          } else if (auto) {
            // nothing: auto mode follows whatever string is played
          } else {
            const nextIdx = next.findIndex((v) => !v);
            if (nextIdx >= 0) setSelected(nextIdx);
          }
        }
      } else holdStart.current = null;
    } else if (t - lastHeard.current > 1200) {
      smoother.current.reset();
      holdStart.current = null;
      if (reading) setReading(null);
    }
    history.current.push(entry ?? NaN);
    if (history.current.length > 140) history.current.shift();
    drawHistory();
  }, active);

  const drawHistory = () => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== w * dpr) {
      c.width = w * dpr;
      c.height = h * dpr;
    }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // in-tune band
    g.fillStyle = 'rgba(46,230,166,0.10)';
    const band = (IN_TUNE / 50) * (w / 2);
    g.fillRect(w / 2 - band, 0, band * 2, h);
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.setLineDash([3, 5]);
    g.beginPath();
    g.moveTo(w / 2, 0);
    g.lineTo(w / 2, h);
    g.stroke();
    g.setLineDash([]);
    const pts = history.current;
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    let drawing = false;
    for (let i = 0; i < pts.length; i++) {
      const v = pts[i];
      const y = h - (i / 140) * h;
      if (Number.isNaN(v)) {
        if (drawing) g.stroke();
        drawing = false;
        continue;
      }
      const x = w / 2 + (v / 50) * (w / 2);
      if (!drawing) {
        g.beginPath();
        g.strokeStyle = Math.abs(v) <= IN_TUNE ? '#2ee6a6' : '#ffb547';
        g.moveTo(x, y);
        drawing = true;
      } else g.lineTo(x, y);
    }
    if (drawing) g.stroke();
  };

  const cents = reading?.cents ?? 0;
  const inTune = !!reading && Math.abs(cents) <= IN_TUNE;
  const clamped = Math.max(-50, Math.min(50, cents));
  const angle = (clamped / 50) * 62;
  const color = !reading ? 'var(--dim)' : inTune ? 'var(--mint)' : Math.abs(cents) < 15 ? 'var(--amber)' : 'var(--coral)';
  const noteMidi = reading ? (chromatic ? reading.midi : tuning.notes[reading.target]) : tuning.notes[selected];
  const noteLabel = pcName(mod12(noteMidi), notation);
  const octave = Math.floor(noteMidi / 12) - 1;

  const hint = !reading
    ? active
      ? auto
        ? 'Toca cualquier cuerda'
        : `Toca la cuerda ${pcName(tuning.notes[selected], notation)}`
      : ''
    : inTune
      ? '¡Afinada!'
      : cents < 0
        ? 'Grave: tensa la cuerda'
        : 'Aguda: afloja la cuerda';

  const playRef = async (i: number) => {
    await unlockAudio();
    setSelected(i);
    if (!chromatic) setAuto(false);
    referenceTone(tuning.notes[i], instrument === 'ukulele' ? 'ukulele' : 'guitar');
  };

  if (!active) {
    return (
      <div className="col" style={{ alignItems: 'stretch' }}>
        <TunerHeadstock instrument={instrument} notes={tuning.notes} selected={-1} tuned={tuned} onSelect={playRef} notation={notation} />
        <MicPrompt status={status} error={error} onStart={start}>
          <p className="tiny dim">Mientras tanto, toca una nota del clavijero para escuchar el tono de referencia.</p>
        </MicPrompt>
      </div>
    );
  }

  return (
    <div className="col gap-l">
      {/* Gauge */}
      <div style={{ position: 'relative', paddingBottom: 44 }}>
        <svg viewBox="0 0 300 175" style={{ width: '100%', display: 'block' }} aria-hidden="true">
          <defs>
            <linearGradient id="arcGrad" x1="0" x2="1">
              <stop offset="0" stopColor="#ff4d7e" />
              <stop offset="0.38" stopColor="#ffb547" />
              <stop offset="0.5" stopColor="#2ee6a6" />
              <stop offset="0.62" stopColor="#ffb547" />
              <stop offset="1" stopColor="#ff4d7e" />
            </linearGradient>
          </defs>
          {Array.from({ length: 21 }, (_, i) => {
            const c = -50 + i * 5;
            const a = ((c / 50) * 62 - 90) * (Math.PI / 180);
            const major = c % 25 === 0;
            const r1 = major ? 118 : 124;
            return (
              <line
                key={i}
                x1={150 + Math.cos(a) * r1}
                y1={160 + Math.sin(a) * r1}
                x2={150 + Math.cos(a) * 134}
                y2={160 + Math.sin(a) * 134}
                stroke={c === 0 ? '#2ee6a6' : 'rgba(255,255,255,.35)'}
                strokeWidth={c === 0 ? 3 : major ? 2.2 : 1.4}
                strokeLinecap="round"
              />
            );
          })}
          <path d={describeArc(150, 160, 142, -62, 62)} fill="none" stroke="url(#arcGrad)" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
          <text x="22" y="170" fill="#7a7499" fontSize="12" fontWeight="700">
            ♭
          </text>
          <text x="270" y="170" fill="#7a7499" fontSize="12" fontWeight="700">
            ♯
          </text>
          <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '150px 160px', transition: 'transform .12s linear' }}>
            <line x1="150" y1="160" x2="150" y2="34" stroke={inTune ? '#2ee6a6' : '#f6f4ff'} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="150" cy="34" r="6" fill={inTune ? '#2ee6a6' : '#f6f4ff'} />
          </g>
        </svg>
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center', pointerEvents: 'none' }}>
          <div
            className={inTune ? 'pop' : ''}
            key={inTune ? 'in' : 'out'}
            style={{
              display: 'inline-grid',
              placeItems: 'center',
              minWidth: 92,
              height: 92,
              padding: '0 16px',
              borderRadius: 46,
              background: inTune ? 'rgba(46,230,166,.16)' : 'rgba(255,255,255,.06)',
              border: `2px solid ${color}`,
              boxShadow: inTune ? '0 0 40px rgba(46,230,166,.35)' : 'none',
              transition: 'all .25s',
            }}
          >
            <span style={{ fontSize: noteLabel.length > 2 ? 30 : 40, fontWeight: 850, color: reading ? 'var(--text)' : 'var(--dim)', lineHeight: 1 }}>
              {noteLabel}
              <sub style={{ fontSize: 14, color: 'var(--muted)', marginLeft: 2 }}>{octave}</sub>
            </span>
          </div>
        </div>
      </div>
      <div className="col center" style={{ gap: 2, marginTop: -8 }}>
        <div className="title-m" style={{ color }}>
          {hint}
        </div>
        <div className="tiny muted">
          {reading ? `${reading.freq.toFixed(1)} Hz · ${cents > 0 ? '+' : ''}${cents.toFixed(0)} cents` : `Objetivo ${midiName(noteMidi, notation)} · ${midiToFreq(noteMidi, a4).toFixed(1)} Hz`}
        </div>
      </div>
      <canvas ref={canvasRef} style={{ width: '100%', height: 56, display: 'block', borderRadius: 14, background: 'rgba(255,255,255,.03)' }} aria-hidden="true" />

      {!chromatic && <TunerHeadstock instrument={instrument} notes={tuning.notes} selected={selected} tuned={tuned} onSelect={playRef} notation={notation} />}

      <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <Seg
          value={chromatic ? 'chrom' : 'inst'}
          onChange={(v) => setChromatic(v === 'chrom')}
          options={[
            { value: 'inst', label: INSTRUMENTS[instrument].name },
            { value: 'chrom', label: 'Cromático' },
          ]}
        />
        {!chromatic && (
          <label className="row gap-s small" style={{ fontWeight: 700 }}>
            AUTO <Switch on={auto} onChange={setAuto} label="Detección automática de cuerda" />
          </label>
        )}
      </div>
      {!embedded && !chromatic && (
        <p className="tiny dim center">
          {tuned.filter(Boolean).length}/{tuned.length} cuerdas afinadas · toca una nota del clavijero para oír la referencia
        </p>
      )}
    </div>
  );
}

function describeArc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  };
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`;
}

/** Headstock with pegs and string buttons laid out like the real instrument. */
export function TunerHeadstock({ instrument, notes, selected, tuned, onSelect, notation }: { instrument: InstrumentId; notes: number[]; selected: number; tuned: boolean[]; onSelect: (i: number) => void; notation: 'en' | 'latin' }) {
  const uke = instrument === 'ukulele';
  const perSide = uke ? 2 : 3;
  // Left column top→bottom and right column top→bottom (string indexes).
  const left = uke ? [1, 0] : [2, 1, 0];
  const right = uke ? [2, 3] : [3, 4, 5];
  const W = 320;
  const H = uke ? 230 : 290;
  const topY = 34;
  const gap = uke ? 74 : 72;
  const pegY = (row: number) => topY + 20 + row * gap;
  const nutY = H - 10;
  const stringX = (i: number) => {
    const n = notes.length;
    return 160 - (n - 1) * 5 + i * 10;
  };
  return (
    <div style={{ position: 'relative', width: '100%', maxWidth: 380, margin: '0 auto' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }} aria-hidden="true">
        <defs>
          <linearGradient id="hsWood" x1="0" x2="1">
            <stop offset="0" stopColor="#6b3d1f" />
            <stop offset="0.5" stopColor="#a5652f" />
            <stop offset="1" stopColor="#6b3d1f" />
          </linearGradient>
          <linearGradient id="hsPeg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f6f4ff" />
            <stop offset="1" stopColor="#a9a3c4" />
          </linearGradient>
        </defs>
        <path
          d={uke ? `M112 ${topY} Q160 ${topY - 26} 208 ${topY} L198 ${nutY} L122 ${nutY} Z` : `M104 ${topY} Q160 ${topY - 30} 216 ${topY} L196 ${nutY} L124 ${nutY} Z`}
          fill="url(#hsWood)"
          stroke="rgba(255,255,255,.12)"
        />
        <rect x={uke ? 120 : 122} y={nutY - 8} width={uke ? 80 : 76} height="9" rx="3" fill="#efe6d4" />
        {Array.from({ length: perSide }, (_, row) => (
          <g key={row}>
            {[-1, 1].map((side) => {
              const cx = 160 + side * (uke ? 48 : 56);
              const y = pegY(row);
              return (
                <g key={side}>
                  <rect x={side < 0 ? cx - 50 : cx + 8} y={y - 9} width="42" height="18" rx="9" fill="url(#hsPeg)" />
                  <circle cx={cx} cy={y} r="11" fill="#2b2547" stroke="#d6d0ea" strokeWidth="3" />
                </g>
              );
            })}
          </g>
        ))}
        {/* strings from pegs to nut */}
        {[...left.map((s, row) => ({ s, row, side: -1 })), ...right.map((s, row) => ({ s, row, side: 1 }))].map(({ s, row, side }) => {
          const x0 = 160 + side * (uke ? 48 : 56);
          const on = s === selected;
          return (
            <path
              key={s}
              d={`M${x0} ${pegY(row)} L${stringX(s)} ${nutY - 8} L${stringX(s)} ${H}`}
              fill="none"
              stroke={tuned[s] ? '#2ee6a6' : on ? '#ffb547' : 'rgba(246,244,255,.8)'}
              strokeWidth={on ? 2.6 : uke ? 1.6 : 1 + (5 - s) * 0.25}
              style={{ transition: 'stroke .25s' }}
            />
          );
        })}
      </svg>
      {[...left.map((s, row) => ({ s, row, side: 'left' as const })), ...right.map((s, row) => ({ s, row, side: 'right' as const }))].map(({ s, row, side }) => {
        const on = s === selected;
        const done = tuned[s];
        return (
          <button
            key={s}
            onClick={() => onSelect(s)}
            aria-label={`Cuerda ${notes.length - s}: ${pcName(notes[s], notation)}${done ? ', afinada' : ''}. Tocar referencia`}
            style={{
              position: 'absolute',
              [side]: 0,
              top: `${(pegY(row) / H) * 100}%`,
              transform: 'translateY(-50%)',
              width: 52,
              height: 52,
              borderRadius: 16,
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              fontSize: pcName(notes[s], notation).length > 2 ? 14 : 18,
              background: on ? 'var(--text)' : done ? 'rgba(46,230,166,.14)' : 'var(--card)',
              color: on ? 'var(--bg)' : done ? 'var(--mint)' : 'var(--text)',
              border: `2px solid ${done ? 'var(--mint)' : on ? 'var(--text)' : 'var(--line-2)'}`,
              transition: 'all .2s',
            }}
          >
            {pcName(notes[s], notation)}
            {done && (
              <span style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, background: 'var(--mint)', color: '#06261c', display: 'grid', placeItems: 'center' }}>
                <Icon name="check" size={13} stroke={3} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TunerScreen() {
  const instrument = useApp((s) => s.instrument);
  const patch = useApp((s) => s.patch);
  const tunings = useApp((s) => s.tunings);
  const a4 = useApp((s) => s.a4);
  const [inst, setInst] = useState<InstrumentId>(instrument);
  const [sheet, setSheet] = useState(false);
  const tuning = getTuning(inst, tunings[inst]);
  const addPractice = useApp((s) => s.addPractice);

  useEffect(() => {
    const t = window.setInterval(() => document.visibilityState === 'visible' && addPractice(10), 10000);
    return () => window.clearInterval(t);
  }, [addPractice]);

  const label = useMemo(() => tuning.name.replace(/\s*\(.*\)/, ''), [tuning]);

  return (
    <div className="screen">
      <div className="row between" style={{ minHeight: 52 }}>
        <h1 className="title-l">Afinador</h1>
        <button className="chip" onClick={() => setSheet(true)} aria-label="Cambiar afinación">
          {label} · {a4} Hz <Icon name="down" size={16} />
        </button>
      </div>
      <div className="mt mb">
        <Seg
          value={inst}
          onChange={setInst}
          options={[
            { value: 'guitar', label: 'Guitarra' },
            { value: 'ukulele', label: 'Ukelele' },
          ]}
        />
      </div>
      <TunerPanel key={inst + tuning.id} instrument={inst} />
      <Sheet open={sheet} onClose={() => setSheet(false)} label="Afinación">
        <div className="title-m mb">Afinación · {INSTRUMENTS[inst].name}</div>
        <div className="col gap-s">
          {INSTRUMENTS[inst].tunings.map((t) => (
            <button
              key={t.id}
              className="list-row"
              onClick={() => {
                patch({ tunings: { ...tunings, [inst]: t.id } });
                setSheet(false);
              }}
            >
              <div className="grow">
                <div style={{ fontWeight: 700 }}>{t.name}</div>
                <div className="tiny muted">{t.notes.map((n) => midiName(n)).join(' · ')}</div>
              </div>
              {t.id === tuning.id && <Icon name="check" style={{ color: 'var(--mint)' }} />}
            </button>
          ))}
        </div>
        <div className="divider" />
        <div className="field">
          <label htmlFor="a4">Calibración del La (A4): {a4} Hz</label>
          <input id="a4" type="range" min={430} max={450} step={1} value={a4} onChange={(e) => patch({ a4: Number(e.target.value) })} />
          <div className="row between tiny dim">
            <span>430</span>
            <button className="link-btn" onClick={() => patch({ a4: 440 })}>
              Restablecer 440
            </button>
            <span>450</span>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
