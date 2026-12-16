import { useMemo, useState, type ReactElement } from 'react';
import { Icon } from '../../components/Icon';
import { ChordDiagram } from '../../components/ChordDiagram';
import { ChangesPractice, RhythmPractice, type PracticeResult } from '../../components/practice';
import { Stars, TopBar } from '../../components/ui';
import { PATTERNS } from '../../data/patterns';
import { useInstrument, usePracticeClock } from '../../lib/hooks';
import { useApp } from '../../lib/store';
import { displayChord } from '../../lib/music';
import { go } from '../../lib/router';
import { BuildChord, ChordGame, DiagramQuiz, EarTrainer, chordPool } from './games';
import { MetronomeTool } from './metronome';
import { ChordLibrary } from './library';

const TITLES: Record<string, string> = {
  library: 'Biblioteca de acordes',
  see: 'Toca los acordes que ves',
  memory: 'Toca de memoria',
  quiz: 'Diagramas',
  build: 'Construye el acorde',
  ear: 'Entrenador de oído',
  changes: 'Cambios en un minuto',
  rhythm: 'Entrenador de rasgueo',
  metronome: 'Metrónomo',
};

export function ToolScreen({ id }: { id?: string }) {
  const tool = id && TITLES[id] ? id : 'library';
  const stat = useApp((s) => s.tools[tool]);
  usePracticeClock(tool !== 'metronome');
  let body: ReactElement;
  switch (tool) {
    case 'see':
      body = <ChordGame memory={false} />;
      break;
    case 'memory':
      body = <ChordGame memory />;
      break;
    case 'quiz':
      body = <DiagramQuiz />;
      break;
    case 'build':
      body = <BuildChord />;
      break;
    case 'ear':
      body = <EarTrainer />;
      break;
    case 'changes':
      body = <ChangesTool />;
      break;
    case 'rhythm':
      body = <RhythmTool />;
      break;
    case 'metronome':
      body = <MetronomeTool />;
      break;
    default:
      body = <ChordLibrary />;
  }
  return (
    <div className="screen">
      <TopBar
        title={TITLES[tool]}
        fallback="/tools"
        right={
          stat && stat.stars > 0 ? (
            <span className="row gap-s">
              <Stars value={stat.stars} size={14} />
            </span>
          ) : undefined
        }
      />
      {body}
    </div>
  );
}

// ---------------------------------------------------------------------------

