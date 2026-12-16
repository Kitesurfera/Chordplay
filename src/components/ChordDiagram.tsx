import { useId } from 'react';
import type { ChordShape } from '../lib/instruments';
import { mod12, pcName, type Notation } from '../lib/music';

interface Props {
  shape: ChordShape;
  tuning: number[];
  rootPc?: number;
  leftHanded?: boolean;
  showFingers?: boolean;
  showNotes?: boolean;
  notation?: Notation;
  frets?: number;
  animate?: boolean;
  activeString?: number | null;
  doneStrings?: boolean[];
  onCellTap?: (string: number, fret: number) => void;
  compact?: boolean;
}

export function ChordDiagram({ shape, tuning, rootPc, leftHanded, showFingers = true, showNotes, notation = 'en', frets: fretCount, animate, activeString, doneStrings, onCellTap, compact }: Props) {
  const gid = useId().replace(/:/g, '');
  const n = tuning.length;
  const maxFret = Math.max(0, ...shape.frets);
  const rows = fretCount ?? Math.max(4, maxFret - shape.baseFret + 1);
  const sx = n === 4 ? 30 : 22;
  const fy = compact ? 26 : 30;
  const top = 28;
  const left = 26;
  const right = 14;
  const bottom = showNotes ? 30 : 10;
  const W = left + (n - 1) * sx + right;
  const H = top + rows * fy + bottom;
  const xOf = (s: number) => left + (leftHanded ? n - 1 - s : s) * sx;
  const yOf = (fret: number) => top + (fret - shape.baseFret + 0.5) * fy;
  const nut = shape.baseFret === 1;

  return (
    <svg className="chord-diagram" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Diagrama de acorde">
      <defs>
        <linearGradient id={`dot${gid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb547" />
          <stop offset="1" stopColor="#ff6b57" />
        </linearGradient>
        <linearGradient id={`board${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="rgba(255,255,255,0.07)" />
          <stop offset="1" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <rect x={left - 8} y={top} width={(n - 1) * sx + 16} height={rows * fy} rx={6} fill={`url(#board${gid})`} />
      {/* frets */}
      {Array.from({ length: rows + 1 }, (_, i) => (
        <line key={'f' + i} x1={left} x2={left + (n - 1) * sx} y1={top + i * fy} y2={top + i * fy} stroke={i === 0 && nut ? '#f6f4ff' : 'rgba(255,255,255,0.22)'} strokeWidth={i === 0 && nut ? 5 : 1.5} strokeLinecap="round" />
      ))}
      {!nut && (
        <text x={left - 12} y={top + fy * 0.5 + 5} fontSize="13" fontWeight="700" fill="#aaa4cc" textAnchor="end">
          {shape.baseFret}
        </text>
      )}
      {/* strings */}
      {tuning.map((_, s) => {
        const active = activeString === s;
        const done = doneStrings?.[s];
        const w = n === 6 ? 1 + (5 - s) * 0.35 : 1.6;
        return (
          <line
            key={'s' + s}
            x1={xOf(s)}
            x2={xOf(s)}
            y1={top}
            y2={top + rows * fy}
            stroke={active ? '#ffb547' : done ? '#2ee6a6' : 'rgba(246,244,255,0.75)'}
            strokeWidth={active ? w + 2 : w}
            style={{ transition: 'stroke 0.3s' }}
          />
        );
      })}
      {/* tap targets */}
      {onCellTap &&
        tuning.map((_, s) =>
          Array.from({ length: rows + 1 }, (_, r) => {
            const fret = r === 0 ? 0 : shape.baseFret + r - 1;
            const y = r === 0 ? 0 : top + (r - 1) * fy;
            return <rect key={`t${s}-${r}`} x={xOf(s) - sx / 2} y={y} width={sx} height={r === 0 ? top : fy} fill="transparent" style={{ cursor: 'pointer' }} onClick={() => onCellTap(s, fret)} />;
          }),
        )}
      {/* open / muted markers */}
      {shape.frets.map((f, s) => {
        const x = xOf(s);
        if (f === 0)
          return <circle key={'o' + s} cx={x} cy={top - 13} r={6} fill="none" stroke={doneStrings?.[s] ? '#2ee6a6' : '#f6f4ff'} strokeWidth={2} pointerEvents="none" />;
        if (f < 0)
          return (
            <g key={'x' + s} stroke="#ff6b8a" strokeWidth={2.2} strokeLinecap="round" pointerEvents="none">
              <line x1={x - 5} y1={top - 18} x2={x + 5} y2={top - 8} />
              <line x1={x + 5} y1={top - 18} x2={x - 5} y2={top - 8} />
            </g>
          );
        return null;
      })}
      {/* barre */}
      {shape.barre && (
        <rect
          x={Math.min(xOf(shape.barre.from), xOf(shape.barre.to)) - 10}
          y={yOf(shape.barre.fret) - 10}
          width={Math.abs(xOf(shape.barre.to) - xOf(shape.barre.from)) + 20}
          height={20}
          rx={10}
          fill="#f6f4ff"
          pointerEvents="none"
          className="dot"
          style={animate ? { animation: 'pop-in .5s cubic-bezier(.2,1.5,.4,1) both' } : undefined}
        />
      )}
      {/* finger dots */}
      {shape.frets.map((f, s) => {
        if (f <= 0) return null;
        const inBarre = shape.barre && f === shape.barre.fret && s >= shape.barre.from && s <= shape.barre.to && shape.fingers[s] === shape.fingers[shape.barre.from];
        const isRoot = rootPc !== undefined && mod12(tuning[s] + f) === rootPc;
        const x = xOf(s);
        const y = yOf(f);
        const delay = animate ? `${0.15 + s * 0.08}s` : undefined;
        return (
          <g key={'d' + s} pointerEvents="none" style={animate ? { animation: `pop-in .5s cubic-bezier(.2,1.5,.4,1) ${delay} both`, transformOrigin: `${x}px ${y}px` } : undefined}>
            {!inBarre && <circle cx={x} cy={y} r={10.5} fill={isRoot ? `url(#dot${gid})` : '#f6f4ff'} />}
            {inBarre && isRoot && <circle cx={x} cy={y} r={7} fill={`url(#dot${gid})`} />}
            {showFingers && shape.fingers[s] > 0 && (!inBarre || s === (leftHanded ? shape.barre!.to : shape.barre!.from)) && (
              <text x={x} y={y + 4.5} fontSize="12.5" fontWeight="800" fill="#1a1530" textAnchor="middle">
                {shape.fingers[s]}
              </text>
            )}
          </g>
        );
      })}
      {/* note names */}
      {showNotes &&
        shape.frets.map((f, s) => (
          <text key={'n' + s} x={xOf(s)} y={H - 8} fontSize="11.5" fontWeight="700" fill={f < 0 ? 'rgba(255,255,255,.25)' : '#aaa4cc'} textAnchor="middle">
            {f < 0 ? '–' : pcName(tuning[s] + f, notation)}
          </text>
        ))}
    </svg>
  );
}
