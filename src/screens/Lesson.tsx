import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { Stars, TopBar, VideoEmbed } from '../components/ui';
import { ChordDiagram } from '../components/ChordDiagram';
import { ChangesPractice, ChordPractice, ProgressionPractice, RhythmPractice, StringsPractice, type PracticeResult } from '../components/practice';
import { TunerPanel } from './Tuner';
import { SongPlayer } from './SongView';
import { allLessons, findLesson, type Lesson } from '../data/lessons';
import { patternById } from '../data/patterns';
import { songById } from '../data/songs';
import { useApp } from '../lib/store';
import { go } from '../lib/router';
import { useInstrument, usePracticeClock, useWakeLock } from '../lib/hooks';
import { displayChord, parseChord } from '../lib/music';
import { shapeMidis } from '../lib/instruments';
import { arpeggio, strum, unlockAudio } from '../lib/audio';
import { confetti } from '../lib/confetti';
import { ytSearchUrl } from '../lib/youtube';

type Step = 'watch' | 'learn' | 'practice' | 'done';

export function LessonScreen({ id }: { id: string }) {
  const found = findLesson(id);
  const instrument = useApp((s) => s.instrument);
  const patch = useApp((s) => s.patch);
  usePracticeClock();
  useWakeLock();

  // A lesson belongs to one instrument: switch to it so diagrams and tuning match.
  useEffect(() => {
    if (found && found.inst !== instrument) patch({ instrument: found.inst });
  }, [found?.inst]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!found) {
    return (
      <div className="screen full">
        <TopBar title="Lección" />
        <div className="empty">No encuentro esta lección.</div>
      </div>
    );
  }
  if (found.inst !== instrument) return null;
  return <LessonFlow key={id} lesson={found.lesson} color={found.unit.color} unitTitle={found.unit.title} />;
}

