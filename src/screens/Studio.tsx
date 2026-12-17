// Studio: learn any song from YouTube or Spotify. The mic listens while the
// track plays and writes a chord timeline synced to the track's clock.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { ChordDiagram } from '../components/ChordDiagram';
import { Cover, MicPrompt, Seg, Sheet, Switch, TopBar } from '../components/ui';
import { SpotifyAutoMedia, YouTubeMedia, type MediaApi } from '../components/Media';
import { SongPlayer } from './SongView';
import { songById } from '../data/songs';
import { useApp, toast, type UserSong, type TimedChord, type SongSource } from '../lib/store';
import { go, useRoute } from '../lib/router';
import { useInstrument, useListenFrames, usePracticeClock, useWakeLock } from '../lib/hooks';
import { useFrame, useMic } from '../lib/mic';
import { ChordListener, type KeyGuess, type ListenMode } from '../lib/listen';
import { canLookup, CHART_CREDIT, chartChords, chartSequence, chartToSheet, findChart, transposeChart } from '../lib/chordlookup';
import { chordSymbol, displayChord, parseChord, pcName, QUALITIES, type Notation } from '../lib/music';
import { parseSheet, timelineToSheet, toChordPro, transposeSheetText, uniqueChords } from '../lib/chordpro';
import { fetchYouTubeInfo, parseYouTubeId, splitVideoTitle, ytSearchUrl, ytThumb } from '../lib/youtube';
import { BUILT_IN_CLIENT_ID, fetchSpotifyInfo, isSpotifyConnected, parseSpotifyLink, redirectUri, spotify, spotifyLogout, startSpotifyLogin, trackImage, type SpotifyTrack } from '../lib/spotify';

function emptySong(): UserSong {
  return { id: 'u' + Date.now().toString(36), title: '', artist: '', source: { type: 'none' }, sheet: '', timeline: [], createdAt: Date.now() };
}

