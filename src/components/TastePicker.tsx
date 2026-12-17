// Multi-select of music tastes. The order of selection is the order of preference:
// the first taste chosen weighs a little more when the path picks songs.
import { useEffect, useState } from 'react';
import { TASTES, tasteById, type TasteId } from '../data/tastes';
import { toast, useApp } from '../lib/store';
import { Icon } from './Icon';
import { Sheet } from './ui';

const ALL: TasteId[] = TASTES.filter((t) => t.id !== 'infantil').map((t) => t.id);

export function TastePicker({ value, onChange }: { value: TasteId[]; onChange: (v: TasteId[]) => void }) {
  const toggle = (id: TasteId) => onChange(value.includes(id) ? value.filter((t) => t !== id) : [...value, id]);
  const everything = ALL.every((id) => value.includes(id));
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="taste-grid">
        {TASTES.map((t) => {
          const i = value.indexOf(t.id);
          return (
            <button key={t.id} className={'taste' + (i >= 0 ? ' on' : '')} style={{ ['--c' as string]: t.color }} aria-pressed={i >= 0} onClick={() => toggle(t.id)}>
              <span className="taste-dot" aria-hidden>
                {i >= 0 ? i + 1 : ''}
              </span>
              <span className="taste-label">{t.label}</span>
              <span className="taste-ex">{t.examples}</span>
            </button>
          );
        })}
      </div>
      <button className={'chip' + (everything ? ' on' : '')} style={{ alignSelf: 'center' }} onClick={() => onChange(everything ? [] : [...value, ...ALL.filter((id) => !value.includes(id))])}>
        <Icon name={everything ? 'check' : 'plus'} size={14} /> Me gusta de todo un poco
      </button>
    </div>
  );
}

/** Bottom sheet to choose or change the student's tastes. */
export function TastesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saved = useApp((s) => s.tastes);
  const patch = useApp((s) => s.patch);
  const [v, setV] = useState<TasteId[]>(saved);
  useEffect(() => {
    if (open) setV(saved);
  }, [open, saved]);
  return (
    <Sheet open={open} onClose={onClose} label="Tu música">
      <div className="title-m">¿Qué música te gusta?</div>
      <p className="small muted mt-s mb">Las canciones de tu ruta se eligen entre tus estilos. Las lecciones que ya hiciste conservan su canción.</p>
      <TastePicker value={v} onChange={setV} />
      <button
        className="btn block mt-l"
        disabled={!v.length}
        onClick={() => {
          patch({ tastes: v });
          toast('Ruta actualizada con tu música');
          onClose();
        }}
      >
        {v.length ? 'Guardar' : 'Elige al menos un estilo'}
      </button>
    </Sheet>
  );
}

export function TasteChips({ tastes }: { tastes: TasteId[] }) {
  return (
    <div className="row wrap gap-s">
      {tastes.map((id) => {
        const t = tasteById(id);
        return t ? (
          <span key={id} className="chip" style={{ borderColor: t.color, color: t.color, pointerEvents: 'none' }}>
            {t.label}
          </span>
        ) : null;
      })}
    </div>
  );
}
