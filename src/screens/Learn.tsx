import { useMemo, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Cover, Ring, Stars } from '../components/ui';
import { InstrumentArt } from '../components/Art';
import { TastesSheet } from '../components/TastePicker';
import { COURSES, type Lesson, type LessonKind } from '../data/lessons';
import { tasteById } from '../data/tastes';
import { chordsTaught, lessonLabel, rankSongs, usePath, type SongPick } from '../lib/path';
import { displayChord } from '../lib/music';
import { go } from '../lib/router';
import { todayKey, useApp, useLevel, useToday } from '../lib/store';
import type { InstrumentId } from '../lib/instruments';

const KIND_ICON: Record<LessonKind, IconName> = {
  intro: 'eye',
  tune: 'tuner',
  strings: 'wave',
  chord: 'chord',
  changes: 'bolt',
  strum: 'hand',
  progression: 'list',
  song: 'music',
};

export function useUnlocked(inst: InstrumentId) {
  const lessons = useApp((s) => s.lessons);
  const skill = useApp((s) => s.skill);
  return useMemo(() => {
    const units = COURSES[inst];
    const freeUnits = skill === 'intermediate' ? units.length : skill === 'casual' ? 2 : skill === 'beginner' ? 1 : 0;
    const flat = units.flatMap((u, ui) => u.lessons.map((l) => ({ l, ui })));
    const unlocked = new Set<string>();
    flat.forEach(({ l, ui }, i) => {
      if (i === 0 || ui < freeUnits || lessons[flat[i - 1].l.id] || lessons[l.id]) unlocked.add(l.id);
    });
    const next = flat.find(({ l }) => !lessons[l.id] && unlocked.has(l.id))?.l ?? flat[flat.length - 1].l;
    return { unlocked, next, done: flat.filter(({ l }) => lessons[l.id]).length, total: flat.length };
  }, [inst, lessons, skill]);
}

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function LearnScreen() {
  const s = useApp();
  const { level, into, span, title } = useLevel();
  const today = useToday();
  const { unlocked, next, done, total } = useUnlocked(s.instrument);
  const units = COURSES[s.instrument];
  const nextUnit = units.find((u) => u.lessons.some((l) => l.id === next.id))!;
  const unitDone = nextUnit.lessons.filter((l) => s.lessons[l.id]).length;
  const goalPct = today.sec / (s.dailyGoal * 60);
  const hour = new Date().getHours();
  const greet = hour < 13 ? 'Buenos días' : hour < 21 ? 'Buenas tardes' : 'Buenas noches';

  const week = useMemo(() => {
    const d = new Date();
    const dow = (d.getDay() + 6) % 7; // Monday = 0
    return WEEK.map((label, i) => {
      const day = new Date(d);
      day.setDate(d.getDate() - dow + i);
      const key = todayKey(day);
      const stat = s.days[key];
      return { label, active: !!stat && (stat.sec > 0 || stat.xp > 0), today: i === dow, future: i > dow };
    });
  }, [s.days]);

  const path = usePath(s.instrument);
  const nextLabel = lessonLabel(next, path.get(next.id));
  const [tastesOpen, setTastesOpen] = useState(false);
  // Songs in the student's styles, best first: those playable with the chords learned so far lead.
  const forYou = useMemo(() => {
    const inPath = new Set([...path.values()].map((p) => p.song.id));
    return rankSongs(s.instrument, s.tastes, chordsTaught(s.instrument, next.id)).filter((p) => !inPath.has(p.song.id) && (!s.tastes.length || p.taste));
  }, [s.instrument, s.tastes, next.id, path]);
  const pool = forYou.slice(0, 30);
  const songOfDay = pool.length ? pool[Math.floor(Date.now() / 86400000) % pool.length].song : null;

  return (
    <div className="screen">
      <header className="row between">
        <div>
          <div className="eyebrow">{greet}</div>
          <div className="title-m">{s.name ? `¡Hola, ${s.name}!` : '¡Hola!'}</div>
        </div>
        <div className="row gap-s">
          <span className="chip flame" title="Racha de días">
            <Icon name="flame" size={16} style={{ color: 'var(--coral)' }} /> {s.streak}
          </span>
          <button className="chip xp" onClick={() => go('/profile', true)} aria-label={`Nivel ${level}, ${s.xp} XP`}>
            <Icon name="bolt" size={15} style={{ color: 'var(--amber)' }} /> Nv {level}
          </button>
        </div>
      </header>

      {/* Instrument switch */}
      <div className="seg mt">
        {(['guitar', 'ukulele'] as InstrumentId[]).map((i) => (
          <button key={i} className={s.instrument === i ? 'on' : ''} onClick={() => s.patch({ instrument: i })}>
            {i === 'guitar' ? 'Guitarra' : 'Ukelele'}
          </button>
        ))}
      </div>

      {/* Daily goal */}
      <div className="card mt row" style={{ gap: 16 }}>
        <Ring value={goalPct} size={76} stroke={8}>
          <div style={{ textAlign: 'center', lineHeight: 1 }}>
            <div style={{ fontWeight: 850, fontSize: 20 }}>{Math.floor(today.sec / 60)}</div>
            <div className="tiny muted">/{s.dailyGoal} min</div>
          </div>
        </Ring>
        <div className="grow">
          <div className="title-s">{goalPct >= 1 ? '¡Meta de hoy cumplida!' : 'Meta diaria'}</div>
          <div className="tiny muted">
            {title} · {into}/{span} XP para el nivel {level + 1}
          </div>
          <div className="row mt-s" style={{ gap: 6, justifyContent: 'space-between' }}>
            {week.map((d) => (
              <div key={d.label} style={{ textAlign: 'center', flex: 1 }}>
                <div
                  style={{
                    width: 26,
                    height: 26,
                    margin: '0 auto',
                    borderRadius: 9,
                    display: 'grid',
                    placeItems: 'center',
                    background: d.active ? 'rgba(255,107,87,.18)' : 'rgba(255,255,255,.05)',
                    border: d.today ? '1.5px solid var(--amber)' : '1.5px solid transparent',
                    color: d.active ? 'var(--coral)' : 'var(--dim)',
                    opacity: d.future ? 0.45 : 1,
                  }}
                >
                  {d.active ? <Icon name="flame" size={14} /> : <span style={{ width: 4, height: 4, borderRadius: 2, background: 'currentColor' }} />}
                </div>
                <div className="tiny dim" style={{ fontSize: 11, marginTop: 2 }}>
                  {d.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Continue */}
      <div className="glow-card mt">
        <div className="row between">
          <span className="eyebrow" style={{ color: nextUnit.color }}>
            Curso · {nextUnit.title}
          </span>
          <span className="tiny muted">
            {done}/{total} lecciones
          </span>
        </div>
        <div className="row" style={{ alignItems: 'flex-start', marginTop: 6 }}>
          <div className="grow">
            {next.kind === 'song' && <div className="tiny muted" style={{ fontWeight: 750 }}>{next.title}</div>}
            <h2 className="title-l">{nextLabel.title}</h2>
            <p className="small muted mt-s">{nextLabel.subtitle}</p>
          </div>
          <div style={{ marginTop: -6, marginRight: -4 }}>
            <InstrumentArt kind={s.instrument} size={44} tilt={18} />
          </div>
        </div>
        <div className="row mt" style={{ position: 'relative', zIndex: 1 }}>
          <div className="grow">
            <div className="tiny muted">Progreso de la unidad</div>
            <div className="tiny" style={{ fontWeight: 800 }}>
              {unitDone}/{nextUnit.lessons.length}
            </div>
            <div className="bar mt-s" style={{ height: 6 }}>
              <i style={{ width: `${(unitDone / nextUnit.lessons.length) * 100}%` }} />
            </div>
          </div>
          <button className="btn" onClick={() => go('/lesson/' + next.id)}>
            {done === 0 ? 'Empezar' : 'Continuar'}
          </button>
        </div>
      </div>

      {/* Quick actions */}
      <div className="hscroll mt">
        <QuickCard icon="tuner" color="#2ee6a6" title="Afinar" sub="Con micrófono" onClick={() => go('/tuner', true)} />
        <QuickCard icon="target" color="#ff6b57" title="Reto diario" sub="Toca lo que ves" onClick={() => go('/tool/see')} />
        <QuickCard icon="ear" color="#5ab8ff" title="Oído" sub="¿Mayor o menor?" onClick={() => go('/tool/ear')} />
        <QuickCard icon="metronome" color="#ffb547" title="Metrónomo" sub="Marca el ritmo" onClick={() => go('/tool/metronome')} />
      </div>

      {/* Tastes */}
      {!s.tastes.length && (
        <button className="card tap row mt" onClick={() => setTastesOpen(true)} style={{ gap: 14, borderColor: 'var(--amber)' }}>
          <div className="badge-icon" style={{ background: 'rgba(255,181,71,.16)', color: 'var(--amber)', width: 48, height: 48, borderRadius: 16 }}>
            <Icon name="music" size={24} />
          </div>
          <div className="grow">
            <div className="title-s">¿Qué música te gusta?</div>
            <div className="tiny muted">Dínoslo y tu ruta tendrá canciones de tu estilo.</div>
          </div>
          <Icon name="next" />
        </button>
      )}

      {/* Songs for you */}
      {s.tastes.length > 0 && forYou.length > 0 && (
        <section className="mt-l">
          <div className="row between">
            <div className="title-m">Para ti</div>
            <button className="link-btn" onClick={() => setTastesOpen(true)}>
              Tus gustos
            </button>
          </div>
          <div className="hscroll mt-s">
            {forYou.slice(0, 10).map((p) => (
              <SongCard key={p.song.id} pick={p} />
            ))}
          </div>
        </section>
      )}

      {/* Song of the day */}
      {songOfDay && (
        <button className="card tap row mt" onClick={() => go('/song/' + songOfDay.id)} style={{ gap: 14 }}>
          <Cover title={songOfDay.title} colors={songOfDay.colors} size={56} />
          <div className="grow">
            <div className="eyebrow">Canción del día</div>
            <div className="title-s">{songOfDay.title}</div>
            <div className="tiny muted">{songOfDay.artist}</div>
          </div>
          <Icon name="next" />
        </button>
      )}

      {/* Path */}
      {units.map((u) => (
        <section key={u.id} className="mt-l">
          <div className="card" style={{ background: `linear-gradient(135deg, ${u.color}33, ${u.color}0d)`, borderColor: u.color + '55' }}>
            <div className="row between">
              <div>
                <div className="title-s">{u.title}</div>
                <div className="tiny muted">{u.subtitle}</div>
              </div>
              <span className="chip" style={{ background: 'rgba(0,0,0,.2)' }}>
                {u.lessons.filter((l) => s.lessons[l.id]).length}/{u.lessons.length}
              </span>
            </div>
          </div>
          <PathNodes lessons={u.lessons} color={u.color} unlocked={unlocked} current={next.id} path={path} />
        </section>
      ))}

      <TastesSheet open={tastesOpen} onClose={() => setTastesOpen(false)} />
    </div>
  );
}

function SongCard({ pick }: { pick: SongPick }) {
  const notation = useApp((s) => s.notation);
  const { song, fit, taste } = pick;
  const t = taste ? tasteById(taste) : undefined;
  return (
    <button className="card tap" onClick={() => go('/song/' + song.id)} style={{ width: 168, padding: 12, textAlign: 'left' }}>
      <Cover title={song.title} colors={song.colors} size={144} />
      <div className="title-s mt-s" style={{ fontSize: 15, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {song.title}
      </div>
      <div className="tiny muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {song.artist}
      </div>
      <div className="tiny mt-s" style={{ fontWeight: 750, color: fit.unknown.length ? 'var(--muted)' : 'var(--mint)' }}>
        {fit.unknown.length ? `Te falta: ${fit.unknown.map((c) => displayChord(c, notation)).join(', ')}` : 'Ya puedes tocarla'}
      </div>
      {t && (
        <div className="tiny" style={{ color: t.color, fontWeight: 700 }}>
          {t.label}
        </div>
      )}
    </button>
  );
}

function QuickCard({ icon, color, title, sub, onClick }: { icon: IconName; color: string; title: string; sub: string; onClick: () => void }) {
  return (
    <button className="card tap" onClick={onClick} style={{ width: 132, padding: 14 }}>
      <div className="badge-icon" style={{ background: color + '22', color, width: 40, height: 40, borderRadius: 13 }}>
        <Icon name={icon} size={20} />
      </div>
      <div className="title-s mt-s" style={{ fontSize: 15 }}>
        {title}
      </div>
      <div className="tiny muted">{sub}</div>
    </button>
  );
}

function PathNodes({ lessons, color, unlocked, current, path }: { lessons: Lesson[]; color: string; unlocked: Set<string>; current: string; path: Map<string, SongPick> }) {
  const progress = useApp((s) => s.lessons);
  const offsets = [0, 60, 88, 60, 0, -60, -88, -60];
  const rowH = 104;
  const H = lessons.length * rowH + 10;
  return (
    <div style={{ position: 'relative', height: H, marginTop: 16 }}>
      <svg style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -200, width: 400, height: H, overflow: 'visible', pointerEvents: 'none' }} viewBox={`-200 0 400 ${H}`} aria-hidden="true">
        <path
          d={lessons
            .map((_, i) => {
              const x = offsets[i % offsets.length];
              const y = i * rowH + 38;
              if (i === 0) return `M ${x} ${y}`;
              const px = offsets[(i - 1) % offsets.length];
              const py = (i - 1) * rowH + 38;
              return `C ${px} ${py + rowH / 2}, ${x} ${y - rowH / 2}, ${x} ${y}`;
            })
            .join(' ')}
          fill="none"
          stroke="rgba(255,255,255,.12)"
          strokeWidth="6"
          strokeDasharray="2 12"
          strokeLinecap="round"
        />
      </svg>
      {lessons.map((l, i) => {
        const done = progress[l.id];
        const open = unlocked.has(l.id);
        const isCurrent = l.id === current;
        const x = offsets[i % offsets.length];
        const label = lessonLabel(l, path.get(l.id));
        return (
          <div key={l.id} style={{ position: 'absolute', top: i * rowH, left: '50%', transform: `translateX(calc(-50% + ${x}px))`, textAlign: 'center', width: 140 }}>
            {isCurrent && (
              <div className="pop" style={{ position: 'absolute', top: -30, left: '50%', transform: 'translateX(-50%)', background: 'var(--text)', color: 'var(--bg)', fontWeight: 850, fontSize: 12, padding: '4px 10px', borderRadius: 10, whiteSpace: 'nowrap', zIndex: 2 }}>
                {done ? 'REPASAR' : 'EMPIEZA'}
              </div>
            )}
            <button
              onClick={() => open && go('/lesson/' + l.id)}
              disabled={!open}
              aria-label={`${label.title}${done ? ', completada' : open ? '' : ', bloqueada'}`}
              className={isCurrent ? 'pulse' : ''}
              style={{
                width: 76,
                height: 76,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                margin: '0 auto',
                background: done ? `linear-gradient(145deg, ${color}, ${color}aa)` : open ? 'var(--card-2)' : 'var(--card)',
                color: done ? '#140f22' : open ? color : 'var(--dim)',
                border: isCurrent ? `4px solid ${color}` : `4px solid ${done ? 'rgba(255,255,255,.25)' : 'var(--line)'}`,
                boxShadow: done ? `0 8px 0 ${color}55, 0 12px 26px ${color}44` : open ? '0 8px 0 rgba(0,0,0,.35)' : 'none',
                cursor: open ? 'pointer' : 'default',
              }}
            >
              <Icon name={open ? KIND_ICON[l.kind] : 'lock'} size={30} />
            </button>
            <div className="tiny" style={{ fontWeight: 750, marginTop: 8, color: open ? 'var(--text)' : 'var(--dim)', lineHeight: 1.2 }}>
              {label.title}
            </div>
            {l.kind === 'song' && path.get(l.id) && (
              <div className="tiny muted" style={{ fontSize: 11, lineHeight: 1.2 }}>
                {path.get(l.id)!.song.artist}
              </div>
            )}
            {done && (
              <div style={{ marginTop: 2 }}>
                <Stars value={done.stars} size={12} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
