import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Modal, Ring, Seg, Sheet, Switch } from '../components/ui';
import { InstrumentArt } from '../components/Art';
import { TasteChips, TastesSheet } from '../components/TastePicker';
import { ACHIEVEMENTS } from '../data/achievements';
import { allLessons } from '../data/lessons';
import { INSTRUMENTS, type InstrumentId } from '../lib/instruments';
import { displayChord } from '../lib/music';
import { isSpotifyConnected, spotifyLogout } from '../lib/spotify';
import { go } from '../lib/router';
import { todayKey, toast, useApp, useLevel, type SkillLevel } from '../lib/store';

const DAY_LABELS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const SKILLS: { value: SkillLevel; label: string }[] = [
  { value: 'first', label: 'Empiezo de cero' },
  { value: 'beginner', label: 'Sé algunos acordes' },
  { value: 'casual', label: 'Toco canciones sencillas' },
  { value: 'intermediate', label: 'Toco con soltura' },
];

export function ProfileScreen() {
  const s = useApp();
  const lvl = useLevel();
  const [settings, setSettings] = useState(false);
  const [badge, setBadge] = useState<string | null>(null);
  const [nameEdit, setNameEdit] = useState(false);
  const [tastesEdit, setTastesEdit] = useState(false);

  const last14 = useMemo(() => {
    const out: { key: string; label: string; min: number; xp: number; today: boolean }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = todayKey(d);
      const st = s.days[key];
      out.push({ key, label: DAY_LABELS[d.getDay()], min: Math.round((st?.sec ?? 0) / 60), xp: st?.xp ?? 0, today: i === 0 });
    }
    return out;
  }, [s.days]);
  const maxMin = Math.max(s.dailyGoal, ...last14.map((d) => d.min));
  const totalMin = Math.round(Object.values(s.days).reduce((a, d) => a + d.sec, 0) / 60);
  const lessonCount = (inst: InstrumentId) => allLessons(inst).filter((l) => s.lessons[l.id]).length;
  const unlockedCount = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).length;
  const b = badge ? ACHIEVEMENTS.find((a) => a.id === badge) : null;

  return (
    <div className="screen col">
      <div className="row between" style={{ paddingTop: 6 }}>
        <div className="title-l">Perfil</div>
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Ajustes">
          <Icon name="settings" />
        </button>
      </div>

      <div className="card glow-card row" style={{ gap: 16 }}>
        <Ring value={lvl.into / lvl.span} size={88} stroke={8}>
          <div className="center">
            <div className="tiny muted">Nivel</div>
            <div style={{ fontSize: 28, fontWeight: 850, lineHeight: 1 }}>{lvl.level}</div>
          </div>
        </Ring>
        <div className="grow">
          <button className="title-m" onClick={() => setNameEdit(true)} style={{ background: 'none', border: 0, color: 'inherit', padding: 0, font: 'inherit', fontWeight: 800, textAlign: 'left' }}>
            {s.name || 'Músico/a'} <Icon name="edit" size={14} />
          </button>
          <div className="small" style={{ color: 'var(--amber)', fontWeight: 700 }}>
            {lvl.title}
          </div>
          <div className="tiny muted mt-s">
            {s.xp} XP · faltan {lvl.span - lvl.into} para el nivel {lvl.level + 1}
          </div>
          <div className="bar mt-s">
            <span style={{ width: `${(lvl.into / lvl.span) * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="grid-3">
        <Stat icon="flame" color="var(--coral)" value={s.streak} label={s.streak === 1 ? 'día de racha' : 'días de racha'} />
        <Stat icon="timer" color="var(--sky)" value={totalMin} label="minutos" />
        <Stat icon="chord" color="var(--mint)" value={s.chordsMastered.length} label="acordes" />
      </div>

      <div className="card">
        <div className="row between">
          <div className="title-s">Últimas dos semanas</div>
          <span className="tiny muted">Meta: {s.dailyGoal} min/día</span>
        </div>
        <div className="row mt" style={{ alignItems: 'flex-end', gap: 4, height: 110, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 18 + (s.dailyGoal / maxMin) * 88, borderTop: '1px dashed rgba(255,181,71,.5)' }} />
          {last14.map((d) => (
            <div key={d.key} className="col" style={{ flex: 1, alignItems: 'center', gap: 4 }} title={`${d.min} min · ${d.xp} XP`}>
              <div
                style={{
                  width: '100%',
                  maxWidth: 18,
                  height: Math.max(4, (d.min / maxMin) * 88),
                  borderRadius: 6,
                  background: d.min >= s.dailyGoal ? 'var(--grad)' : d.min > 0 ? 'rgba(90,184,255,.6)' : 'rgba(255,255,255,.08)',
                  outline: d.today ? '2px solid rgba(255,255,255,.5)' : undefined,
                  outlineOffset: 2,
                }}
              />
              <span className="tiny" style={{ opacity: d.today ? 1 : 0.5, fontSize: 10 }}>
                {d.label}
              </span>
            </div>
          ))}
        </div>
        <div className="row between tiny muted mt-s">
          <span>Mejor racha: {s.bestStreak} días</span>
          <span>Canciones tocadas: {s.songsPlayed.length}</span>
        </div>
      </div>

      <div className="card">
        <div className="title-s">Cursos</div>
        {(['guitar', 'ukulele'] as InstrumentId[]).map((inst) => {
          const total = allLessons(inst).length;
          const done = lessonCount(inst);
          return (
            <button key={inst} className="list-row" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', textAlign: 'left' }} onClick={() => (s.patch({ instrument: inst }), go('/learn'))}>
              <InstrumentArt kind={inst} size={44} tilt={-30} />
              <div className="grow">
                <div style={{ fontWeight: 750 }}>{INSTRUMENTS[inst].name}</div>
                <div className="bar mt-s">
                  <span style={{ width: `${(done / total) * 100}%` }} />
                </div>
              </div>
              <span className="small muted">
                {done}/{total}
              </span>
            </button>
          );
        })}
      </div>

      <div className="card">
        <div className="row between">
          <div className="title-s">Tu música</div>
          <button className="link-btn" onClick={() => setTastesEdit(true)}>
            {s.tastes.length ? 'Cambiar' : 'Elegir'}
          </button>
        </div>
        <div className="mt-s">{s.tastes.length ? <TasteChips tastes={s.tastes} /> : <span className="small muted">Dinos qué te gusta y tu ruta tendrá canciones de tu estilo.</span>}</div>
      </div>

      {s.chordsMastered.length > 0 && (
        <div className="card">
          <div className="title-s">Acordes dominados</div>
          <div className="row wrap gap-s mt-s">
            {s.chordsMastered.map((c) => (
              <span key={c} className="chip on" style={{ pointerEvents: 'none' }}>
                {displayChord(c, s.notation)}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="row between">
        <div className="title-m">Logros</div>
        <span className="small muted">
          {unlockedCount}/{ACHIEVEMENTS.length}
        </span>
      </div>
      <div className="grid-3">
        {ACHIEVEMENTS.map((a) => {
          const got = !!s.achievements[a.id];
          return (
            <button key={a.id} className="card tap center" style={{ padding: '14px 6px', opacity: got ? 1 : 0.55 }} onClick={() => setBadge(a.id)}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  margin: '0 auto 6px',
                  borderRadius: 18,
                  display: 'grid',
                  placeItems: 'center',
                  background: got ? `linear-gradient(145deg, ${a.color}, ${a.color}88)` : 'rgba(255,255,255,.07)',
                  color: got ? '#1a0f12' : 'rgba(255,255,255,.5)',
                  boxShadow: got ? `0 8px 24px ${a.color}55` : 'none',
                  transform: got ? 'rotate(-4deg)' : 'none',
                }}
              >
                <Icon name={got ? a.icon : 'lock'} size={26} />
              </div>
              <div className="tiny" style={{ fontWeight: 700, lineHeight: 1.2 }}>
                {a.title}
              </div>
            </button>
          );
        })}
      </div>

      <Modal open={!!b} onClose={() => setBadge(null)}>
        {b && (
          <div className="center">
            <div style={{ width: 84, height: 84, margin: '0 auto 12px', borderRadius: 26, display: 'grid', placeItems: 'center', background: s.achievements[b.id] ? `linear-gradient(145deg, ${b.color}, ${b.color}88)` : 'rgba(255,255,255,.08)', color: s.achievements[b.id] ? '#1a0f12' : '#fff' }}>
              <Icon name={s.achievements[b.id] ? b.icon : 'lock'} size={40} />
            </div>
            <div className="title-m">{b.title}</div>
            <p className="muted">{b.desc}</p>
            <p className="tiny dim">{s.achievements[b.id] ? 'Conseguido el ' + new Date(s.achievements[b.id]).toLocaleDateString('es') : 'Aún bloqueado'}</p>
            <button className="btn block mt" onClick={() => setBadge(null)}>
              Vale
            </button>
          </div>
        )}
      </Modal>

      <NameModal open={nameEdit} onClose={() => setNameEdit(false)} />
      <TastesSheet open={tastesEdit} onClose={() => setTastesEdit(false)} />
      <SettingsSheet open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}

function Stat({ icon, color, value, label }: { icon: 'flame' | 'timer' | 'chord'; color: string; value: number; label: string }) {
  return (
    <div className="card center" style={{ padding: '14px 8px' }}>
      <Icon name={icon} size={22} filled={icon === 'flame'} style={{ color }} />
      <div style={{ fontSize: 26, fontWeight: 850, lineHeight: 1.1 }}>{value}</div>
      <div className="tiny muted">{label}</div>
    </div>
  );
}

function NameModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const name = useApp((s) => s.name);
  const patch = useApp((s) => s.patch);
  const [v, setV] = useState(name);
  return (
    <Modal open={open} onClose={onClose}>
      <div className="title-m">Tu nombre</div>
      <input className="input mt" value={v} onChange={(e) => setV(e.target.value)} maxLength={30} placeholder="¿Cómo te llamas?" autoFocus />
      <button
        className="btn block mt"
        onClick={() => {
          patch({ name: v.trim() });
          onClose();
        }}
      >
        Guardar
      </button>
    </Modal>
  );
}

function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useApp();
  const [confirmReset, setConfirmReset] = useState(false);
  const [spOn, setSpOn] = useState(isSpotifyConnected());
  return (
    <Sheet open={open} onClose={onClose} label="Ajustes">
      <div className="title-m mb">Ajustes</div>

      <div className="field">
        <label>Instrumento principal</label>
        <Seg
          value={s.instrument}
          onChange={(v) => s.patch({ instrument: v })}
          options={[
            { value: 'guitar', label: 'Guitarra' },
            { value: 'ukulele', label: 'Ukelele' },
          ]}
        />
      </div>
      <div className="field">
        <label>Tu nivel</label>
        <select className="input" value={s.skill} onChange={(e) => s.patch({ skill: e.target.value as SkillLevel })}>
          {SKILLS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Meta diaria</label>
        <Seg
          value={s.dailyGoal}
          onChange={(v) => s.patch({ dailyGoal: v })}
          options={[5, 10, 15, 20, 30].map((m) => ({ value: m, label: `${m} min` }))}
        />
      </div>
      <div className="field">
        <label>Nombres de las notas</label>
        <Seg
          value={s.notation}
          onChange={(v) => s.patch({ notation: v })}
          options={[
            { value: 'latin', label: 'Do Re Mi' },
            { value: 'en', label: 'C D E' },
          ]}
        />
      </div>
      <div className="list-row">
        <div className="grow">
          <div>Modo zurdo</div>
          <div className="tiny muted">Invierte los diagramas de acordes</div>
        </div>
        <Switch on={s.leftHanded} onChange={(v) => s.patch({ leftHanded: v })} label="Modo zurdo" />
      </div>
      <div className="list-row">
        <div className="grow">
          <div>Sonidos y efectos</div>
          <div className="tiny muted">Rasgueos de ejemplo, metrónomo y premios</div>
        </div>
        <Switch on={s.sound} onChange={(v) => s.patch({ sound: v })} label="Sonidos" />
      </div>
      <div className="list-row">
        <div className="grow">
          <div>Afinación de referencia</div>
          <div className="tiny muted">La4 = {s.a4} Hz (cámbiala en el afinador)</div>
        </div>
        <button className="btn small ghost" onClick={() => (onClose(), go('/tuner'))}>
          Afinador
        </button>
      </div>

      <div className="title-s mt-l">Conexiones</div>
      <div className="list-row">
        <Icon name="spotify" size={26} style={{ color: '#1ed760' }} />
        <div className="grow">
          <div>Spotify</div>
          <div className="tiny muted">{spOn ? 'Conectado: ves tus canciones favoritas al importar' : s.spotifyClientId ? 'Client ID guardado, sin sesión' : 'No conectado'}</div>
        </div>
        {spOn ? (
          <button
            className="btn small ghost"
            onClick={() => {
              spotifyLogout();
              setSpOn(false);
              toast('Spotify desconectado');
            }}
          >
            Desconectar
          </button>
        ) : (
          <button className="btn small ghost" onClick={() => (onClose(), go('/studio/new?src=spotify'))}>
            Conectar
          </button>
        )}
      </div>
      {s.spotifyClientId && (
        <div className="list-row">
          <div className="grow tiny muted" style={{ wordBreak: 'break-all' }}>
            Client ID: {s.spotifyClientId.slice(0, 6)}…{s.spotifyClientId.slice(-4)}
          </div>
          <button className="btn small ghost" onClick={() => s.patch({ spotifyClientId: '' })}>
            Borrar
          </button>
        </div>
      )}

      <div className="title-s mt-l">Datos</div>
      <p className="tiny muted">Tu progreso se guarda solo en este dispositivo. No hay cuentas ni servidores.</p>
      <div className="row mt-s">
        <button
          className="btn ghost small"
          onClick={() => {
            const data = localStorage.getItem('chordplay-v1') ?? '{}';
            const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = 'chordplay-progreso.json';
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          <Icon name="download" size={16} /> Exportar
        </button>
        <button className="btn ghost small" style={{ color: 'var(--rose)' }} onClick={() => setConfirmReset(true)}>
          <Icon name="trash" size={16} /> Reiniciar progreso
        </button>
      </div>
      <p className="tiny dim mt">Chordplay · Hecho con Web Audio. Vídeos de sus autores en YouTube.</p>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)}>
        <div className="title-m">¿Reiniciar el progreso?</div>
        <p className="muted">Se borran XP, rachas, lecciones y logros. Tus canciones importadas se conservan.</p>
        <div className="row mt">
          <button className="btn ghost grow" onClick={() => setConfirmReset(false)}>
            Cancelar
          </button>
          <button
            className="btn grow"
            style={{ background: 'var(--rose)' }}
            onClick={() => {
              s.resetProgress();
              setConfirmReset(false);
              onClose();
              toast('Progreso reiniciado');
            }}
          >
            Reiniciar
          </button>
        </div>
      </Modal>
    </Sheet>
  );
}
