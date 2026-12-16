import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { ChordDiagram } from '../../components/ChordDiagram';
import { Seg } from '../../components/ui';
import { useInstrument } from '../../lib/hooks';
import { useApp } from '../../lib/store';
import { getShapes, shapeMidis, getTuning, type InstrumentId } from '../../lib/instruments';
import { chordSymbol, displayChord, INTERVAL_NAMES, mod12, parseChord, pcName, QUALITIES } from '../../lib/music';
import { arpeggio, strum, unlockAudio, type Timbre } from '../../lib/audio';

const LIB_QUALITIES = QUALITIES;

export function ChordLibrary() {
  const stored = useApp((s) => s.instrument);
  const [inst, setInst] = useState<InstrumentId>(stored);
  const { notation, leftHanded } = useInstrument(inst);
  const tuningId = useApp((s) => s.tunings[inst]);
  const tuning = getTuning(inst, tuningId).notes;
  const mastered = useApp((s) => s.chordsMastered);
  const timbre: Timbre = inst === 'ukulele' ? 'ukulele' : 'guitar';
  const [root, setRoot] = useState(0);
  const [qual, setQual] = useState('');
  const [v, setV] = useState(0);
  const flat = root === 3 || root === 8 || root === 10;
  const symbol = chordSymbol(root, qual, undefined, flat);
  const chord = parseChord(symbol)!;
  const shapes = useMemo(() => getShapes(inst, symbol, tuning), [inst, symbol, tuning]);
  const shape = shapes[Math.min(v, shapes.length - 1)];

  const select = (r: number, q: string) => {
    setRoot(r);
    setQual(q);
    setV(0);
  };

  const play = async (mode: 'strum' | 'arp') => {
    if (!shape) return;
    await unlockAudio();
    const m = shapeMidis(shape, tuning);
    if (mode === 'strum') strum(m, { timbre, spread: 0.03 });
    else arpeggio(m, timbre, 0.2);
  };

  const notes = chord.quality.intervals.map((iv) => ({ iv, pc: mod12(chord.root + iv) }));

  return (
    <div className="col">
      <Seg
        value={inst}
        onChange={(i) => {
          setInst(i);
          setV(0);
        }}
        options={[
          { value: 'guitar', label: 'Guitarra' },
          { value: 'ukulele', label: 'Ukelele' },
        ]}
      />
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 6 }}>
        {Array.from({ length: 12 }, (_, r) => (
          <button key={r} className={'chip' + (r === root ? ' on' : '')} style={{ justifyContent: 'center', height: 40, padding: 0 }} onClick={() => select(r, qual)}>
            {pcName(r, notation, r === 3 || r === 8 || r === 10)}
          </button>
        ))}
      </div>
      <div className="hscroll" style={{ gap: 6 }}>
        {LIB_QUALITIES.map((q) => (
          <button key={q.id} className={'chip' + (q.id === qual ? ' on' : '')} onClick={() => select(root, q.id)} style={{ flexShrink: 0 }}>
            {q.label}
          </button>
        ))}
      </div>

      <div className="card pad-l">
        <div className="row between">
          <div>
            <div style={{ fontSize: 46, fontWeight: 850, lineHeight: 1 }}>{displayChord(symbol, notation)}</div>
            <div className="small muted">
              {pcName(root, notation, flat)} {chord.quality.label.toLowerCase()}
              {mastered.includes(symbol) && (
                <span className="tag" style={{ marginLeft: 8, background: 'rgba(46,230,166,.15)', color: 'var(--mint)' }}>
                  <Icon name="check" size={12} /> Dominado
                </span>
              )}
            </div>
          </div>
          <div className="col" style={{ gap: 8 }}>
            <button className="icon-btn" onClick={() => play('strum')} aria-label="Rasguear">
              <Icon name="volume" />
            </button>
            <button className="icon-btn" onClick={() => play('arp')} aria-label="Arpegiar">
              <Icon name="wave" />
            </button>
          </div>
        </div>

        {shape ? (
          <div style={{ width: 230, margin: '10px auto 0' }}>
            <ChordDiagram key={symbol + v + inst} shape={shape} tuning={tuning} rootPc={root} leftHanded={leftHanded} showNotes notation={notation} animate />
          </div>
        ) : (
          <p className="muted center mt">No hay una digitación cómoda para este acorde en esta afinación.</p>
        )}

        {shapes.length > 1 && (
          <div className="row center mt-s">
            <button className="icon-btn" onClick={() => setV((v - 1 + shapes.length) % shapes.length)} aria-label="Posición anterior">
              <Icon name="back" />
            </button>
            <div className="row gap-s">
              {shapes.map((_, i) => (
                <span key={i} style={{ width: 8, height: 8, borderRadius: 4, background: i === v ? 'var(--amber)' : 'rgba(255,255,255,.2)' }} />
              ))}
            </div>
            <button className="icon-btn" onClick={() => setV((v + 1) % shapes.length)} aria-label="Posición siguiente">
              <Icon name="next" />
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="eyebrow">Notas del acorde</div>
        <div className="row wrap gap-s mt-s">
          {notes.map(({ iv, pc }) => (
            <div key={iv} className="center" style={{ background: iv === 0 ? 'var(--grad)' : 'rgba(255,255,255,.07)', color: iv === 0 ? '#1a0f12' : undefined, borderRadius: 14, padding: '8px 12px', minWidth: 64 }}>
              <div style={{ fontWeight: 850, fontSize: 20 }}>{pcName(pc, notation, flat)}</div>
              <div className="tiny" style={{ opacity: 0.75 }}>
                {INTERVAL_NAMES[iv] ?? iv}
              </div>
            </div>
          ))}
        </div>
        <p className="tiny dim mt-s">
          Fórmula: {chord.quality.intervals.map((i) => INTERVAL_NAMES[i] ?? i).join(' · ')}. El punto con degradado en el diagrama es la tónica.
        </p>
      </div>
    </div>
  );
}
