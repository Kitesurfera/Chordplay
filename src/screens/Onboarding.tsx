import { useState } from 'react';
import { InstrumentArt, LevelArt } from '../components/Art';
import { Icon } from '../components/Icon';
import { TastePicker } from '../components/TastePicker';
import type { TasteId } from '../data/tastes';
import { useApp, type SkillLevel } from '../lib/store';
import type { InstrumentId } from '../lib/instruments';
import { strum, unlockAudio, sfx } from '../lib/audio';
import { go } from '../lib/router';
import { confetti } from '../lib/confetti';
import type { Notation } from '../lib/music';

const LEVELS: { id: SkillLevel; title: string; desc: string }[] = [
  { id: 'first', title: 'Primera vez', desc: 'Nunca he tocado' },
  { id: 'beginner', title: 'Principiante', desc: 'Sé lo básico' },
  { id: 'casual', title: 'Rasgueo casual', desc: 'Toco canciones de 3 acordes' },
  { id: 'intermediate', title: 'Intermedio', desc: 'Toco muchas canciones con acordes' },
];

const GOALS = [
  { min: 5, label: 'Relajada', desc: '5 min al día' },
  { min: 10, label: 'Constante', desc: '10 min al día' },
  { min: 15, label: 'Seria', desc: '15 min al día' },
  { min: 20, label: 'Intensa', desc: '20 min al día' },
];

const STEPS = 4;

