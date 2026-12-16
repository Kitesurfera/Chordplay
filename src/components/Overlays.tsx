import { useEffect } from 'react';
import { useUi, type UiEvent } from '../lib/store';
import { ACHIEVEMENTS } from '../data/achievements';
import { Icon } from './Icon';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';

const ICON_FOR: Record<string, Parameters<typeof Icon>[0]['name']> = {
  tuner: 'tuner',
  flame: 'flame',
  chord: 'chord',
  star: 'star',
  music: 'music',
  ear: 'ear',
  bolt: 'bolt',
  trophy: 'trophy',
  spotify: 'spotify',
  youtube: 'youtube',
  target: 'target',
  metronome: 'metronome',
};

function Item({ e }: { e: UiEvent }) {
  const dismiss = useUi((s) => s.dismiss);
  useEffect(() => {
    const ms = e.kind === 'level' ? 3600 : e.kind === 'achievement' ? 3800 : e.kind === 'xp' ? 1300 : 2800;
    if (e.kind === 'level') {
      confetti({ count: 160 });
      sfx.fanfare();
    }
    if (e.kind === 'achievement') sfx.coin();
    const t = window.setTimeout(() => dismiss(e.id), ms);
    return () => window.clearTimeout(t);
  }, [e, dismiss]);

  if (e.kind === 'xp')
    return (
      <div className="xp-fly grad-text" aria-live="polite">
        +{e.amount} XP
      </div>
    );
  if (e.kind === 'toast')
    return (
      <div className="toast" role="status" onClick={() => dismiss(e.id)}>
        <div className="badge" style={{ background: 'rgba(46,230,166,.15)', color: 'var(--mint)' }}>
          <Icon name="check" size={20} />
        </div>
        <span>{e.text}</span>
      </div>
    );
  if (e.kind === 'achievement') {
    const a = ACHIEVEMENTS.find((x) => x.id === e.achievementId);
    if (!a) return null;
    return (
      <div className="toast" role="status" onClick={() => dismiss(e.id)}>
        <div className="badge" style={{ background: a.color + '26', color: a.color }}>
          <Icon name={ICON_FOR[a.icon]} size={20} />
        </div>
        <div>
          <div className="tiny" style={{ color: a.color, fontWeight: 800 }}>
            ¡Logro desbloqueado!
          </div>
          <div>{a.title}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="toast" role="status" onClick={() => dismiss(e.id)} style={{ background: 'linear-gradient(135deg,#3a2d63,#2a2350)' }}>
      <div className="badge" style={{ background: 'var(--grad)', color: '#1a0f12' }}>
        <Icon name="trophy" size={20} />
      </div>
      <div>
        <div className="tiny accent" style={{ fontWeight: 800 }}>
          ¡Subes al nivel {e.level}!
        </div>
        <div>Ahora eres {e.title}</div>
      </div>
    </div>
  );
}

export function Overlays() {
  const events = useUi((s) => s.events);
  // Every event renders (so each one times out and is dismissed); toasts show the latest three on top.
  const xp = events.filter((e) => e.kind === 'xp');
  const rest = events.filter((e) => e.kind !== 'xp');
  return (
    <>
      {xp.map((e) => (
        <Item key={e.id} e={e} />
      ))}
      <div className="toasts">
        {rest.map((e) => (
          <Item key={e.id} e={e} />
        ))}
      </div>
    </>
  );
}