function LessonFlow({ lesson, color, unitTitle }: { lesson: Lesson; color: string; unitTitle: string }) {
  const steps = useMemo<Step[]>(() => {
    const s: Step[] = [];
    if (lesson.video) s.push('watch');
    if (lesson.kind !== 'tune' && lesson.kind !== 'strings') s.push('learn');
    if (lesson.kind !== 'intro') s.push('practice');
    s.push('done');
    return s;
  }, [lesson]);
  const [i, setI] = useState(0);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [gain, setGain] = useState(lesson.xp);
  const step = steps[i];
  const completeLesson = useApp((s) => s.completeLesson);
  const inst = useApp((s) => s.instrument);
  const next = useMemo(() => {
    const all = allLessons(inst);
    const k = all.findIndex((l) => l.id === lesson.id);
    return all[k + 1];
  }, [inst, lesson.id]);

  const advance = () => setI((x) => Math.min(steps.length - 1, x + 1));

  const onPracticeDone = (r: PracticeResult) => {
    setResult(r);
    window.setTimeout(advance, 900);
  };

  const completed = useRef(false);
  useEffect(() => {
    if (step !== 'done' || completed.current) return;
    completed.current = true;
    const stars = result?.stars ?? 3;
    const prev = useApp.getState().lessons[lesson.id];
    setGain(!prev ? lesson.xp : stars > prev.stars ? Math.round(lesson.xp / 2) : Math.round(lesson.xp / 5));
    completeLesson(lesson.id, stars, lesson.xp);
    confetti({ count: stars === 3 ? 170 : 110 });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const progress = (i + (step === 'done' ? 1 : 0)) / steps.length;

  return (
    <div className="screen full">
      <div className="topbar">
        <button className="icon-btn" aria-label="Cerrar lección" onClick={() => go('/learn', true)}>
          <Icon name="close" />
        </button>
        <div className="grow bar" style={{ height: 10 }}>
          <i style={{ width: `${progress * 100}%`, background: `linear-gradient(90deg, ${color}, #ffb547)` }} />
        </div>
        <span className="chip xp">
          <Icon name="bolt" size={14} /> {lesson.xp}
        </span>
      </div>

      {step !== 'done' && (
        <div className="mb">
          <div className="eyebrow" style={{ color }}>
            {unitTitle}
          </div>
          <h1 className="title-l">{lesson.title}</h1>
          <p className="muted small">{lesson.subtitle}</p>
        </div>
      )}

      {step === 'watch' && lesson.video && (
        <div className="col">
          <VideoEmbed id={lesson.video.id} title={lesson.video.title} author={lesson.video.author} />
          <Tips tips={lesson.tips} />
          <a className="link-btn" href={ytSearchUrl(`${lesson.title} ${inst === 'guitar' ? 'guitarra' : 'ukelele'} tutorial`)} target="_blank" rel="noreferrer">
            <Icon name="search" size={16} /> &nbsp;Más vídeos sobre esto en YouTube
          </a>
          <button className="btn block mt" onClick={advance}>
            {lesson.kind === 'intro' ? 'Lo tengo' : 'Ya lo he visto'} <Icon name="next" size={20} />
          </button>
        </div>
      )}

      {step === 'learn' && <LearnStep lesson={lesson} onNext={advance} />}

      {step === 'practice' && (
        <div className="card pad-l">
          {lesson.kind === 'chord' && lesson.chord && <ChordPractice chord={lesson.chord} onComplete={onPracticeDone} />}
          {lesson.kind === 'tune' && (
            <>
              <TunerPanel instrument={inst} embedded onAllTuned={() => onPracticeDone({ stars: 3 })} />
              <button className="link-btn mt" onClick={() => onPracticeDone({ stars: 2, manual: true })}>
                Ya está afinada, continuar
              </button>
            </>
          )}
          {lesson.kind === 'strings' && <StringsPractice onComplete={onPracticeDone} />}
          {lesson.kind === 'changes' && lesson.chords && <ChangesPractice chords={lesson.chords} onComplete={onPracticeDone} />}
          {lesson.kind === 'strum' && <RhythmPractice patternId={lesson.pattern ?? 'down4'} chord={lesson.chord ?? 'C'} onComplete={onPracticeDone} />}
          {lesson.kind === 'progression' && lesson.chords && <ProgressionPractice chords={lesson.chords} onComplete={onPracticeDone} />}
          {lesson.kind === 'song' && lesson.song && <SongPlayer songId={lesson.song} lessonMode onFinish={() => onPracticeDone({ stars: 3 })} />}
        </div>
      )}

      {step === 'done' && <DoneStep lesson={lesson} result={result} next={next} gain={gain} />}
    </div>
  );
}

function Tips({ tips }: { tips: string[] }) {
  return (
    <div className="card">
      <div className="row gap-s mb" style={{ color: 'var(--amber)' }}>
        <Icon name="sparkles" size={18} />
        <b className="small">Claves</b>
      </div>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }} className="small">
        {tips.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

function LearnStep({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const { tuning, notation, leftHanded, timbre, shapeFor } = useInstrument();
  const chords = lesson.chord && lesson.kind === 'chord' ? [lesson.chord] : lesson.chords ?? (lesson.chord ? [lesson.chord] : []);
  const song = lesson.song ? songById(lesson.song) : undefined;

  return (
    <div className="col">
      {lesson.kind === 'chord' && lesson.chord && (
        <div className="card pad-l center">
          <div style={{ fontSize: 56, fontWeight: 850, lineHeight: 1 }}>{displayChord(lesson.chord, notation)}</div>
          <div style={{ width: 230, margin: '10px auto 0' }}>
            <ChordDiagram shape={shapeFor(lesson.chord)} tuning={tuning} rootPc={parseChord(lesson.chord)?.root} leftHanded={leftHanded} showNotes notation={notation} animate />
          </div>
          <div className="row center mt">
            <button
              className="btn ghost small"
              onClick={async () => {
                await unlockAudio();
                strum(shapeMidis(shapeFor(lesson.chord!), tuning), { timbre });
              }}
            >
              <Icon name="volume" size={18} /> Rasgueo
            </button>
            <button
              className="btn ghost small"
              onClick={async () => {
                await unlockAudio();
                arpeggio(shapeMidis(shapeFor(lesson.chord!), tuning), timbre);
              }}
            >
              <Icon name="wave" size={18} /> Nota a nota
            </button>
          </div>
          <p className="tiny dim mt">Los números son los dedos: 1 índice, 2 corazón, 3 anular, 4 meñique. El punto naranja es la nota raíz.</p>
        </div>
      )}
      {(lesson.kind === 'changes' || lesson.kind === 'progression' || lesson.kind === 'strum') && chords.length > 0 && (
        <div className="grid-2">
          {chords.slice(0, lesson.kind === 'progression' ? 4 : 2).map((c, i) => (
            <button
              key={c + i}
              className="chord-card"
              onClick={async () => {
                await unlockAudio();
                strum(shapeMidis(shapeFor(c), tuning), { timbre });
              }}
            >
              <div className="name">{displayChord(c, notation)}</div>
              <ChordDiagram shape={shapeFor(c)} tuning={tuning} rootPc={parseChord(c)?.root} leftHanded={leftHanded} compact animate />
            </button>
          ))}
        </div>
      )}
      {lesson.kind === 'strum' && lesson.pattern && (
        <div className="card center">
          <div className="title-s">{patternById(lesson.pattern).name}</div>
          <div style={{ fontSize: 30, letterSpacing: 6, fontWeight: 900, margin: '6px 0' }}>
            {patternById(lesson.pattern)
              .steps.map((s) => ({ D: '↓', U: '↑', B: '●', '-': '·' })[s])
              .join(' ')}
          </div>
          <div className="tiny muted">{patternById(lesson.pattern).desc}</div>
        </div>
      )}
      {lesson.kind === 'song' && song && (
        <div className="card">
          <div className="title-s">{song.title}</div>
          <div className="tiny muted">{song.artist}</div>
          <p className="small mt-s">Vas a tocar la canción con desplazamiento automático. Si un acorde se te resiste, activa el modo simplificado.</p>
        </div>
      )}
      <Tips tips={lesson.tips} />
      <button className="btn block mt" onClick={onNext}>
        {lesson.kind === 'intro' ? 'Terminar' : '¡A practicar!'} <Icon name="next" size={20} />
      </button>
    </div>
  );
}

function DoneStep({ lesson, result, next, gain }: { lesson: Lesson; result: PracticeResult | null; next?: Lesson; gain: number }) {
  const stars = result?.stars ?? 3;
  const msg = stars === 3 ? '¡Perfecto!' : stars === 2 ? '¡Muy bien!' : '¡Hecho!';
  return (
    <div className="col center" style={{ alignItems: 'center', paddingTop: 30 }}>
      <div className="pop" style={{ width: 120, height: 120, borderRadius: 40, background: 'var(--grad)', display: 'grid', placeItems: 'center', color: '#1a0f12', boxShadow: '0 20px 50px rgba(255,107,87,.4)' }}>
        <Icon name="trophy" size={60} />
      </div>
      <h1 className="title-xl mt">{msg}</h1>
      <p className="muted">Has completado «{lesson.title}»</p>
      <div className="mt">
        <Stars value={stars} size={40} />
      </div>
      <div className="grid-2 mt" style={{ width: '100%' }}>
        <div className="card center">
          <div className="eyebrow">XP ganada</div>
          <div className="title-l grad-text">+{gain}</div>
        </div>
        <div className="card center">
          <div className="eyebrow">{result?.score !== undefined ? (lesson.kind === 'changes' ? 'Cambios' : 'Precisión') : 'Evaluación'}</div>
          <div className="title-l mint">{result?.score !== undefined ? (lesson.kind === 'changes' ? result.score : result.score + '%') : result?.manual ? 'Manual' : 'Micro'}</div>
        </div>
      </div>
      {result?.manual && <p className="tiny dim">Con el micrófono activado puedes conseguir 3 estrellas.</p>}
      <div className="col mt-l" style={{ width: '100%' }}>
        {next && (
          <button className="btn block" onClick={() => go('/lesson/' + next.id, true)}>
            Siguiente: {next.title} <Icon name="next" size={20} />
          </button>
        )}
        <button className="btn ghost block" onClick={() => go('/learn', true)}>
          Volver al camino
        </button>
      </div>
    </div>
  );
}
