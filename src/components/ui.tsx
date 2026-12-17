import { useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import { back } from '../lib/router';
import { ytThumb } from '../lib/youtube';
import type { MicStatus } from '../lib/mic';

export function TopBar({ title, right, onBack, fallback }: { title?: ReactNode; right?: ReactNode; onBack?: () => void; fallback?: string }) {
  return (
    <div className="topbar">
      <button className="icon-btn" aria-label="Volver" onClick={onBack ?? (() => back(fallback))}>
        <Icon name="back" />
      </button>
      <div className="title-s">{title}</div>
      {right ?? <span className="spacer" />}
    </div>
  );
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label?: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label={label}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {children}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="overlay center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Stars({ value, max = 3, size = 16 }: { value: number; max?: number; size?: number }) {
  return (
    <span className="stars" aria-label={`${value} de ${max} estrellas`}>
      {Array.from({ length: max }, (_, i) => (
        <Icon key={i} name="star" size={size} className={i < value ? '' : 'off'} />
      ))}
    </span>
  );
}

export function Ring({ value, size = 64, stroke = 7, color = 'url(#ringGrad)', track = 'rgba(255,255,255,.1)', children }: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffb547" />
            <stop offset="1" stopColor="#ff4d7e" />
          </linearGradient>
          <linearGradient id="ringMint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2ee6a6" />
            <stop offset="1" stopColor="#5ab8ff" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</div>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={String(o.value)} role="tab" aria-selected={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** YouTube embed that only loads the iframe after a tap (fast, private by default). */
export function VideoEmbed({ id, title, author, autoplay }: { id: string; title: string; author?: string; autoplay?: boolean }) {
  const [on, setOn] = useState(!!autoplay);
  const [failed, setFailed] = useState(false);
  return (
    <div>
      <div className="video">
        {on ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button className="play" onClick={() => setOn(true)} aria-label={`Reproducir vídeo: ${title}`} style={{ width: '100%', height: '100%' }}>
            {!failed && <img className="poster" src={ytThumb(id)} alt="" onError={() => setFailed(true)} loading="lazy" />}
            <span className="circle">
              <Icon name="play" size={30} />
            </span>
          </button>
        )}
      </div>
      {author && (
        <div className="row between mt-s tiny">
          <span className="muted">
            Vídeo de <b style={{ color: 'var(--text)' }}>{author}</b> en YouTube
          </span>
          <a className="link-btn" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" style={{ minHeight: 0 }}>
            Abrir <Icon name="external" size={14} />
          </a>
        </div>
      )}
    </div>
  );
}

export function MicPrompt({ status, error, onStart, compact, children }: { status: MicStatus; error?: string; onStart: () => void; compact?: boolean; children?: ReactNode }) {
  const denied = status === 'denied' || status === 'unsupported' || status === 'error';
  return (
    <div className={compact ? 'col center' : 'card pad-l col center'} style={{ alignItems: 'center' }}>
      <div className="badge-icon pulse" style={{ background: denied ? 'rgba(255,77,126,.15)' : 'rgba(255,181,71,.15)', color: denied ? 'var(--rose)' : 'var(--amber)', width: 64, height: 64, borderRadius: 22 }}>
        <Icon name="mic" size={30} />
      </div>
      <div className="title-s">{denied ? 'No puedo oírte' : 'Activa el micrófono'}</div>
      <p className="muted small" style={{ maxWidth: 320 }}>
        {denied
          ? error || 'Revisa el permiso del micrófono en los ajustes del navegador.'
          : 'Chordplay escucha tu instrumento para corregirte en tiempo real. El audio nunca sale de tu dispositivo.'}
      </p>
      <button className="btn" onClick={onStart} disabled={status === 'requesting'}>
        <Icon name="mic" size={20} /> {status === 'requesting' ? 'Esperando permiso…' : denied ? 'Reintentar' : 'Permitir micrófono'}
      </button>
      {children}
    </div>
  );
}

export function IconBadge({ name, color, bg, size = 44 }: { name: IconName; color: string; bg?: string; size?: number }) {
  return (
    <div className="badge-icon" style={{ background: bg ?? color + '22', color, width: size, height: size }}>
      <Icon name={name} size={Math.round(size * 0.5)} />
    </div>
  );
}

/** Generated cover art for songs (no external images needed). */
export function Cover({ title, colors, size = 64, radius = 16, image }: { title: string; colors: [string, string]; size?: number | string; radius?: number; image?: string }) {
  const initials = title
    .replace(/[¿?¡!'ʻ,.]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  if (image) return <img src={image} alt="" style={{ width: size, height: size, borderRadius: radius, objectFit: 'cover', flex: 'none' }} />;
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        flex: 'none',
        background: `radial-gradient(circle at 25% 20%, ${colors[0]}, transparent 60%), radial-gradient(circle at 80% 90%, ${colors[1]}, transparent 65%), #2a2547`,
        display: 'grid',
        placeItems: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.18 }}>
        {[20, 36, 52, 68, 84].map((x) => (
          <line key={x} x1={x} y1="0" x2={x - 18} y2="100" stroke="#fff" strokeWidth="1.5" />
        ))}
      </svg>
      <span style={{ fontWeight: 850, fontSize: typeof size === 'number' ? size * 0.34 : 28, color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,.3)', letterSpacing: '-0.03em' }}>{initials}</span>
    </div>
  );
}

export function Difficulty({ level }: { level: 1 | 2 | 3 }) {
  const label = ['Fácil', 'Media', 'Avanzada'][level - 1];
  const color = ['var(--mint)', 'var(--amber)', 'var(--rose)'][level - 1];
  return (
    <span className="tag" style={{ color }}>
      <span style={{ display: 'inline-flex', gap: 2, marginRight: 6 }}>
        {[1, 2, 3].map((i) => (
          <i key={i} style={{ width: 4, height: 10, borderRadius: 2, background: i <= level ? color : 'rgba(255,255,255,.15)' }} />
        ))}
      </span>
      {label}
    </span>
  );
}

/** Spotify's public embed of the original recording (30 s preview, or the full song when signed in to Spotify). */
export function SpotifyPreview({ trackId, title }: { trackId: string; title: string }) {
  return (
    <iframe
      title={`${title} en Spotify`}
      src={`https://open.spotify.com/embed/track/${trackId}?utm_source=generator&theme=0`}
      width="100%"
      height={80}
      style={{ border: 0, borderRadius: 12, display: 'block' }}
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      loading="lazy"
    />
  );
}
