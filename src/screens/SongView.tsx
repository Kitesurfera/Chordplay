import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { ChordDiagram } from '../components/ChordDiagram';
import { Cover, Difficulty, Seg, Sheet, SpotifyPreview, TopBar } from '../components/ui';
import { songById } from '../data/songs';
import { patternById } from '../data/patterns';
import { chordSequence, parseSheet, transformSheet, uniqueChords, type SheetLine } from '../lib/chordpro';
import { displayChord, parseChord, simplifyChord, transposeChord } from '../lib/music';
import { chordDifficulty, getShapes, shapeMidis, type InstrumentId } from '../lib/instruments';
import { Metronome, strum, unlockAudio } from '../lib/audio';
import { useApp } from '../lib/store';
import { useChromaFrames, useInstrument, usePracticeClock, useWakeLock } from '../lib/hooks';
import { useMic } from '../lib/mic';
import { verifyChord } from '../lib/chroma';
import { ytSearchUrl } from '../lib/youtube';
import { CHART_CREDIT } from '../lib/chordlookup';
import { go } from '../lib/router';

/** Best capo position: the one that makes the chord shapes easiest. */
/** Suggests a capo only when it turns barre-chord songs into open-chord songs. */
export function suggestCapo(inst: InstrumentId, chords: string[]): { capo: number; saving: number } {
  const HARD = 7; // roughly: needs a barre or a big stretch
  const diffs = (c: number) => chords.map((ch) => chordDifficulty(inst, transposeChord(ch, -c)));
  const base = diffs(0);
  const baseHard = base.filter((d) => d >= HARD).length;
  const baseCost = base.reduce((a, b) => a + b, 0);
  if (!baseHard) return { capo: 0, saving: 0 };
  let best = 0;
  let bestHard = baseHard;
  let bestCost = baseCost;
  for (let c = 1; c <= 7; c++) {
    const d = diffs(c);
    const hard = d.filter((x) => x >= HARD).length;
    const cost = d.reduce((a, b) => a + b, 0);
    if (hard < bestHard || (hard === bestHard && hard < baseHard && cost < bestCost - 1)) {
      best = c;
      bestHard = hard;
      bestCost = cost;
    }
  }
  return { capo: best, saving: baseCost - bestCost };
}

export function SongScreen({ id }: { id: string }) {
  const song = songById(id);
  usePracticeClock();
  useWakeLock();
  if (!song)
    return (
      <div className="screen full">
        <TopBar title="Canción" fallback="/songs" />
        <div className="empty">Canción no encontrada.</div>
      </div>
    );
  return (
    <div className="screen full">
      <TopBar
        title=""
        fallback="/songs"
        right={<FavButton id={song.id} />}
      />
      <SongPlayer songId={song.id} />
    </div>
  );
}

function FavButton({ id }: { id: string }) {
  const fav = useApp((s) => s.favorites.includes(id));
  const toggle = useApp((s) => s.toggleFavorite);
  return (
    <button className="icon-btn" onClick={() => toggle(id)} aria-label={fav ? 'Quitar de favoritas' : 'Añadir a favoritas'} aria-pressed={fav} style={{ color: fav ? 'var(--rose)' : undefined }}>
      <Icon name={fav ? 'heartFill' : 'heart'} filled={fav} />
    </button>
  );
}

interface PlayerProps {
  songId?: string;
  sheetText?: string;
  title?: string;
  artist?: string;
  bpm?: number;
  beats?: number;
  lessonMode?: boolean;
  /** Capo to start with (the path picks the one that fits the chords the student knows). */
  initialCapo?: number;
  onFinish?: () => void;
  compactHeader?: boolean;
}