export function Onboarding() {
  const patch = useApp((s) => s.patch);
  const [step, setStep] = useState(0);
  const [inst, setInst] = useState<InstrumentId>('guitar');
  const [skill, setSkill] = useState<SkillLevel>('first');
  const [goal, setGoal] = useState(10);
  const [name, setName] = useState('');
  const [notation, setNotation] = useState<Notation>('latin');
  const [tastes, setTastes] = useState<TasteId[]>([]);

  const pickInstrument = async (i: InstrumentId) => {
    setInst(i);
    await unlockAudio();
    strum(i === 'guitar' ? [40, 47, 52, 55, 59, 64] : [67, 60, 64, 72], { timbre: i === 'guitar' ? 'guitar' : 'ukulele' });
  };

  const finish = async () => {
    await unlockAudio();
    sfx.fanfare();
    confetti({ count: 150 });
    patch({ onboarded: true, instrument: inst, skill, dailyGoal: goal, name: name.trim(), notation, tastes });
    go('/learn', true);
  };

  if (step === 0) {
    return (
      <div className="screen full" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ gap: 10, marginTop: 8 }}>
          <img src="./icon.svg" alt="" width={40} height={40} style={{ borderRadius: 12 }} />
          <span className="title-s">Chordplay</span>
        </div>
        <div style={{ position: 'relative', height: 330, marginTop: 10 }}>
          <div style={{ position: 'absolute', inset: '20px 10% 0', borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,107,87,.35), transparent 65%)' }} />
          <div style={{ position: 'absolute', left: '18%', top: 0 }}>
            <InstrumentArt kind="guitar" size={130} tilt={-20} />
          </div>
          <div style={{ position: 'absolute', right: '16%', top: 70 }}>
            <InstrumentArt kind="ukulele" size={112} tilt={16} />
          </div>
        </div>
        <div className="grow" />
        <h1 className="title-xl">
          Aprende tocando
          <br />
          <span className="grad-text">las canciones que amas</span>
        </h1>
        <p className="muted mt" style={{ fontSize: 17 }}>
          Guitarra y ukelele con vídeos, retos que te escuchan por el micrófono, afinador en tiempo real y tu música de Spotify y YouTube.
        </p>
        <button className="btn block mt-l" onClick={() => setStep(1)}>
          Empezar <Icon name="next" size={20} />
        </button>
      </div>
    );
  }

  return (
    <div className="screen full" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <div className="topbar">
        <button className="icon-btn" aria-label="Atrás" onClick={() => setStep(step - 1)}>
          <Icon name="back" />
        </button>
        <div className="grow bar" style={{ height: 6 }}>
          <i style={{ width: `${(step / STEPS) * 100}%` }} />
        </div>
        <span className="tiny muted" style={{ fontWeight: 800, width: 44, textAlign: 'right' }}>
          {step}/{STEPS}
        </span>
      </div>

      {step === 1 && (
        <>
          <div className="eyebrow mt">Paso 1 de {STEPS}</div>
          <h1 className="title-l mt-s">
            ¿Qué quieres
            <br />
            <span className="grad-mint-text">aprender a tocar?</span>
          </h1>
          <div className="grid-2 mt-l">
            {(['guitar', 'ukulele'] as InstrumentId[]).map((i) => (
              <button
                key={i}
                className="card tap"
                onClick={() => pickInstrument(i)}
                aria-pressed={inst === i}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '20px 10px 16px', borderColor: inst === i ? 'var(--amber)' : undefined, background: inst === i ? 'var(--card-2)' : undefined, boxShadow: inst === i ? '0 0 0 2px var(--amber)' : undefined }}
              >
                <div style={{ height: 190, display: 'grid', placeItems: 'center' }}>
                  <InstrumentArt kind={i} size={i === 'guitar' ? 90 : 78} tilt={i === 'guitar' ? -12 : 12} />
                </div>
                <div className="title-s mt">{i === 'guitar' ? 'Guitarra' : 'Ukelele'}</div>
                <div className="tiny muted">{i === 'guitar' ? '6 cuerdas · acústica o eléctrica' : '4 cuerdas · fácil y alegre'}</div>
              </button>
            ))}
          </div>
          <p className="tiny dim mt center">Puedes cambiar de instrumento cuando quieras.</p>
        </>
      )}

      {step === 2 && (
        <>
          <div className="eyebrow mt">Paso 2 de {STEPS}</div>
          <h1 className="title-l mt-s">
            Elige tu
            <br />
            <span className="grad-mint-text">nivel actual</span>
          </h1>
          <div className="col mt-l">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                className="card tap row"
                onClick={() => setSkill(l.id)}
                aria-pressed={skill === l.id}
                style={{ padding: 12, gap: 16, borderColor: skill === l.id ? 'var(--mint)' : undefined, boxShadow: skill === l.id ? '0 0 0 2px var(--mint)' : undefined, background: skill === l.id ? 'var(--card-2)' : undefined }}
              >
                <LevelArt level={l.id} />
                <div className="grow">
                  <div className="title-s">{l.title}</div>
                  <div className="small muted">{l.desc}</div>
                </div>
                {skill === l.id && <Icon name="check" style={{ color: 'var(--mint)' }} />}
              </button>
            ))}
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <div className="eyebrow mt">Paso 3 de {STEPS}</div>
          <h1 className="title-l mt-s">
            ¿Qué música
            <br />
            <span className="grad-text">te gusta?</span>
          </h1>
          <p className="small muted mt-s">Elegimos las canciones de tu ruta entre tus estilos. Marca primero el que más te guste.</p>
          <div className="mt">
            <TastePicker value={tastes} onChange={setTastes} />
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <div className="eyebrow mt">Paso 4 de {STEPS}</div>
          <h1 className="title-l mt-s">
            Tu meta
            <br />
            <span className="grad-text">de cada día</span>
          </h1>
          <div className="grid-2 mt-l">
            {GOALS.map((g) => (
              <button
                key={g.min}
                className="card tap"
                onClick={() => setGoal(g.min)}
                aria-pressed={goal === g.min}
                style={{ borderColor: goal === g.min ? 'var(--amber)' : undefined, boxShadow: goal === g.min ? '0 0 0 2px var(--amber)' : undefined, background: goal === g.min ? 'var(--card-2)' : undefined }}
              >
                <div className="title-l">{g.min}′</div>
                <div className="title-s">{g.label}</div>
                <div className="tiny muted">{g.desc}</div>
              </button>
            ))}
          </div>
          <div className="field mt-l">
            <label htmlFor="name">¿Cómo te llamas? (opcional)</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" autoComplete="given-name" maxLength={30} />
          </div>
          <div className="field mt">
            <label>Nombres de las notas</label>
            <div className="seg">
              <button className={notation === 'latin' ? 'on' : ''} onClick={() => setNotation('latin')}>
                Do · Re · Mi
              </button>
              <button className={notation === 'en' ? 'on' : ''} onClick={() => setNotation('en')}>
                C · D · E
              </button>
            </div>
          </div>
        </>
      )}

      <div className="grow" style={{ minHeight: 24 }} />
      <button className="btn block mt-l" disabled={step === 3 && !tastes.length} onClick={() => (step < STEPS ? setStep(step + 1) : finish())}>
        {step === 3 && !tastes.length ? 'Elige al menos un estilo' : step < STEPS ? 'Continuar' : '¡A tocar!'} <Icon name="next" size={20} />
      </button>
    </div>
  );
}