function PairPicker({ pool, value, onChange }: { pool: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const { notation } = useInstrument();
  const toggle = (c: string) => {
    if (value.includes(c)) onChange(value.filter((x) => x !== c));
    else onChange([...value, c].slice(-2));
  };
  return (
    <div className="row wrap gap-s">
      {pool.map((c) => (
        <button key={c} className={'chip' + (value.includes(c) ? ' on' : '')} onClick={() => toggle(c)} style={{ minWidth: 52, justifyContent: 'center' }}>
          {displayChord(c, notation)}
        </button>
      ))}
    </div>
  );
}

const CLASSIC_PAIRS: Record<string, string[][]> = {
  guitar: [
    ['Em', 'G'],
    ['C', 'G'],
    ['Am', 'C'],
    ['D', 'A'],
    ['G', 'D'],
    ['C', 'F'],
  ],
  ukulele: [
    ['C', 'Am'],
    ['C', 'F'],
    ['F', 'G'],
    ['G', 'C'],
    ['Am', 'Dm'],
    ['G7', 'C'],
  ],
};

function ChangesTool() {
  const { inst, tuning, notation, leftHanded, shapeFor } = useInstrument();
  const skill = useApp((s) => s.skill);
  const best = useApp((s) => s.tools.changes?.best ?? 0);
  const recordTool = useApp((s) => s.recordTool);
  const pool = useMemo(() => chordPool(inst, skill), [inst, skill]);
  const [pair, setPair] = useState<string[]>(CLASSIC_PAIRS[inst][0]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<PracticeResult | null>(null);

  if (running)
    return (
      <div className="card pad-l">
        <ChangesPractice
          chords={pair}
          onComplete={(r) => {
            setRunning(false);
            setResult(r);
            const score = r.score ?? 0;
            recordTool('changes', score, r.stars, 8 + Math.min(20, score));
          }}
        />
      </div>
    );

  return (
    <div className="col">
      <div className="card glow-card">
        <div className="row between">
          <div>
            <div className="eyebrow">Tu récord</div>
            <div className="title-xl">{best} cambios</div>
          </div>
          <Icon name="bolt" size={40} />
        </div>
        <p className="small muted">Cambia entre dos acordes tantas veces como puedas en 60 segundos. El micro cuenta cada cambio limpio (o tócalo en la pantalla).</p>
      </div>
      {result && (
        <div className="card row pop">
          <Stars value={result.stars} size={22} />
          <div className="grow">
            <div className="title-s">{result.score ?? 0} cambios</div>
            <div className="tiny muted">{(result.score ?? 0) >= 30 ? '¡Manos rápidas!' : 'Objetivo: 30 cambios por minuto'}</div>
          </div>
        </div>
      )}
      <div className="eyebrow">Parejas clásicas</div>
      <div className="hscroll" style={{ gap: 8 }}>
        {CLASSIC_PAIRS[inst].map((p) => (
          <button key={p.join()} className={'chip' + (p.join() === pair.join() ? ' on' : '')} style={{ flexShrink: 0 }} onClick={() => setPair(p)}>
            {p.map((c) => displayChord(c, notation)).join(' ↔ ')}
          </button>
        ))}
      </div>
      <div className="eyebrow">O elige dos acordes</div>
      <PairPicker pool={pool} value={pair} onChange={setPair} />
      <div className="grid-2">
        {pair.map((c) => {
          const shape = shapeFor(c);
          return (
            <div key={c} className="card center">
              <div className="title-m">{displayChord(c, notation)}</div>
              {shape && (
                <div style={{ width: 110, margin: '0 auto' }}>
                  <ChordDiagram shape={shape} tuning={tuning} leftHanded={leftHanded} compact />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn block" disabled={pair.length !== 2} onClick={() => setRunning(true)}>
        <Icon name="timer" size={18} /> Empezar 60 segundos
      </button>
    </div>
  );
}

function RhythmTool() {
  const { inst, notation } = useInstrument();
  const recordTool = useApp((s) => s.recordTool);
  const [patternId, setPatternId] = useState('down4');
  const [chord, setChord] = useState(inst === 'ukulele' ? 'C' : 'G');
  const [run, setRun] = useState(0);
  const pool = STARTER(inst);
  const p = PATTERNS.find((x) => x.id === patternId)!;
  return (
    <div className="col">
      <div className="eyebrow">Patrón</div>
      <div className="col" style={{ gap: 8 }}>
        {PATTERNS.map((pt) => (
          <button key={pt.id} className={'card tap row' + (pt.id === patternId ? ' on' : '')} style={{ borderColor: pt.id === patternId ? 'var(--mint)' : undefined, padding: '10px 14px', textAlign: 'left' }} onClick={() => setPatternId(pt.id)}>
            <div className="grow">
              <div className="title-s">{pt.name}</div>
              <div className="tiny muted">{pt.desc}</div>
            </div>
            <div className="row" style={{ gap: 2, fontWeight: 850, fontSize: 15, fontFamily: 'ui-monospace, monospace' }}>
              {pt.steps.map((s, i) => (
                <span key={i} style={{ color: s === '-' ? 'rgba(255,255,255,.25)' : s === 'U' ? 'var(--sky)' : 'var(--amber)', width: 11, textAlign: 'center' }}>
                  {s === 'D' ? '↓' : s === 'U' ? '↑' : s === 'B' ? '•' : '·'}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>
      <div className="eyebrow">Acorde</div>
      <div className="row wrap gap-s">
        {pool.map((c) => (
          <button key={c} className={'chip' + (c === chord ? ' on' : '')} onClick={() => setChord(c)} style={{ minWidth: 48, justifyContent: 'center' }}>
            {displayChord(c, notation)}
          </button>
        ))}
      </div>
      <div className="card pad-l">
        <RhythmPractice
          key={patternId + chord + run}
          patternId={p.id}
          chord={chord}
          onComplete={(r) => {
            recordTool('rhythm', r.score ?? 0, r.stars, 8 + r.stars * 4);
            setRun((n) => n + 1);
          }}
        />
      </div>
      <button className="link-btn" onClick={() => go('/tool/metronome')}>
        <Icon name="metronome" size={16} /> &nbsp;Practicar libre con el metrónomo
      </button>
    </div>
  );
}

const STARTER = (inst: string) => (inst === 'ukulele' ? ['C', 'Am', 'F', 'G', 'Em', 'Dm'] : ['G', 'C', 'D', 'Em', 'Am', 'E']);