export function SongPlayer({ songId, sheetText, title, artist, bpm: bpmProp, beats: beatsProp, lessonMode, initialCapo, onFinish, compactHeader }: PlayerProps) {
  const song = songId ? songById(songId) : undefined;
  const { inst, tuning, timbre, notation, leftHanded, shapeFor } = useInstrument();
  const skill = useApp((s) => s.skill);
  const markSongPlayed = useApp((s) => s.markSongPlayed);
  const addXp = useApp((s) => s.addXp);
  const text = song?.sheet ?? sheetText ?? '';
  const parsed = useMemo(() => parseSheet(text), [text]);
  const baseChords = useMemo(() => uniqueChords(parsed.lines), [parsed]);
  const bpmBase = song?.bpm ?? bpmProp ?? parsed.meta.bpm ?? 90;
  const beats = song?.beats ?? beatsProp ?? 4;

  const [simplified, setSimplified] = useState(lessonMode || skill === 'first' || skill === 'beginner');
  const [transpose, setTranspose] = useState(0);
  const capoHint = useMemo(() => suggestCapo(inst, baseChords.map((c) => transposeChord(simplified ? simplifyChord(c) : c, transpose))), [inst, baseChords, simplified, transpose]);
  const [capo, setCapo] = useState(initialCapo ?? 0);
  const lines: SheetLine[] = useMemo(() => transformSheet(parsed.lines, transpose - capo, simplified), [parsed, transpose, capo, simplified]);
  const seq = useMemo(() => chordSequence(lines), [lines]);
  const chords = useMemo(() => uniqueChords(lines), [lines]);

  const [mode, setMode] = useState<'auto' | 'follow'>('auto');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(lessonMode ? 0.75 : 1);
  const [backing, setBacking] = useState(true);
  const [click, setClick] = useState(false);
  const [idx, setIdx] = useState(-1);
  const [beat, setBeat] = useState(0);
  const [diagram, setDiagram] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const metro = useRef<Metronome | null>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const idxRef = useRef(-1);
  const { status, start, active } = useMic();
  const okFrames = useRef(0);
  const bpm = Math.round(bpmBase * speed);
  const pattern = patternById(song?.pattern ?? 'down4');

  useEffect(() => () => metro.current?.stop(), []);

  const setIndex = (i: number) => {
    idxRef.current = i;
    setIdx(i);
    const ref = seq[i];
    if (ref) lineRefs.current[ref.line]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const complete = () => {
    metro.current?.stop();
    setPlaying(false);
    if (finished) return;
    setFinished(true);
    const id = songId ?? 'user:' + (title ?? '');
    const first = !useApp.getState().songsPlayed.includes(id);
    markSongPlayed(id);
    if (!lessonMode) addXp(first ? 25 : 5);
    onFinish?.();
  };

  const play = async () => {
    await unlockAudio();
    setFinished(false);
    if (mode === 'follow') {
      if (!(await start())) return;
      setPlaying(true);
      if (idxRef.current < 0) setIndex(0);
      return;
    }
    const startIdx = idxRef.current >= 0 && idxRef.current < seq.length - 1 ? idxRef.current : 0;
    let beatCount = -beats; // one bar count-in
    const m = new Metronome({
      bpm,
      beatsPerBar: beats,
      subdivision: 1,
      accent: true,
      sound: click ? 'wood' : 'none',
      onTick: ({ beat: b, time }) => {
        setBeat(b);
        beatCount++;
        if (beatCount < 0) return;
        const i = startIdx + Math.floor(beatCount / beats);
        if (i >= seq.length) {
          complete();
          return;
        }
        if (beatCount % beats === 0) setIndex(i);
        if (backing) {
          const shape = shapeOf(seq[i].chord);
          if (shape) {
            const steps = pattern.steps;
            const per = steps.length / pattern.beats;
            const stepDur = 60 / bpm / per;
            for (let k = 0; k < per; k++) {
              const st = steps[((b % pattern.beats) * per + k) % steps.length];
              const midis = shapeMidis(shape, tuning);
              if (st === 'D' || st === 'U') strum(midis, { when: time + k * stepDur, direction: st === 'D' ? 'down' : 'up', timbre, gain: 0.3, duration: stepDur * 2 });
              else if (st === 'B') strum([midis[0]], { when: time + k * stepDur, timbre, gain: 0.35 });
            }
          }
        }
      },
    });
    metro.current = m;
    await m.start();
    setPlaying(true);
  };

  const pause = () => {
    metro.current?.stop();
    setPlaying(false);
  };

  // Follow mode: advance when the next chord is heard.
  useChromaFrames(playing && mode === 'follow' && active, (chroma, energy, rms) => {
    if (rms < 0.012 || energy < 1) return;
    const i = idxRef.current;
    const nextRef = seq[i + 1];
    const curRef = seq[i];
    if (!nextRef) {
      if (curRef && verifyChord(chroma, curRef.chord).ok && ++okFrames.current > 6) complete();
      return;
    }
    // Same chord twice in a row: wait for a short gap of matching frames.
    if (verifyChord(chroma, nextRef.chord).ok) {
      if (++okFrames.current >= (nextRef.chord === curRef?.chord ? 12 : 4)) {
        okFrames.current = 0;
        setIndex(i + 1);
      }
    } else okFrames.current = 0;
  });

  // Restart timing when settings change mid-play.
  useEffect(() => {
    if (playing && mode === 'auto') {
      pause();
    }
  }, [bpm, backing, click, transpose, capo, simplified]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = seq[idx];
  const shapeOf = (c: string) => shapeFor(c, simplified);

  return (
    <div className="col" style={{ gap: 14 }}>
      {!compactHeader && (
        <div className="row" style={{ gap: 14 }}>
          {song && <Cover title={song.title} colors={song.colors} size={72} radius={20} />}
          <div className="grow">
            <h1 className="title-l">{song?.title ?? title}</h1>
            <div className="muted small">{song?.artist ?? artist}</div>
            {song && (
              <div className="row gap-s mt-s wrap">
                <Difficulty level={song.difficulty} />
                <span className="tag">
                  {bpmBase} BPM · {beats}/4
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {song && !lessonMode && song.spotifyId && (
        <div className="col" style={{ gap: 6 }}>
          <div className="eyebrow">Escucha la original</div>
          <SpotifyPreview trackId={song.spotifyId} title={song.title} />
        </div>
      )}

      {/* Chord panel */}
      <div className="card" style={{ background: '#0d0b18', padding: 14 }}>
        <Seg
          value={simplified ? 's' : 'o'}
          onChange={(v) => setSimplified(v === 's')}
          options={[
            { value: 's', label: 'Simplificado' },
            { value: 'o', label: 'Original' },
          ]}
        />
        <div className="row between mt" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="row gap-s">
            <span className="tiny muted" style={{ fontWeight: 700 }}>
              Tono
            </span>
            <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setTranspose(transpose - 1)} aria-label="Bajar medio tono">
              <Icon name="minus" size={16} />
            </button>
            <b style={{ minWidth: 26, textAlign: 'center' }}>{transpose > 0 ? '+' + transpose : transpose}</b>
            <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setTranspose(transpose + 1)} aria-label="Subir medio tono">
              <Icon name="plus" size={16} />
            </button>
          </div>
          <div className="row gap-s">
            <span className="tiny muted" style={{ fontWeight: 700 }}>
              Capo
            </span>
            <select className="input" style={{ minHeight: 36, width: 112, padding: '4px 10px', borderRadius: 12 }} value={capo} onChange={(e) => setCapo(Number(e.target.value))} aria-label="Traste de la cejilla">
              {Array.from({ length: 8 }, (_, c) => (
                <option key={c} value={c}>
                  {c === 0 ? 'Sin capo' : `Traste ${c}`}
                </option>
              ))}
            </select>
          </div>
        </div>
        {capoHint.capo > 0 && capo !== capoHint.capo && (
          <button className="notice mt" style={{ width: '100%', textAlign: 'left' }} onClick={() => setCapo(capoHint.capo)}>
            <Icon name="sparkles" size={18} />
            <span>
              Más fácil con <b>capo en el traste {capoHint.capo}</b>. Toca para aplicarlo.
            </span>
          </button>
        )}
        {capo > 0 && <div className="tiny mt-s" style={{ color: 'var(--amber)', fontWeight: 700 }}>Capo: traste {capo} · los acordes muestran las formas que tocas</div>}
        <div className="hscroll mt" style={{ margin: '12px -14px 0', padding: '2px 14px' }}>
          {chords.map((c) => (
            <button key={c} className="chord-card" style={{ width: 86, padding: '8px 6px 4px', background: current?.chord === c ? 'var(--card-3)' : undefined }} onClick={() => setDiagram(c)}>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{displayChord(c, notation)}</div>
              {shapeOf(c) && <ChordDiagram shape={shapeOf(c)} tuning={tuning} leftHanded={leftHanded} showFingers={false} compact />}
            </button>
          ))}
        </div>
      </div>

      {/* Mode */}
      <div className="row between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <Seg
          value={mode}
          onChange={(m) => {
            pause();
            setMode(m);
          }}
          options={[
            { value: 'auto', label: 'Smart scroll' },
            { value: 'follow', label: 'Sigue mi ritmo' },
          ]}
        />
      </div>
      {mode === 'follow' && (
        <div className="notice">
          <Icon name="mic" size={18} />
          <span>El micro te escucha: la letra avanza cuando tocas el siguiente acorde. {status === 'denied' ? 'Necesito permiso de micrófono.' : ''}</span>
        </div>
      )}

      {/* Sheet */}
      <div className="card" style={{ padding: '18px 16px 30px', background: 'var(--bg-2)' }}>
        {lines.map((l, li) => {
          if (l.kind === 'blank') return <div key={li} style={{ height: 14 }} />;
          if (l.kind === 'section')
            return (
              <div key={li} style={{ margin: '14px 0 8px' }}>
                <span className="tag" style={{ background: 'var(--card-3)', color: 'var(--text)', borderRadius: 6 }}>
                  {l.name}
                </span>
              </div>
            );
          return (
            <div key={li} ref={(el) => void (lineRefs.current[li] = el)} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', margin: '4px 0 10px', rowGap: 6 }}>
              {l.segments.map((seg, si) => {
                const on = current && current.line === li && current.seg === si;
                const passed = seq.findIndex((r) => r.line === li && r.seg === si);
                return (
                  <div key={si} style={{ display: 'inline-flex', flexDirection: 'column', minWidth: seg.chord ? 34 : 0 }}>
                    <span style={{ height: 30, display: 'flex', alignItems: 'center' }}>
                      {seg.chord && (
                        <button
                          onClick={() => (playing && mode === 'follow' && passed >= 0 ? setIndex(passed) : setDiagram(seg.chord!))}
                          style={{
                            fontWeight: 800,
                            fontSize: 16,
                            padding: '2px 8px',
                            marginLeft: -8,
                            borderRadius: 99,
                            color: on ? '#06261c' : 'var(--mint)',
                            background: on ? 'var(--mint)' : 'transparent',
                            boxShadow: on ? '0 0 18px rgba(46,230,166,.5)' : 'none',
                            transition: 'all .15s',
                          }}
                        >
                          {displayChord(seg.chord, notation)}
                        </button>
                      )}
                    </span>
                    <span style={{ whiteSpace: 'pre', fontSize: 17, color: current && current.line === li ? 'var(--text)' : 'var(--muted)' }}>{seg.text || ' '}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
        {finished && (
          <div className="center pop mt">
            <div className="title-m grad-text">¡Canción completada!</div>
            {!lessonMode && <div className="tiny muted">+XP · sigue así</div>}
          </div>
        )}
      </div>

      {song && !lessonMode && (
        <div className="row wrap gap-s">
          <a className="btn youtube small" href={ytSearchUrl(song.query)} target="_blank" rel="noreferrer">
            <Icon name="youtube" size={18} /> Escuchar en YouTube
          </a>
          <a className="btn spotify small" href={song.spotifyId ? `https://open.spotify.com/track/${song.spotifyId}` : `https://open.spotify.com/search/${encodeURIComponent(song.query)}`} target="_blank" rel="noreferrer">
            <Icon name="spotify" size={18} /> Spotify
          </a>
        </div>
      )}

      {song?.source === 'chordonomicon' && (
        <p className="tiny dim">
          Acordes de{' '}
          <a href={CHART_CREDIT.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
            {CHART_CREDIT.name}
          </a>{' '}
          ({CHART_CREDIT.license}), transcritos por la comunidad: pueden diferir algo de la grabación. Un acorde por compás.
        </p>
      )}

      {/* Transport (sticky) */}
      <div style={{ position: 'sticky', bottom: 'calc(var(--safe-bottom) + 10px)', zIndex: 5 }}>
        <div className="card" style={{ background: 'rgba(40,35,74,.94)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', boxShadow: 'var(--shadow)', padding: 12 }}>
          {mode === 'auto' && (
            <div className="row" style={{ gap: 10, marginBottom: 10 }}>
              <span className="tiny muted" style={{ flex: 'none', fontWeight: 700, minWidth: 58 }}>
                {bpm} BPM
              </span>
              <input type="range" min={0.5} max={1.5} step={0.05} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Velocidad" style={{ flex: 1, minWidth: 0 }} />
              <button className={'chip' + (backing ? ' mint' : '')} style={{ padding: '0 10px' }} onClick={() => setBacking(!backing)} aria-pressed={backing} aria-label="Acompañamiento de guitarra" title="Acompañamiento">
                <Icon name="guitar" size={16} />
              </button>
              <button className={'chip' + (click ? ' mint' : '')} style={{ padding: '0 10px' }} onClick={() => setClick(!click)} aria-pressed={click} aria-label="Clic de metrónomo" title="Metrónomo">
                <Icon name="metronome" size={16} />
              </button>
            </div>
          )}
          <div className="row">
            <button className="icon-btn" onClick={() => setIndex(Math.max(0, idx - 1))} aria-label="Acorde anterior">
              <Icon name="back" />
            </button>
            <button className="btn grow" onClick={playing ? pause : play}>
              <Icon name={playing ? 'pause' : 'play'} size={20} /> {playing ? 'Pausa' : idx > 0 ? 'Continuar' : mode === 'follow' ? 'Empezar a escuchar' : 'Reproducir'}
            </button>
            <button className="icon-btn" onClick={() => setIndex(Math.min(seq.length - 1, idx + 1))} aria-label="Acorde siguiente">
              <Icon name="next" />
            </button>
          </div>
          {playing && mode === 'auto' && (
            <div className="row center gap-s mt-s">
              {Array.from({ length: beats }, (_, b) => (
                <i key={b} style={{ width: 8, height: 8, borderRadius: 4, background: beat === b ? (b === 0 ? 'var(--coral)' : 'var(--amber)') : 'rgba(255,255,255,.15)' }} />
              ))}
            </div>
          )}
          {(lessonMode || idx >= seq.length - 1) && seq.length > 0 && !finished && (
            <button className="link-btn" style={{ width: '100%', justifyContent: 'center' }} onClick={complete}>
              He terminado la canción
            </button>
          )}
        </div>
      </div>

      <Sheet open={!!diagram} onClose={() => setDiagram(null)} label="Acorde">
        {diagram && <ChordSheet chord={diagram} inst={inst} tuning={tuning} />}
      </Sheet>
      {!lessonMode && songId && (
        <button className="link-btn" onClick={() => go('/studio/new?sheet=' + songId)}>
          <Icon name="edit" size={16} /> &nbsp;Crear mi versión sincronizada con un vídeo
        </button>
      )}
    </div>
  );
}

export function ChordSheet({ chord, inst, tuning }: { chord: string; inst: InstrumentId; tuning: number[] }) {
  const { notation, leftHanded, timbre } = useInstrument();
  const shapes = getShapes(inst, chord, tuning);
  const [v, setV] = useState(0);
  const shape = shapes[v];
  const parsed = parseChord(chord);
  return (
    <div className="col center" style={{ alignItems: 'center' }}>
      <div style={{ fontSize: 44, fontWeight: 850 }}>{displayChord(chord, notation)}</div>
      <div className="tiny muted">{parsed?.quality.label}</div>
      {shape ? (
        <div style={{ width: 220 }}>
          <ChordDiagram key={v} shape={shape} tuning={tuning} rootPc={parsed?.root} leftHanded={leftHanded} showNotes notation={notation} animate />
        </div>
      ) : (
        <p className="muted">No hay digitación para este acorde.</p>
      )}
      {shapes.length > 1 && (
        <div className="row center">
          <button className="icon-btn" onClick={() => setV((v - 1 + shapes.length) % shapes.length)} aria-label="Posición anterior">
            <Icon name="back" />
          </button>
          <span className="small muted">
            Posición {v + 1} de {shapes.length}
          </span>
          <button className="icon-btn" onClick={() => setV((v + 1) % shapes.length)} aria-label="Posición siguiente">
            <Icon name="next" />
          </button>
        </div>
      )}
      {shape && (
        <button
          className="btn ghost"
          onClick={async () => {
            await unlockAudio();
            strum(shapeMidis(shape, tuning), { timbre });
          }}
        >
          <Icon name="volume" size={18} /> Escuchar
        </button>
      )}
    </div>
  );
}