const keyName = (k: KeyGuess, notation: Notation) => `${pcName(k.tonic, notation, k.minor ? [3, 10].includes(k.tonic) : [1, 3, 8, 10].includes(k.tonic))} ${k.minor ? 'menor' : 'mayor'}`;

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function StudioScreen({ id }: { id: string }) {
  const { query } = useRoute();
  const existing = useApp((s) => s.mySongs.find((x) => x.id === id));
  const saveSong = useApp((s) => s.saveSong);
  const deleteSong = useApp((s) => s.deleteSong);
  usePracticeClock();
  useWakeLock();

  const [song, setSong] = useState<UserSong>(() => {
    if (existing) return existing;
    const s = emptySong();
    const pre = query.get('sheet');
    const b = pre ? songById(pre) : undefined;
    if (b) return { ...s, title: b.title, artist: b.artist, sheet: b.sheet, bpm: b.bpm };
    return s;
  });
  const src = query.get('src') ?? 'youtube';
  const q = query.get('q') ?? '';
  const [picking, setPicking] = useState(!existing && src !== 'paste');
  const [dirty, setDirty] = useState(!existing);
  const update = (p: Partial<UserSong>) => {
    setSong((s) => ({ ...s, ...p }));
    setDirty(true);
  };

  // Quietly look the song's chords up on the internet once it has a title or a Spotify track.
  const [lookup, setLookup] = useState<'idle' | 'busy' | 'done'>('idle');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (picking) return;
    const spotifyUri = song.source.type === 'spotify' ? song.source.uri : undefined;
    const input = { title: song.title, artist: song.artist, spotifyUri };
    const key = [spotifyUri ?? '', song.title.trim().toLowerCase(), song.artist.trim().toLowerCase()].join('|');
    if (song.chart || song.chartTried === key || !canLookup(input)) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      setLookup('busy');
      findChart(input)
        .then((chart) => {
          if (!alive) return;
          setSong((s) => ({ ...s, chartTried: key, chart: chart ?? undefined, sheet: s.sheet.trim() || !chart ? s.sheet : chartToSheet(chart) }));
          if (chart) setDirty(true);
          setLookup('done');
        })
        .catch(() => {
          // Offline, or the chord database is waking up: try again a little later (twice at most).
          if (!alive) return;
          setLookup('idle');
          if (retry < 2) window.setTimeout(() => setRetry((r) => r + 1), 15000);
        });
    }, 900);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [picking, song.source, song.title, song.artist, song.chart, song.chartTried, retry]);

  const save = (quiet = false) => {
    const s = { ...song, title: song.title.trim() || 'Mi canción' };
    saveSong(s);
    setDirty(false);
    if (!quiet) toast('Guardada en Mis canciones');
    if (id === 'new') go('/studio/' + s.id, true);
    return s;
  };

  // Spotify login leaves the page: save first so nothing is lost.
  const connect = () => {
    const s = save(true);
    if (!connectSpotify('#/studio/' + s.id)) {
      toast('Configura Spotify en Añadir canción → Spotify');
      setPicking(true);
    }
  };

  if (id !== 'new' && !existing) {
    return (
      <div className="screen full">
        <TopBar title="Estudio" fallback="/songs" />
        <div className="empty">Esta canción ya no existe.</div>
      </div>
    );
  }

  if (picking) {
    return (
      <div className="screen full">
        <TopBar title="Añadir canción" fallback="/songs" />
        <SourcePicker
          key={src + q}
          initialTab={src === 'spotify' ? 'spotify' : 'youtube'}
          initialQuery={q || song.title}
          onPick={(source, meta) => {
            update({ source, title: song.title || meta.title, artist: song.artist || meta.artist, image: meta.image });
            setPicking(false);
          }}
          onPaste={() => setPicking(false)}
        />
      </div>
    );
  }

  return (
    <div className="screen full">
      <TopBar
        title={song.title || 'Nueva canción'}
        fallback="/songs"
        right={
          <button className={'icon-btn' + (dirty ? ' on' : '')} onClick={() => save()} aria-label="Guardar">
            <Icon name="check" />
          </button>
        }
      />
      <StudioBody song={song} update={update} lookingUp={lookup === 'busy'} onChangeSource={() => setPicking(true)} onConnectSpotify={connect} />
      <div className="row mt-l">
        <button className="btn grow" onClick={() => save()} disabled={!dirty}>
          <Icon name="check" size={18} /> {dirty ? 'Guardar' : 'Guardada'}
        </button>
        {existing && (
          <button
            className="btn ghost"
            onClick={() => {
              deleteSong(existing.id);
              toast('Canción eliminada');
              go('/songs', true);
            }}
            aria-label="Eliminar canción"
          >
            <Icon name="trash" size={18} />
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

type PickMeta = { title: string; artist: string; image?: string };
type OnPick = (s: SongSource, meta: PickMeta) => void;

interface YtResult {
  id: string;
  title: string;
  channel: string;
  thumb: string;
}

type Found<T> = { status: 'idle' | 'loading' | 'ok' | 'error' | 'unavailable'; items: T[]; msg?: string };

const searchEndpoint = () => location.pathname.replace(/[^/]*$/, '') + 'api/youtube-search';

async function searchYouTube(q: string): Promise<Found<YtResult>> {
  try {
    const r = await fetch(searchEndpoint() + '?q=' + encodeURIComponent(q.trim().toLowerCase()));
    if (r.status === 404 || r.status === 501) return { status: 'unavailable', items: [] };
    if (r.status === 429) return { status: 'error', items: [], msg: 'La búsqueda de YouTube ha llegado a su límite de hoy. Pega un enlace o prueba mañana.' };
    if (!r.ok) return { status: 'error', items: [], msg: 'YouTube no ha respondido. Pega un enlace o prueba más tarde.' };
    // Without the Vercel function (e.g. local preview) the server answers with the app's HTML.
    if (!(r.headers.get('content-type') ?? '').includes('json')) return { status: 'unavailable', items: [] };
    const j = (await r.json()) as { items?: YtResult[] };
    return { status: 'ok', items: j.items ?? [] };
  } catch {
    return { status: 'error', items: [], msg: 'Sin conexión con el buscador.' };
  }
}

/** Starts the Spotify login with the deployer's Client ID (or the user's own). Returns false if none is set. */
export function connectSpotify(returnHash: string): boolean {
  const cid = useApp.getState().spotifyClientId || BUILT_IN_CLIENT_ID;
  if (!cid) return false;
  startSpotifyLogin(cid, returnHash).catch((e: Error) => toast(e.message));
  return true;
}

function SourcePicker({ initialTab, initialQuery, onPick, onPaste }: { initialTab: 'youtube' | 'spotify'; initialQuery: string; onPick: OnPick; onPaste: () => void }) {
  const [text, setText] = useState(initialQuery);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'youtube' | 'spotify'>(initialTab);
  const [yt, setYt] = useState<Found<YtResult>>({ status: 'idle', items: [] });
  const [busy, setBusy] = useState(false);
  const ytId = parseYouTubeId(text);
  const spLink = parseSpotifyLink(text);
  const isLink = !!ytId || !!spLink || /^https?:\/\//.test(text.trim());

  const run = (raw: string) => {
    const q = raw.trim();
    if (!q || parseYouTubeId(q) || parseSpotifyLink(q)) return;
    setQuery(q);
    setYt({ status: 'loading', items: [] });
    searchYouTube(q).then(setYt);
  };

  useEffect(() => {
    if (initialQuery) run(initialQuery);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const useYouTube = async (id: string, title?: string, channel?: string) => {
    setBusy(true);
    const info = title ? { title, author: channel ?? '' } : await fetchYouTubeInfo(id);
    setBusy(false);
    const meta = info ? splitVideoTitle(info.title, info.author) : { title: '', artist: '' };
    onPick({ type: 'youtube', videoId: id }, { ...meta, image: ytThumb(id) });
  };

  const useSpotifyLink = async () => {
    if (!spLink || spLink.kind !== 'track') return;
    setBusy(true);
    const info = await fetchSpotifyInfo(`https://open.spotify.com/track/${spLink.id}`);
    setBusy(false);
    onPick({ type: 'spotify', uri: spLink.uri }, { title: info?.title ?? '', artist: '', image: info?.image });
  };

  return (
    <div className="col">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
        }}
      >
        <input className="input grow" placeholder="Canción, artista o enlace" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="search" aria-label="Buscar canción o pegar enlace" autoFocus={!initialQuery} />
        <button className="icon-btn big" style={{ width: 52, height: 52, flex: 'none' }} type="submit" aria-label="Buscar" disabled={!text.trim() || isLink}>
          <Icon name="search" />
        </button>
      </form>

      {ytId && (
        <div className="card row pop" style={{ padding: 10 }}>
          <img src={ytThumb(ytId)} alt="" style={{ width: 96, borderRadius: 10, aspectRatio: '16/9', objectFit: 'cover' }} />
          <div className="grow small">
            <Icon name="youtube" size={16} /> Vídeo de YouTube
          </div>
          <button className="btn small" onClick={() => useYouTube(ytId)} disabled={busy}>
            {busy ? 'Cargando…' : 'Usar'}
          </button>
        </div>
      )}
      {spLink && (
        <div className="card row pop" style={{ padding: 10 }}>
          <div className="badge-icon" style={{ background: 'rgba(30,215,96,.15)', color: '#1ed760' }}>
            <Icon name="spotify" />
          </div>
          <div className="grow small">{spLink.kind === 'track' ? 'Canción de Spotify' : 'Usa el enlace de una canción, no de un álbum o lista.'}</div>
          {spLink.kind === 'track' && (
            <button className="btn spotify small" onClick={useSpotifyLink} disabled={busy}>
              {busy ? 'Cargando…' : 'Usar'}
            </button>
          )}
        </div>
      )}

      {!isLink && (
        <>
          <Seg
            value={tab}
            onChange={setTab}
            options={[
              { value: 'youtube', label: <><Icon name="youtube" size={18} /> YouTube</> },
              { value: 'spotify', label: <><Icon name="spotify" size={18} /> Spotify</> },
            ]}
          />
          {tab === 'youtube' ? <YouTubeResults query={query} found={yt} busy={busy} onUse={useYouTube} /> : <SpotifyPanel query={query} onPick={onPick} />}
        </>
      )}

      <div className="divider" />
      <button className="card tap row" onClick={onPaste}>
        <div className="badge-icon" style={{ background: 'rgba(255,181,71,.15)', color: 'var(--amber)' }}>
          <Icon name="edit" />
        </div>
        <div className="grow">
          <div className="title-s">Solo pegar acordes</div>
          <div className="tiny muted">Copia una hoja de acordes de cualquier web y pégala.</div>
        </div>
        <Icon name="next" />
      </button>
    </div>
  );
}

function YouTubeResults({ query, found, busy, onUse }: { query: string; found: Found<YtResult>; busy: boolean; onUse: (id: string, title?: string, channel?: string) => void }) {
  if (!query)
    return <p className="small muted">Escribe el nombre de una canción y pulsa buscar. Se reproduce entera aquí mismo. También puedes pegar un enlace de YouTube, YouTube Music o Spotify.</p>;
  if (found.status === 'loading') return <div className="empty">Buscando…</div>;
  if (found.status === 'unavailable')
    return (
      <div className="col">
        <a className="btn ghost block" href={ytSearchUrl(query + ' lyrics')} target="_blank" rel="noreferrer">
          <Icon name="search" size={18} /> Buscar «{query}» en YouTube
        </a>
        <p className="tiny dim">
          Elige un vídeo, toca <b>Compartir → Copiar enlace</b> y pégalo arriba. (Para buscar sin salir de la app, quien publica Chordplay debe añadir una clave de YouTube en Vercel.)
        </p>
      </div>
    );
  if (found.status === 'error') return <div className="notice warn">{found.msg}</div>;
  if (!found.items.length) return <div className="empty">No hay resultados para «{query}».</div>;
  return (
    <div className="col" style={{ gap: 4 }}>
      {found.items.map((v) => (
        <button key={v.id} className="list-row" onClick={() => onUse(v.id, v.title, v.channel)} disabled={busy}>
          <img src={v.thumb || ytThumb(v.id)} alt="" style={{ width: 104, borderRadius: 10, aspectRatio: '16/9', objectFit: 'cover', flex: 'none' }} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="small" style={{ fontWeight: 700, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {v.title}
            </div>
            <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {v.channel}
            </div>
          </div>
          <Icon name="plus" />
        </button>
      ))}
    </div>
  );
}

function SpotifyPanel({ query, onPick }: { query: string; onPick: OnPick }) {
  const [connected, setConnected] = useState(isSpotifyConnected());
  const [list, setList] = useState<'top' | 'saved' | 'recent'>('top');
  const [tracks, setTracks] = useState<SpotifyTrack[] | null>(null);
  const [err, setErr] = useState('');
  const [setup, setSetup] = useState(false);
  const returnHash = '#/studio/new?src=spotify' + (query ? '&q=' + encodeURIComponent(query) : '');

  useEffect(() => {
    if (!connected) return;
    setTracks(null);
    setErr('');
    const f = query ? () => spotify.search(query) : list === 'top' ? spotify.top : list === 'saved' ? spotify.saved : spotify.recent;
    f()
      .then(setTracks)
      .catch((e: Error) => {
        setErr(e.message);
        if (!isSpotifyConnected()) setConnected(false);
      });
  }, [connected, list, query]);

  const pickTrack = (t: SpotifyTrack) => onPick({ type: 'spotify', uri: t.uri }, { title: t.name, artist: t.artists.map((a) => a.name).join(', '), image: trackImage(t) });

  if (!connected)
    return (
      <div className="col">
        {err && <div className="notice warn">{err}</div>}
        <div className="card">
          <div className="row">
            <div className="badge-icon" style={{ background: 'rgba(30,215,96,.15)', color: '#1ed760' }}>
              <Icon name="spotify" />
            </div>
            <div className="grow">
              <div className="title-s">Conecta tu Spotify</div>
              <div className="tiny muted">Busca en Spotify, ve tus favoritas y, con Premium, escucha la canción entera dentro de Chordplay.</div>
            </div>
          </div>
          {!setup && (
            <button
              className="btn spotify block mt"
              onClick={() => {
                if (!connectSpotify(returnHash)) setSetup(true);
              }}
            >
              <Icon name="spotify" size={18} /> Conectar con Spotify
            </button>
          )}
          {setup && <SpotifySetup returnHash={returnHash} />}
        </div>
        {!setup && (useApp.getState().spotifyClientId || BUILT_IN_CLIENT_ID) && (
          <button className="link-btn" onClick={() => setSetup(true)}>
            Usar mi propia app de Spotify for Developers
          </button>
        )}
      </div>
    );

  return (
    <div className="col">
      {!query && (
        <div className="hscroll">
          {(
            [
              ['top', 'Tus favoritas'],
              ['saved', 'Me gusta'],
              ['recent', 'Recientes'],
            ] as const
          ).map(([k, l]) => (
            <button key={k} className={'chip' + (list === k ? ' on' : '')} onClick={() => setList(k)}>
              {l}
            </button>
          ))}
        </div>
      )}
      {err && <div className="notice warn">{err}</div>}
      {!tracks && !err && <div className="empty">Cargando…</div>}
      <div className="col" style={{ gap: 4 }}>
        {tracks?.map((t) => (
          <button key={t.id} className="list-row" onClick={() => pickTrack(t)}>
            {trackImage(t) ? <img src={trackImage(t)} alt="" width={52} height={52} style={{ borderRadius: 8 }} /> : <Cover title={t.name} colors={['#1ed760', '#5ab8ff']} size={52} radius={8} />}
            <div className="grow" style={{ overflow: 'hidden' }}>
              <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.name}</div>
              <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {t.artists.map((a) => a.name).join(', ')}
              </div>
            </div>
            <Icon name="plus" />
          </button>
        ))}
        {tracks && tracks.length === 0 && <div className="empty">{query ? `No hay resultados para «${query}».` : 'Nada por aquí todavía.'}</div>}
      </div>
      <button
        className="link-btn"
        onClick={() => {
          spotifyLogout();
          setConnected(false);
        }}
      >
        <Icon name="logout" size={16} /> &nbsp;Desconectar Spotify
      </button>
    </div>
  );
}

function SpotifySetup({ returnHash }: { returnHash: string }) {
  const clientId = useApp((s) => s.spotifyClientId);
  const patch = useApp((s) => s.patch);
  const [cid, setCid] = useState(clientId);
  const https = location.protocol === 'https:' || ['127.0.0.1', '[::1]'].includes(location.hostname);
  return (
    <div className="col mt">
      {!https && <div className="notice warn">Spotify solo acepta conexiones desde una dirección HTTPS. Abre Chordplay desde su web publicada.</div>}
      <ol className="small" style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <li>
          Entra en{' '}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
            Spotify for Developers
          </a>{' '}
          con tu cuenta de Spotify y crea una app («Create app»): ponle un nombre y una descripción y acepta los términos. Si te pregunta qué APIs vas a usar, marca <b>Web API</b> y <b>Web Playback SDK</b>.
          <div className="tiny muted mt-s">Spotify exige que la cuenta que crea la app sea Premium.</div>
        </li>
        <li>
          En <b>Redirect URIs</b> añade exactamente:
          <div className="row mt-s" style={{ gap: 8 }}>
            <code className="kbd grow">{redirectUri()}</code>
            <button className="icon-btn" onClick={() => navigator.clipboard?.writeText(redirectUri()).then(() => toast('Copiado'))} aria-label="Copiar dirección">
              <Icon name="copy" size={18} />
            </button>
          </div>
        </li>
        <li>
          En <b>User Management</b> añade el nombre y el correo de cada cuenta de Spotify que vaya a conectarse, también la tuya (máximo 5).
        </li>
        <li>Copia el <b>Client ID</b> de tu app y pégalo aquí:</li>
      </ol>
      <input className="input" placeholder="Client ID" value={cid} onChange={(e) => setCid(e.target.value.trim())} autoComplete="off" aria-label="Client ID de Spotify" />
      <button
        className="btn spotify block"
        disabled={cid.length < 16}
        onClick={() => {
          patch({ spotifyClientId: cid });
          startSpotifyLogin(cid, returnHash).catch((e: Error) => toast(e.message));
        }}
      >
        Conectar con Spotify
      </button>
      <p className="tiny dim">El inicio de sesión ocurre en la web de Spotify. Chordplay solo guarda el permiso en este dispositivo.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface ListenInfo {
  mode: ListenMode;
  offset: number;
  key: KeyGuess | null;
  next: string | null;
}

function StudioBody({ song, update, lookingUp, onChangeSource, onConnectSpotify }: { song: UserSong; update: (p: Partial<UserSong>) => void; lookingUp: boolean; onChangeSource: () => void; onConnectSpotify: () => void }) {
  const { inst, tuning, notation, leftHanded, shapeFor } = useInstrument();
  const [api, setApi] = useState<MediaApi | null>(null);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState<'sync' | 'sheet'>(song.timeline.length || song.source.type !== 'none' ? 'sync' : 'sheet');
  const [detecting, setDetecting] = useState(false);
  const [sevenths, setSevenths] = useState(false);
  const [rate, setRate] = useState(1);
  const [edit, setEdit] = useState<{ index: number } | null>(null);
  const [addAt, setAddAt] = useState<number | null>(null);
  const [pasting, setPasting] = useState(!song.sheet && song.source.type === 'none');
  const [pasteText, setPasteText] = useState('');
  const { status, start, error, active, stop } = useMic();
  const listener = useRef<ChordListener | null>(null);
  const [info, setInfo] = useState<ListenInfo | null>(null);
  const known = useMemo(() => (song.chart ? chartChords(song.chart) : []), [song.chart]);
  const lastPoll = useRef(0);
  const timelineRef = useRef(song.timeline);
  timelineRef.current = song.timeline;

  useFrame((t) => {
    if (!api || t - lastPoll.current < 100) return;
    lastPoll.current = t;
    setNow(api.time());
  }, !!api);

  // Chord transcription: the listening engine follows the recording through the mic.
  useListenFrames(
    detecting && active && !!api,
    listener,
    (f) => {
      const l = listener.current;
      if (!l || !api?.playing()) return;
      const change = l.push(f, api.time());
      if (change) update({ timeline: insertChord(timelineRef.current, change.t, change.chord) });
      const next = { mode: l.mode, offset: l.offset, key: l.key, next: l.predictNext() };
      setInfo((p) => (p && p.mode === next.mode && p.offset === next.offset && p.next === next.next && p.key?.tonic === next.key?.tonic && p.key?.minor === next.key?.minor ? p : next));
    },
    100,
  );

  const timeline = song.timeline;
  const curIdx = findIndexAt(timeline, now);
  const cur = timeline[curIdx];
  const next = timeline[curIdx + 1];
  const toNext = next ? Math.max(0, next.t - now) : 0;
  const segLen = next && cur ? next.t - cur.t : 1;

  const startDetect = async () => {
    // Start the music inside the tap (iOS only allows audio from a user gesture).
    api?.play();
    if (!(await start())) {
      api?.pause();
      return;
    }
    listener.current = new ChordListener({ sevenths, chart: song.chart ? chartSequence(song.chart) : undefined });
    setInfo(null);
    setDetecting(true);
  };

  const stopDetect = () => {
    setDetecting(false);
    update({ timeline: cleanTimeline(timeline) });
    stop();
  };

  const chordsUsed = useMemo(() => [...new Set(timeline.map((t) => t.chord))], [timeline]);
  const [adjusted, setAdjusted] = useState(0);
  const semis = info && info.mode === 'chart' && info.offset !== adjusted ? (info.offset > 6 ? info.offset - 12 : info.offset) : 0;
  const listenText = !info
    ? 'Ajustándome a la grabación…'
    : info.mode === 'checking'
      ? 'Comprobando el tono de la grabación…'
      : info.mode === 'chart'
        ? 'Escucha guiada por los acordes de la canción'
        : known.length
          ? 'Los acordes encontrados no encajan con esta grabación: escucho sin ellos'
          : info.key
            ? `Tonalidad: ${keyName(info.key, notation)}`
            : 'Escucha libre';
  const adjustSheet = () => {
    if (!info) return;
    update({ sheet: transposeSheetText(song.sheet, info.offset), chart: song.chart ? transposeChart(song.chart, info.offset) : undefined });
    setAdjusted(info.offset);
    toast('Hoja ajustada al tono de la grabación');
  };
  const sheetChords = useMemo(() => uniqueChords(parseSheet(song.sheet).lines), [song.sheet]);

  return (
    <div className="col" style={{ gap: 14 }}>
      {song.source.type === 'youtube' && <YouTubeMedia videoId={song.source.videoId} onReady={setApi} onTitle={(t, a) => !song.title && update(splitVideoTitle(t, a))} />}
      {song.source.type === 'spotify' && <SpotifyAutoMedia uri={song.source.uri} title={song.title} artist={song.artist} image={song.image} onReady={setApi} onConnect={onConnectSpotify} />}

      <div className="grid-2">
        <div className="field">
          <label htmlFor="st">Título</label>
          <input id="st" className="input" value={song.title} onChange={(e) => update({ title: e.target.value })} placeholder="Título" />
        </div>
        <div className="field">
          <label htmlFor="sa">Artista</label>
          <input id="sa" className="input" value={song.artist} onChange={(e) => update({ artist: e.target.value })} placeholder="Artista" />
        </div>
      </div>
      <div className="row wrap gap-s">
        <button className="chip" onClick={onChangeSource}>
          <Icon name={song.source.type === 'spotify' ? 'spotify' : song.source.type === 'youtube' ? 'youtube' : 'link'} size={16} /> {song.source.type === 'none' ? 'Añadir audio o vídeo' : 'Cambiar fuente'}
        </button>
        {api?.setRate && (
          <span className="row gap-s">
            {[0.5, 0.75, 1].map((r) => (
              <button
                key={r}
                className={'chip' + (rate === r ? ' on' : '')}
                onClick={() => {
                  setRate(r);
                  api.setRate?.(r);
                }}
              >
                <Icon name="turtle" size={14} /> {r}x
              </button>
            ))}
          </span>
        )}
      </div>

      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'sync', label: 'Acordes sincronizados' },
          { value: 'sheet', label: 'Hoja de acordes' },
        ]}
      />

      {tab === 'sync' && (
        <>
          {song.source.type === 'none' ? (
            <div className="notice">
              <Icon name="info" size={18} />
              <span>Añade un vídeo de YouTube o una canción de Spotify para sincronizar los acordes con la música.</span>
            </div>
          ) : (
            <>
              {/* Now playing chord */}
              <div className="card pad-l" style={{ background: 'linear-gradient(160deg,#2c2352,#1d1838)' }}>
                <div className="row" style={{ alignItems: 'center', gap: 16 }}>
                  <div style={{ width: 120, flex: 'none' }}>
                    {cur && shapeFor(cur.chord) ? <ChordDiagram shape={shapeFor(cur.chord)} tuning={tuning} leftHanded={leftHanded} rootPc={parseChord(cur.chord)?.root} compact /> : <div className="empty tiny">—</div>}
                  </div>
                  <div className="grow">
                    <div className="tiny muted">{fmt(now)} · ahora</div>
                    <div key={cur?.chord + String(curIdx)} className="pop" style={{ fontSize: 54, fontWeight: 850, lineHeight: 1 }}>
                      {cur ? displayChord(cur.chord, notation) : '—'}
                    </div>
                    {!next && detecting && info?.next && (
                      <div className="small muted mt-s">
                        Suele venir: <b style={{ color: 'var(--text)' }}>{displayChord(info.next, notation)}</b>
                      </div>
                    )}
                    {next && (
                      <>
                        <div className="small muted mt-s">
                          Siguiente: <b style={{ color: 'var(--text)' }}>{displayChord(next.chord, notation)}</b> en {toNext.toFixed(1)} s
                        </div>
                        <div className="bar mint mt-s" style={{ height: 6 }}>
                          <i style={{ width: `${Math.min(100, (1 - toNext / Math.max(0.1, segLen)) * 100)}%`, transition: 'none' }} />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Detect */}
              {!detecting && !active ? (
                <div className="card">
                  <div className="row">
                    <div className="badge-icon" style={{ background: 'rgba(46,230,166,.15)', color: 'var(--mint)' }}>
                      <Icon name="sparkles" />
                    </div>
                    <div className="grow">
                      <div className="title-s">
                        Sacar acordes escuchando <span className="tag">beta</span>
                      </div>
                      <div className="tiny muted">Funciona bien con una guitarra o un ukelele solos. Con voz, batería y otros instrumentos se equivoca a menudo: para aprender, mejor las canciones del cancionero.</div>
                    </div>
                  </div>
                  {known.length > 0 ? (
                    <div className="notice mt">
                      <Icon name="sparkles" size={18} />
                      <span>
                        <b>Escucha guiada:</b> ya conozco los acordes de esta canción ({known.slice(0, 6).map((c) => displayChord(c, notation)).join(' · ')}
                        {known.length > 6 ? '…' : ''}). El micro los reconocerá mejor y antes.
                      </span>
                    </div>
                  ) : (
                    <label className="row between mt small" style={{ fontWeight: 700 }}>
                      Detectar también séptimas (7, m7)
                      <Switch on={sevenths} onChange={setSevenths} label="Detectar séptimas" />
                    </label>
                  )}
                  {lookingUp && <p className="tiny dim mt-s">Buscando los acordes de la canción…</p>}
                  {status === 'denied' || status === 'error' || status === 'unsupported' ? (
                    <MicPrompt status={status} error={error} onStart={startDetect} compact />
                  ) : (
                    <button className="btn mint block mt" onClick={startDetect} disabled={!api}>
                      <Icon name="mic" size={18} /> {timeline.length ? 'Seguir detectando' : 'Detectar acordes'}
                    </button>
                  )}
                  <p className="tiny dim mt-s">Funciona mejor con el volumen alto o reproduciendo en otro altavoz. En iPhone, el sonido puede bajar mientras el micro está activo.</p>
                </div>
              ) : (
                <div className="card row" style={{ borderColor: 'var(--mint)' }}>
                  <div className="badge-icon pulse" style={{ background: 'rgba(46,230,166,.15)', color: 'var(--mint)' }}>
                    <Icon name="mic" />
                  </div>
                  <div className="grow">
                    <div className="title-s">{detecting ? 'Escuchando la canción…' : 'Micrófono listo'}</div>
                    <div className="tiny muted">{detecting ? `${timeline.length} cambios de acorde anotados · ${listenText}` : 'Pulsa detectar para empezar'}</div>
                  </div>
                  {detecting ? (
                    <button className="btn small" onClick={stopDetect}>
                      Parar
                    </button>
                  ) : (
                    <button className="btn mint small" onClick={startDetect}>
                      Detectar
                    </button>
                  )}
                </div>
              )}

              {semis !== 0 && (
                <div className="notice">
                  <Icon name="info" size={18} />
                  <div className="grow">
                    La grabación suena {Math.abs(semis)} {Math.abs(semis) === 1 ? 'semitono' : 'semitonos'} más {semis > 0 ? 'aguda' : 'grave'} que los acordes encontrados
                    {semis > 0 && semis <= 7 ? `: pon la cejilla en el traste ${semis} y toca las posturas de la hoja, o ajusta la hoja al tono real.` : '. Puedes ajustar la hoja al tono real.'}
                    {song.sheet && (
                      <div className="mt-s">
                        <button className="chip" onClick={adjustSheet}>
                          Ajustar la hoja ({semis > 0 ? '+' : ''}
                          {semis})
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Timeline */}
              <div className="row between">
                <div className="title-s">Línea de tiempo</div>
                <div className="row gap-s">
                  <button className="chip" onClick={() => setAddAt(now)} disabled={!api}>
                    <Icon name="plus" size={14} /> Aquí
                  </button>
                  {timeline.length > 0 && (
                    <button className="chip" onClick={() => update({ timeline: [] })}>
                      <Icon name="trash" size={14} /> Borrar
                    </button>
                  )}
                </div>
              </div>
              {timeline.length === 0 ? (
                <div className="empty small">Aún no hay acordes. Detéctalos o añádelos a mano en el momento que suenan.</div>
              ) : (
                <div className="row wrap" style={{ gap: 8 }}>
                  {timeline.map((c, i) => (
                    <button
                      key={i + c.chord + c.t}
                      className="chip"
                      onClick={() => api?.seek(c.t)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setEdit({ index: i });
                      }}
                      style={{ height: 44, padding: '0 10px 0 12px', background: i === curIdx ? 'var(--mint)' : undefined, color: i === curIdx ? '#06261c' : undefined, borderColor: i === curIdx ? 'var(--mint)' : undefined }}
                    >
                      <span style={{ fontSize: 16, fontWeight: 850 }}>{displayChord(c.chord, notation)}</span>
                      <span className="tiny" style={{ opacity: 0.7 }}>
                        {fmt(c.t)}
                      </span>
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Editar ${c.chord}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setEdit({ index: i });
                        }}
                        style={{ display: 'grid', placeItems: 'center', width: 24, height: 24, opacity: 0.7 }}
                      >
                        <Icon name="edit" size={14} />
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {chordsUsed.length > 0 && (
                <>
                  <div className="title-s mt">Acordes de la canción</div>
                  <div className="hscroll">
                    {chordsUsed.map((c) => (
                      <div key={c} className="chord-card" style={{ width: 92 }}>
                        <div style={{ fontWeight: 800 }}>{displayChord(c, notation)}</div>
                        {shapeFor(c) && <ChordDiagram shape={shapeFor(c)} tuning={tuning} leftHanded={leftHanded} compact showFingers={false} />}
                      </div>
                    ))}
                  </div>
                  {!song.sheet && (
                    <button className="link-btn" onClick={() => update({ sheet: timelineToSheet(timeline.map((t) => t.chord)) })}>
                      <Icon name="list" size={16} /> &nbsp;Crear hoja de acordes con estos acordes
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}

      {tab === 'sheet' && (
        <>
          {pasting || !song.sheet ? (
            <div className="col">
              <div className="field">
                <label htmlFor="paste">Pega la letra con acordes</label>
                <textarea
                  id="paste"
                  className="input"
                  value={pasteText || song.sheet}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    setPasting(true); // a sheet found in the background must not replace what is being typed
                  }} placeholder={'Am        C\nHola, esta es mi canción\nG         F\ncon los acordes encima'} />
              </div>
              <p className="tiny dim">Acepta acordes encima de la letra (como en la mayoría de webs) o el formato [Am]letra. Las secciones como «Estribillo:» se detectan solas.</p>
              <div className="row">
                <button
                  className="btn grow"
                  disabled={!(pasteText || song.sheet).trim()}
                  onClick={() => {
                    update({ sheet: toChordPro(pasteText || song.sheet) });
                    setPasteText('');
                    setPasting(false);
                  }}
                >
                  Convertir y guardar
                </button>
                <a className="btn ghost" href={`https://www.google.com/search?q=${encodeURIComponent((song.title + ' ' + song.artist + ' acordes').trim())}`} target="_blank" rel="noreferrer" aria-label="Buscar acordes en la web">
                  <Icon name="search" size={18} />
                </a>
              </div>
            </div>
          ) : (
            <>
              <div className="row between">
                <span className="tiny muted">{sheetChords.map((c) => displayChord(c, notation)).join(' · ')}</span>
                <button
                  className="chip"
                  onClick={() => {
                    setPasteText(song.sheet);
                    setPasting(true);
                  }}
                >
                  <Icon name="edit" size={14} /> Editar
                </button>
              </div>
              <SongPlayer key={song.sheet + inst} sheetText={song.sheet} title={song.title} artist={song.artist} bpm={song.bpm} compactHeader />
              {song.chart && (
                <p className="tiny dim">
                  Acordes encontrados en{' '}
                  <a href={CHART_CREDIT.url} target="_blank" rel="noreferrer">
                    {CHART_CREDIT.name}
                  </a>{' '}
                  ({CHART_CREDIT.license}), sin letra. Pueden tener algún fallo: edítalos si algo no cuadra.
                </p>
              )}
            </>
          )}
        </>
      )}

      <ChordPicker
        open={!!edit || addAt !== null}
        initial={edit ? timeline[edit.index]?.chord : cur?.chord}
        onClose={() => {
          setEdit(null);
          setAddAt(null);
        }}
        onDelete={
          edit
            ? () => {
                update({ timeline: timeline.filter((_, i) => i !== edit.index) });
                setEdit(null);
              }
            : undefined
        }
        onPick={(c) => {
          if (edit) update({ timeline: timeline.map((x, i) => (i === edit.index ? { ...x, chord: c } : x)) });
          else if (addAt !== null) update({ timeline: insertChord(timeline, addAt, c, true) });
          setEdit(null);
          setAddAt(null);
        }}
      />
    </div>
  );
}

function findIndexAt(tl: TimedChord[], t: number): number {
  let lo = -1;
  for (let i = 0; i < tl.length; i++) {
    if (tl[i].t <= t + 0.05) lo = i;
    else break;
  }
  return lo;
}

function insertChord(tl: TimedChord[], t: number, chord: string, manual = false): TimedChord[] {
  // Drop entries the new one overrides (re-detection after seeking back).
  const kept = tl.filter((x) => !(x.t >= t - (manual ? 0.05 : 0.3) && x.t < t + (manual ? 0.05 : 0.9)));
  const out = [...kept, { t, chord }].sort((a, b) => a.t - b.t);
  return dedupe(out);
}

function dedupe(tl: TimedChord[]): TimedChord[] {
  return tl.filter((x, i) => i === 0 || x.chord !== tl[i - 1].chord);
}

/** Removes blips shorter than 0.6 s and merges repeats. */
function cleanTimeline(tl: TimedChord[]): TimedChord[] {
  const out = tl.filter((x, i) => {
    const nxt = tl[i + 1];
    return !nxt || nxt.t - x.t >= 0.6;
  });
  return dedupe(out);
}

export function ChordPicker({ open, initial, onPick, onClose, onDelete }: { open: boolean; initial?: string; onPick: (c: string) => void; onClose: () => void; onDelete?: () => void }) {
  const notation = useApp((s) => s.notation);
  const init = initial ? parseChord(initial) : null;
  const [root, setRoot] = useState(init?.root ?? 0);
  const [q, setQ] = useState(init?.quality.id ?? '');
  useEffect(() => {
    if (open && init) {
      setRoot(init.root);
      setQ(init.quality.id);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const symbol = chordSymbol(root, q, undefined, root === 3 || root === 10);
  return (
    <Sheet open={open} onClose={onClose} label="Elegir acorde">
      <div className="row between mb">
        <div className="title-m">Elige el acorde</div>
        <div style={{ fontSize: 32, fontWeight: 850 }}>{displayChord(symbol, notation)}</div>
      </div>
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(6, minmax(0,1fr))', gap: 6 }}>
        {Array.from({ length: 12 }, (_, r) => (
          <button key={r} className={'chip' + (r === root ? ' on' : '')} style={{ justifyContent: 'center', height: 40 }} onClick={() => setRoot(r)}>
            {displayChord(chordSymbol(r, '', undefined, r === 3 || r === 10), notation)}
          </button>
        ))}
      </div>
      <div className="row wrap gap-s mt">
        {QUALITIES.slice(0, 10).map((qq) => (
          <button key={qq.id} className={'chip' + (qq.id === q ? ' on' : '')} onClick={() => setQ(qq.id)}>
            {qq.id || 'mayor'}
          </button>
        ))}
      </div>
      <div className="row mt-l">
        {onDelete && (
          <button className="btn ghost" onClick={onDelete} aria-label="Eliminar">
            <Icon name="trash" size={18} />
          </button>
        )}
        <button className="btn grow" onClick={() => onPick(symbol)}>
          Usar {displayChord(symbol, notation)}
        </button>
      </div>
    </Sheet>
  );
}
