import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Cover, Difficulty } from '../components/ui';
import { SONGS } from '../data/songs';
import { TASTES, type TasteId } from '../data/tastes';
import { chordsTaught, rankSongs, songChords } from '../lib/path';
import { displayChord } from '../lib/music';
import { useUnlocked } from './Learn';
import { go } from '../lib/router';
import { useApp } from '../lib/store';
import { ytThumb } from '../lib/youtube';
import { isSpotifyConnected } from '../lib/spotify';

export function SongsScreen() {
  const [q, setQ] = useState('');
  const [find, setFind] = useState('');
  const tastes = useApp((s) => s.tastes);
  const inst = useApp((s) => s.instrument);
  const [filter, setFilter] = useState<'para-ti' | 'todas' | TasteId>(tastes.length ? 'para-ti' : 'todas');
  const [onlyFav, setOnlyFav] = useState(false);
  const notation = useApp((s) => s.notation);
  const { next } = useUnlocked(inst);
  const favorites = useApp((s) => s.favorites);
  const mySongs = useApp((s) => s.mySongs);
  const played = useApp((s) => s.songsPlayed);

  // "Para ti": the student's styles, songs playable with the chords learned so far first.
  const ranked = useMemo(() => rankSongs(inst, tastes, chordsTaught(inst, next.id)), [inst, tastes, next.id]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const base = filter === 'para-ti' ? ranked.filter((p) => p.taste).map((p) => p.song) : SONGS;
    return base.filter(
      (s) =>
        (filter === 'para-ti' || filter === 'todas' || s.tastes.includes(filter)) &&
        (!onlyFav || favorites.includes(s.id)) &&
        (!needle || (s.title + ' ' + s.artist).toLowerCase().includes(needle)),
    );
  }, [q, filter, onlyFav, favorites, ranked]);
  const filters: { id: 'para-ti' | 'todas' | TasteId; label: string }[] = [
    ...(tastes.length ? [{ id: 'para-ti' as const, label: 'Para ti' }] : []),
    { id: 'todas', label: 'Todas' },
    ...TASTES.map((t) => ({ id: t.id, label: t.label })),
  ];

  return (
    <div className="screen">
      <div className="row between" style={{ minHeight: 52 }}>
        <h1 className="title-l">Canciones</h1>
        <button className={'icon-btn' + (onlyFav ? ' on' : '')} onClick={() => setOnlyFav(!onlyFav)} aria-pressed={onlyFav} aria-label="Solo favoritas">
          <Icon name={onlyFav ? 'heartFill' : 'heart'} filled={onlyFav} />
        </button>
      </div>

      {/* Import hero */}
      <div className="glow-card mt" style={{ background: 'linear-gradient(150deg,#1f3a35 0%,#1d1838 55%,#3a1d2b 100%)' }}>
        <div className="eyebrow" style={{ color: 'var(--mint)' }}>
          Tu música
        </div>
        <h2 className="title-m mt-s">¿Qué canción quieres tocar?</h2>
        <p className="small muted mt-s">Búscala en YouTube o Spotify y suena aquí mismo. Buscamos sus acordes para que la toques a la vez.</p>
        <form
          className="row mt"
          style={{ position: 'relative', zIndex: 1 }}
          onSubmit={(e) => {
            e.preventDefault();
            const v = find.trim();
            go('/studio/new' + (v ? '?q=' + encodeURIComponent(v) : ''));
          }}
        >
          <input className="input grow" placeholder="Canción, artista o enlace" value={find} onChange={(e) => setFind(e.target.value)} enterKeyHint="search" aria-label="Buscar una canción para aprender" />
          <button className="icon-btn big" type="submit" style={{ width: 52, height: 52, flex: 'none', background: 'var(--grad)', color: '#1a0f12', border: 0 }} aria-label="Buscar">
            <Icon name="search" />
          </button>
        </form>
        <div className="row wrap gap-s mt" style={{ position: 'relative', zIndex: 1 }}>
          <button className="chip" onClick={() => go('/studio/new?src=spotify')}>
            <Icon name="spotify" size={16} /> {isSpotifyConnected() ? 'Mis favoritas de Spotify' : 'Conectar Spotify'}
          </button>
          <button className="chip" onClick={() => go('/studio/new?src=paste')}>
            <Icon name="edit" size={16} /> Pegar acordes
          </button>
        </div>
      </div>

      {mySongs.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="title-m">Mis canciones</h2>
            <span className="tiny muted">{mySongs.length}</span>
          </div>
          <div className="hscroll">
            {mySongs.map((s) => (
              <button key={s.id} className="card tap" style={{ width: 150, padding: 10 }} onClick={() => go('/studio/' + s.id)}>
                <div style={{ position: 'relative' }}>
                  <Cover title={s.title} colors={['#ff6b57', '#8b7bff']} size="100%" radius={14} image={s.image ?? (s.source.type === 'youtube' ? ytThumb(s.source.videoId) : undefined)} />
                  <span style={{ position: 'absolute', right: 6, bottom: 6, width: 26, height: 26, borderRadius: 13, display: 'grid', placeItems: 'center', background: s.source.type === 'spotify' ? '#1ed760' : s.source.type === 'youtube' ? '#ff3b3b' : 'var(--card-3)', color: s.source.type === 'spotify' ? '#062b14' : '#fff' }}>
                    <Icon name={s.source.type === 'spotify' ? 'spotify' : s.source.type === 'youtube' ? 'youtube' : 'note'} size={15} />
                  </span>
                </div>
                <div className="small mt-s" style={{ fontWeight: 750, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.title}
                </div>
                <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.artist || '—'} · {s.timeline.length ? `${new Set(s.timeline.map((t) => t.chord)).size} acordes` : 'sin acordes'}
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="section-head">
        <h2 className="title-m">Cancionero</h2>
        <span className="tiny muted">{SONGS.length} canciones</span>
      </div>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: 14, top: 13, color: 'var(--dim)' }}>
          <Icon name="search" size={22} />
        </span>
        <input className="input" style={{ paddingLeft: 46 }} placeholder="Buscar canción o artista" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar canción" />
      </div>
      <div className="hscroll mt">
        {filters.map((f) => (
          <button key={f.id} className={'chip' + (filter === f.id ? ' on' : '')} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="col mt" style={{ gap: 10 }}>
        {list.map((s) => (
          <button key={s.id} className="card tap row" style={{ gap: 14, padding: 12 }} onClick={() => go('/song/' + s.id)}>
            <Cover title={s.title} colors={s.colors} size={64} />
            <div className="grow">
              <div className="row gap-s">
                <div className="title-s" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.title}
                </div>
                {played.includes(s.id) && <Icon name="check" size={16} style={{ color: 'var(--mint)', flex: 'none' }} />}
              </div>
              <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {s.artist}
              </div>
              <div className="row gap-s mt-s" style={{ flexWrap: 'wrap', rowGap: 4 }}>
                <Difficulty level={s.difficulty} />
                <span className="tiny" style={{ color: 'var(--mint)', fontWeight: 750 }}>
                  {songChords(s)
                    .slice(0, 5)
                    .map((c) => displayChord(c, notation))
                    .join(' · ')}
                </span>
              </div>
            </div>
            {favorites.includes(s.id) && <Icon name="heartFill" filled size={18} style={{ color: 'var(--rose)', flex: 'none' }} />}
          </button>
        ))}
        {list.length === 0 && <div className="empty">No hay canciones con ese filtro.</div>}
      </div>
    </div>
  );
}
