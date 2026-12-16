// Hand-drawn SVG illustrations (original artwork, no external images).
import { useId } from 'react';
import type { InstrumentId } from '../lib/instruments';

export function InstrumentArt({ kind, size = 120, tilt = -18 }: { kind: InstrumentId; size?: number; tilt?: number }) {
  const id = useId().replace(/:/g, '');
  const uke = kind === 'ukulele';
  const body = uke
    ? 'M60 128c20 0 26 12 24 26-1 8 10 12 10 32 0 22-15 36-34 36s-34-14-34-36c0-20 11-24 10-32-2-14 4-26 24-26z'
    : 'M60 110c24 0 32 16 28 34-2 10 12 14 12 40 0 28-18 46-40 46s-40-18-40-46c0-26 14-30 12-40-4-18 4-34 28-34z';
  const neckTop = uke ? 40 : 30;
  const neckBottom = uke ? 132 : 116;
  const hole = uke ? { cy: 168, r: 10 } : { cy: 156, r: 12 };
  const bridgeY = uke ? 196 : 200;
  const strings = uke ? [56, 58.7, 61.3, 64] : [55, 57, 59, 61, 63, 65];
  const pegs = uke ? 2 : 3;
  return (
    <svg viewBox="0 0 120 240" width={size} height={size * 2} style={{ transform: `rotate(${tilt}deg)`, overflow: 'visible', filter: 'drop-shadow(0 18px 24px rgba(0,0,0,.45))' }} aria-hidden="true">
      <defs>
        <linearGradient id={`wood${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={uke ? '#f2b66b' : '#f0a85a'} />
          <stop offset="0.55" stopColor={uke ? '#d98a3e' : '#c9773a'} />
          <stop offset="1" stopColor={uke ? '#a85d22' : '#8d4a1f'} />
        </linearGradient>
        <radialGradient id={`shine${id}`} cx="0.35" cy="0.3" r="0.7">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`neck${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3b2416" />
          <stop offset="0.5" stopColor="#5a3823" />
          <stop offset="1" stopColor="#3b2416" />
        </linearGradient>
      </defs>
      {/* headstock */}
      <path d={uke ? 'M50 12h20l2 30H48z' : 'M48 2h24l2 30H46z'} fill={`url(#neck${id})`} />
      {Array.from({ length: pegs }, (_, i) => {
        const y = (uke ? 20 : 9) + i * (uke ? 12 : 8);
        return (
          <g key={i}>
            <circle cx={uke ? 45 : 43} cy={y} r={3.2} fill="#e8e3f7" />
            <circle cx={uke ? 75 : 77} cy={y} r={3.2} fill="#e8e3f7" />
          </g>
        );
      })}
      {/* neck */}
      <rect x="53" y={neckTop} width="14" height={neckBottom - neckTop + 6} rx="2" fill={`url(#neck${id})`} />
      {Array.from({ length: uke ? 8 : 10 }, (_, i) => (
        <line key={i} x1="53" x2="67" y1={neckTop + 6 + i * (uke ? 11 : 9)} y2={neckTop + 6 + i * (uke ? 11 : 9)} stroke="#cfc6b8" strokeWidth="0.9" opacity="0.7" />
      ))}
      {/* body */}
      <path d={body} fill={`url(#wood${id})`} />
      <path d={body} fill={`url(#shine${id})`} />
      <path d={body} fill="none" stroke="#ffe0b8" strokeOpacity="0.5" strokeWidth="1.5" />
      <rect x="53" y={neckBottom - 6} width="14" height={hole.cy - neckBottom} fill={`url(#neck${id})`} opacity="0.9" />
      <circle cx="60" cy={hole.cy} r={hole.r + 4} fill="none" stroke="#4a2a14" strokeWidth="2" strokeDasharray="2 2" />
      <circle cx="60" cy={hole.cy} r={hole.r} fill="#1d120b" />
      <rect x="45" y={bridgeY} width="30" height="6" rx="3" fill="#3b2416" />
      {strings.map((x, i) => (
        <line key={i} x1={x} x2={45 + (i + 0.5) * (30 / strings.length)} y1={neckTop} y2={bridgeY + 3} stroke="#f7f1e6" strokeWidth={uke ? 0.8 : 0.5 + (strings.length - i) * 0.12} opacity="0.9" />
      ))}
    </svg>
  );
}

/** Small decorative scenes for the onboarding level cards. */
export function LevelArt({ level }: { level: 'first' | 'beginner' | 'casual' | 'intermediate' }) {
  const id = useId().replace(/:/g, '');
  const bg: Record<string, [string, string]> = {
    first: ['#5ab8ff', '#8b7bff'],
    beginner: ['#2ee6a6', '#5ab8ff'],
    casual: ['#ffb547', '#ff6b57'],
    intermediate: ['#ff4d7e', '#8b7bff'],
  };
  const [a, b] = bg[level];
  return (
    <svg viewBox="0 0 96 96" width="76" height="76" style={{ flex: 'none', borderRadius: 18 }} aria-hidden="true">
      <defs>
        <linearGradient id={`lv${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="96" height="96" rx="18" fill={`url(#lv${id})`} />
      {level === 'first' && (
        <g>
          <circle cx="48" cy="48" r="26" fill="rgba(255,255,255,.18)" />
          <path d="M48 26l3.5 10.5L62 40l-10.5 3.5L48 54l-3.5-10.5L34 40l10.5-3.5z" fill="#fff" />
          <circle cx="66" cy="64" r="4" fill="#fff" opacity=".8" />
          <circle cx="30" cy="66" r="3" fill="#fff" opacity=".6" />
        </g>
      )}
      {level === 'beginner' && (
        <g stroke="#fff" strokeWidth="2.5" strokeLinecap="round">
          {[30, 42, 54, 66].map((x) => (
            <line key={x} x1={x} y1="20" x2={x} y2="76" opacity=".85" />
          ))}
          {[20, 38, 56, 74].map((y) => (
            <line key={y} x1="30" y1={y} x2="66" y2={y} opacity=".5" strokeWidth="1.5" />
          ))}
          <circle cx="42" cy="47" r="6" fill="#fff" stroke="none" />
          <circle cx="54" cy="29" r="6" fill="#fff" stroke="none" />
        </g>
      )}
      {level === 'casual' && (
        <g fontWeight="800" fontSize="17" textAnchor="middle" fontFamily="inherit">
          <rect x="12" y="18" width="30" height="26" rx="9" fill="#fff" />
          <text x="27" y="37" fill="#ff6b57">C</text>
          <rect x="54" y="30" width="30" height="26" rx="9" fill="rgba(255,255,255,.85)" />
          <text x="69" y="49" fill="#ff6b57">G</text>
          <rect x="24" y="56" width="30" height="26" rx="9" fill="rgba(255,255,255,.7)" />
          <text x="39" y="75" fill="#ff6b57">D</text>
        </g>
      )}
      {level === 'intermediate' && (
        <g fill="#fff">
          <path d="M36 66V30l30-6v34" stroke="#fff" strokeWidth="4" fill="none" strokeLinejoin="round" />
          <ellipse cx="30" cy="66" rx="8" ry="6" />
          <ellipse cx="60" cy="58" rx="8" ry="6" />
          <path d="M36 38l30-6" stroke="#fff" strokeWidth="4" />
        </g>
      )}
    </svg>
  );
}
