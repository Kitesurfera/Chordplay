import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { ChordDiagram } from '../../components/ChordDiagram';
import { ChordPractice } from '../../components/practice';
import { Seg, Stars } from '../../components/ui';
import { useInstrument } from '../../lib/hooks';
import { useApp, type SkillLevel } from '../../lib/store';
import { STARTER_CHORDS, getShapes, shapeMidis, type ChordShape, type InstrumentId } from '../../lib/instruments';
import { chordPcs, displayChord, mod12, parseChord } from '../../lib/music';
import { sfx, strum, unlockAudio } from '../../lib/audio';
import { confetti } from '../../lib/confetti';
import { go } from '../../lib/router';

export function chordPool(inst: InstrumentId, skill: SkillLevel, mastered: string[] = []): string[] {
  const n = { first: 5, beginner: 8, casual: 12, intermediate: 18 }[skill];
  const base = STARTER_CHORDS[inst].slice(0, n);
  for (const m of mastered) if (!base.includes(m) && STARTER_CHORDS[inst].includes(m)) base.push(m);
  return base;
}

function shuffle<T>(a: T[]): T[] {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

function pickRounds(pool: string[], n: number): string[] {
  const out: string[] = [];
  let bag: string[] = [];
  while (out.length < n) {
    if (!bag.length) bag = shuffle(pool);
    const c = bag.pop()!;
    if (out[out.length - 1] !== c) out.push(c);
  }
  return out;
}

function Results({ title, stars, lines, onAgain }: { title: string; stars: number; lines: [string, string][]; onAgain: () => void }) {
  useEffect(() => {
    confetti({ count: stars === 3 ? 160 : 90 });
    sfx.fanfare();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="col center" style={{ alignItems: 'center', paddingTop: 20 }}>
      <h2 className="title-xl">{title}</h2>
      <Stars value={stars} size={40} />
      <div className="grid-2 mt" style={{ width: '100%' }}>
        {lines.map(([k, v]) => (
          <div key={k} className="card center">
            <div className="eyebrow">{k}</div>
            <div className="title-l">{v}</div>
          </div>
        ))}
      </div>
      <div className="col mt-l" style={{ width: '100%' }}>
        <button className="btn block" onClick={onAgain}>
          <Icon name="refresh" size={18} /> Jugar otra vez
        </button>
        <button className="btn ghost block" onClick={() => go('/tools', true)}>
          Volver a Práctica
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Play the chord you see / from memory

export function ChordGame({ memory }: { memory: boolean }) {
  const { inst, notation } = useInstrument();
  const skill = useApp((s) => s.skill);
  const mastered = useApp((s) => s.chordsMastered);
  const recordTool = useApp((s) => s.recordTool);
  const [game, setGame] = useState(0);
  const rounds = useMemo(() => pickRounds(chordPool(inst, skill, mastered), 6), [inst, skill, game]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [hint, setHint] = useState(false);
  const [results, setResults] = useState<{ stars: number; manual?: boolean; hint: boolean }[]>([]);
  const [start] = useState(() => performance.now());
  const done = i >= rounds.length;

  useEffect(() => {
    if (!done) return;
    const avg = results.reduce((a, r) => a + (r.manual ? 1 : r.hint ? 2 : r.stars), 0) / results.length;
    const stars = avg >= 2.6 ? 3 : avg >= 1.8 ? 2 : 1;
    recordTool(memory ? 'memory' : 'see', Math.round(avg * 100), stars, 10 + stars * 5);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) {
    const secs = Math.round((performance.now() - start) / 1000);
    const avg = results.reduce((a, r) => a + (r.manual ? 1 : r.hint ? 2 : r.stars), 0) / results.length;
    return (
      <Results
        title="¡Ronda completada!"
        stars={avg >= 2.6 ? 3 : avg >= 1.8 ? 2 : 1}
        lines={[
          ['Acordes', String(rounds.length)],
          ['Tiempo', `${secs} s`],
        ]}
        onAgain={() => {
          setGame(game + 1);
          setI(0);
          setResults([]);
        }}
      />
    );
  }

  return (
    <div className="col">
      <div className="row gap-s">
        {rounds.map((_, k) => (
          <div key={k} style={{ flex: 1, height: 6, borderRadius: 3, background: k < i ? 'var(--mint)' : k === i ? 'var(--amber)' : 'rgba(255,255,255,.12)' }} />
        ))}
      </div>
      <div className="card pad-l">
        <ChordPractice
          key={i + rounds[i]}
          chord={rounds[i]}
          reps={1}
          stringByString={false}
          showDiagram={!memory || hint}
          onComplete={(r) => {
            setResults((x) => [...x, { ...r, hint }]);
            window.setTimeout(() => {
              setHint(false);
              setI(i + 1);
            }, 700);
          }}
        />
        {memory && !hint && (
          <button className="link-btn" style={{ width: '100%', justifyContent: 'center' }} onClick={() => setHint(true)}>
            <Icon name="eye" size={16} /> &nbsp;Ver el diagrama (pista)
          </button>
        )}
      </div>
      <p className="tiny dim center">
        {memory ? `Toca ${displayChord(rounds[i], notation)} sin mirar el diagrama.` : 'Coloca los dedos como en el diagrama y rasguea.'}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ear trainer

export function EarTrainer() {
  const { inst, tuning, timbre, notation } = useInstrument();
  const skill = useApp((s) => s.skill);
  const recordTool = useApp((s) => s.recordTool);
  const unlock = useApp((s) => s.unlock);
  const [mode, setMode] = useState<'quality' | 'chords'>('quality');
  const [q, setQ] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const TOTAL = 10;
  const pool = useMemo(() => chordPool(inst, skill).filter((c) => !c.includes('7')), [inst, skill]);
  const question = useMemo(() => {
    if (mode === 'quality') {
      const roots = ['C', 'D', 'E', 'G', 'A'];
      const r = roots[Math.floor(Math.random() * roots.length)];
      const minor = Math.random() < 0.5;
      return { chord: r + (minor ? 'm' : ''), options: ['Mayor', 'Menor'], correct: minor ? 'Menor' : 'Mayor' };
    }
    const chord = pool[Math.floor(Math.random() * pool.length)];
    const others = shuffle(pool.filter((c) => c !== chord)).slice(0, 3);
    return { chord, options: shuffle([chord, ...others]), correct: chord };
  }, [mode, q, pool]); // eslint-disable-line react-hooks/exhaustive-deps

  const play = async () => {
    await unlockAudio();
    const shape = getShapes(inst, question.chord, tuning)[0];
    if (shape) strum(shapeMidis(shape, tuning), { timbre, spread: 0.035 });
  };

  useEffect(() => {
    if (q < TOTAL) {
      const t = window.setTimeout(play, 350);
      return () => window.clearTimeout(t);
    }
  }, [question]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (o: string) => {
    if (answer) return;
    setAnswer(o);
    const ok = o === question.correct;
    if (ok) {
      sfx.success();
      setScore(score + 1);
      const s = streak + 1;
      setStreak(s);
      setBest(Math.max(best, s));
      if (s >= 10) unlock('ear-10');
    } else {
      sfx.error();
      setStreak(0);
    }
    window.setTimeout(() => {
      setAnswer(null);
      const n = q + 1;
      setQ(n);
      if (n >= TOTAL) {
        const final = score + (ok ? 1 : 0);
        recordTool('ear', final, final >= 9 ? 3 : final >= 7 ? 2 : 1, 5 + final * 2);
      }
    }, 1100);
  };

  if (q >= TOTAL)
    return (
      <Results
        title={score >= 9 ? '¡Oído de oro!' : score >= 7 ? '¡Muy buen oído!' : '¡Sigue entrenando!'}
        stars={score >= 9 ? 3 : score >= 7 ? 2 : 1}
        lines={[
          ['Aciertos', `${score}/${TOTAL}`],
          ['Mejor racha', String(best)],
        ]}
        onAgain={() => {
          setQ(0);
          setScore(0);
          setStreak(0);
        }}
      />
    );

  return (
    <div className="col">
      <Seg
        value={mode}
        onChange={(m) => {
          setMode(m);
          setQ(0);
          setScore(0);
          setStreak(0);
        }}
        options={[
          { value: 'quality', label: 'Mayor o menor' },
          { value: 'chords', label: '¿Qué acorde?' },
        ]}
      />
      <div className="row between small">
        <span className="muted">
          Pregunta {q + 1}/{TOTAL}
        </span>
        <span className="chip flame">
          <Icon name="flame" size={14} /> {streak}
        </span>
      </div>
      <div className="card pad-l center" style={{ paddingTop: 30, paddingBottom: 30 }}>
        <button className="icon-btn big pulse" style={{ width: 110, height: 110, background: 'var(--grad)', color: '#1a0f12', border: 0 }} onClick={play} aria-label="Escuchar otra vez">
          <Icon name="volume" size={46} />
        </button>
        <p className="muted small mt">{mode === 'quality' ? '¿Suena alegre (mayor) o triste (menor)?' : '¿Qué acorde has oído?'}</p>
      </div>
      <div className={mode === 'quality' ? 'grid-2' : 'grid-2'}>
        {question.options.map((o) => {
          const isRight = answer && o === question.correct;
          const isWrong = answer === o && o !== question.correct;
          return (
            <button
              key={o}
              className={'card tap center' + (isWrong ? ' shake' : '')}
              onClick={() => choose(o)}
              style={{
                fontSize: 22,
                fontWeight: 850,
                minHeight: 76,
                textAlign: 'center',
                borderColor: isRight ? 'var(--mint)' : isWrong ? 'var(--rose)' : undefined,
                background: isRight ? 'rgba(46,230,166,.15)' : isWrong ? 'rgba(255,77,126,.15)' : undefined,
              }}
            >
              {mode === 'quality' ? o : displayChord(o, notation)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Diagram quiz: what chord is this?

export function DiagramQuiz() {
  const { inst, tuning, notation, leftHanded } = useInstrument();
  const skill = useApp((s) => s.skill);
  const recordTool = useApp((s) => s.recordTool);
  const pool = useMemo(() => chordPool(inst, skill), [inst, skill]);
  const TOTAL = 10;
  const [q, setQ] = useState(0);
  const [score, setScore] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [t0, setT0] = useState(() => performance.now());
  const question = useMemo(() => {
    const chord = pool[Math.floor(Math.random() * pool.length)];
    const others = shuffle(pool.filter((c) => c !== chord)).slice(0, 3);
    return { chord, options: shuffle([chord, ...others]) };
  }, [q, pool]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (o: string) => {
    if (answer) return;
    setAnswer(o);
    const ok = o === question.chord;
    ok ? sfx.success() : sfx.error();
    if (ok) setScore((s) => s + 1);
    window.setTimeout(() => {
      setAnswer(null);
      const n = q + 1;
      setQ(n);
      if (n >= TOTAL) {
        const final = score + (ok ? 1 : 0);
        recordTool('quiz', final, final >= 9 ? 3 : final >= 7 ? 2 : 1, 5 + final * 2);
      }
    }, 900);
  };

  if (q >= TOTAL)
    return (
      <Results
        title="¡Quiz terminado!"
        stars={score >= 9 ? 3 : score >= 7 ? 2 : 1}
        lines={[
          ['Aciertos', `${score}/${TOTAL}`],
          ['Tiempo', `${Math.round((performance.now() - t0) / 1000)} s`],
        ]}
        onAgain={() => {
          setQ(0);
          setScore(0);
          setT0(performance.now());
        }}
      />
    );

  const shape = getShapes(inst, question.chord, tuning)[0];
  return (
    <div className="col">
      <div className="row between small">
        <span className="muted">
          {q + 1}/{TOTAL}
        </span>
        <span className="muted">{score} aciertos</span>
      </div>
      <div className="card pad-l">
        <div style={{ width: 200, margin: '0 auto' }}>
          <ChordDiagram key={q} shape={shape} tuning={tuning} leftHanded={leftHanded} showFingers animate />
        </div>
      </div>
      <div className="grid-2">
        {question.options.map((o) => {
          const right = answer && o === question.chord;
          const wrong = answer === o && o !== question.chord;
          return (
            <button key={o} className={'card tap' + (wrong ? ' shake' : '')} onClick={() => choose(o)} style={{ fontSize: 24, fontWeight: 850, textAlign: 'center', minHeight: 70, borderColor: right ? 'var(--mint)' : wrong ? 'var(--rose)' : undefined, background: right ? 'rgba(46,230,166,.15)' : wrong ? 'rgba(255,77,126,.15)' : undefined }}>
              {displayChord(o, notation)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Build the chord on an interactive fretboard

export function BuildChord() {
  const { inst, tuning, notation, leftHanded, timbre } = useInstrument();
  const skill = useApp((s) => s.skill);
  const recordTool = useApp((s) => s.recordTool);
  const pool = useMemo(() => chordPool(inst, skill), [inst, skill]);
  const TOTAL = 6;
  const [q, setQ] = useState(0);
  const [score, setScore] = useState(0);
  const target = useMemo(() => pool[Math.floor(Math.random() * pool.length)], [q, pool]); // eslint-disable-line react-hooks/exhaustive-deps
  const [frets, setFrets] = useState<number[]>(() => tuning.map(() => 0));
  const [feedback, setFeedback] = useState<'ok' | 'bad' | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    setFrets(tuning.map(() => 0));
    setFeedback(null);
    setTries(0);
  }, [q, tuning]);

  const shape: ChordShape = { frets, fingers: frets.map(() => 0), baseFret: 1 };

  const tap = (s: number, fret: number) => {
    setFeedback(null);
    setFrets((f) =>
      f.map((v, i) => {
        if (i !== s) return v;
        if (fret === 0) return inst === 'guitar' ? (v === -1 ? 0 : v === 0 ? -1 : 0) : 0;
        return v === fret ? 0 : fret;
      }),
    );
  };

  const check = async () => {
    const chord = parseChord(target)!;
    const want = new Set(chordPcs(chord));
    const played = frets.map((f, i) => (f >= 0 ? tuning[i] + f : -1)).filter((m) => m >= 0);
    const have = new Set(played.map(mod12));
    const sameSet = played.length >= (inst === 'guitar' ? 4 : 4) && [...have].every((p) => want.has(p)) && [...want].every((p) => have.has(p) || (want.size >= 4 && p === mod12(chord.root + 7)));
    const bassOk = inst !== 'guitar' || mod12(Math.min(...played)) === chord.root;
    await unlockAudio();
    strum(played, { timbre });
    if (sameSet && bassOk) {
      setFeedback('ok');
      sfx.success();
      const pts = tries === 0 ? 1 : 0.5;
      setScore((x) => x + pts);
      window.setTimeout(() => {
        const n = q + 1;
        setQ(n);
        if (n >= TOTAL) {
          const final = score + pts;
          recordTool('build', final, final >= 5.5 ? 3 : final >= 4 ? 2 : 1, 10 + Math.round(final * 3));
        }
      }, 1000);
    } else {
      setFeedback('bad');
      setTries((t) => t + 1);
      sfx.error();
    }
  };

  if (q >= TOTAL)
    return (
      <Results
        title="¡Constructora de acordes!"
        stars={score >= 5.5 ? 3 : score >= 4 ? 2 : 1}
        lines={[
          ['Puntos', `${score}/${TOTAL}`],
          ['Acordes', String(TOTAL)],
        ]}
        onAgain={() => {
          setQ(0);
          setScore(0);
        }}
      />
    );

  const solution = getShapes(inst, target, tuning)[0];
  return (
    <div className="col">
      <div className="row between small">
        <span className="muted">
          {q + 1}/{TOTAL}
        </span>
        <span className="muted">{score} puntos</span>
      </div>
      <div className="center">
        <div className="eyebrow">Construye</div>
        <div style={{ fontSize: 52, fontWeight: 850, lineHeight: 1.1 }}>{displayChord(target, notation)}</div>
      </div>
      <div className={'card pad-l' + (feedback === 'bad' ? ' shake' : '')} style={{ borderColor: feedback === 'ok' ? 'var(--mint)' : feedback === 'bad' ? 'var(--rose)' : undefined }}>
        <div style={{ width: 240, margin: '0 auto' }}>
          <ChordDiagram shape={shape} tuning={tuning} leftHanded={leftHanded} showNotes notation={notation} frets={5} onCellTap={tap} showFingers={false} />
        </div>
        <p className="tiny dim center mt-s">Toca los trastes para poner dedos. Toca encima de la cejuela para {inst === 'guitar' ? 'alternar al aire / silenciada' : 'dejar la cuerda al aire'}.</p>
      </div>
      {feedback === 'bad' && tries >= 2 && solution && (
        <div className="card row pop">
          <div style={{ width: 90 }}>
            <ChordDiagram shape={solution} tuning={tuning} leftHanded={leftHanded} compact />
          </div>
          <p className="small muted grow">Pista: una forma posible de {displayChord(target, notation)}.</p>
        </div>
      )}
      <div className="row">
        <button className="btn ghost" onClick={() => setFrets(tuning.map(() => 0))} aria-label="Reiniciar">
          <Icon name="refresh" size={18} />
        </button>
        <button className="btn grow" onClick={check}>
          Comprobar
        </button>
      </div>
    </div>
  );
}
