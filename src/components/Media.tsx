// Embedded players with a common control API (time, play/pause, seek, rate).
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import { Cover } from './ui';
import { loadYouTubeApi, type YTPlayer } from '../lib/youtube';
import { accessToken, canStreamSpotify, isSpotifyConnected, loadSpotifyEmbedApi, loadWebPlaybackSdk, playOnDevice, type SpotifyController, type WebPlaybackPlayer } from '../lib/spotify';

export interface MediaApi {
  kind: 'youtube' | 'spotify';
  time(): number;
  playing(): boolean;
  play(): void;
  pause(): void;
  seek(t: number): void;
  setRate?(r: number): void;
  duration(): number;
}

export function YouTubeMedia({ videoId, onReady, onTitle }: { videoId: string; onReady: (api: MediaApi) => void; onTitle?: (title: string, author: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let player: YTPlayer | null = null;
    let playing = false;
    let cancelled = false;
    const el = document.createElement('div');
    host.current?.appendChild(el);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(el, {
          videoId,
          host: 'https://www.youtube-nocookie.com',
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: (e) => {
              const p = e.target;
              const d = p.getVideoData?.();
              if (d?.title) onTitle?.(d.title, d.author);
              onReady({
                kind: 'youtube',
                time: () => p.getCurrentTime?.() ?? 0,
                playing: () => playing,
                play: () => p.playVideo(),
                pause: () => p.pauseVideo(),
                seek: (t) => p.seekTo(Math.max(0, t), true),
                setRate: (r) => p.setPlaybackRate(r),
                duration: () => p.getDuration?.() ?? 0,
              });
            },
            onStateChange: (e) => {
              playing = e.data === 1;
            },
            onError: (e) => {
              setError(e.data === 101 || e.data === 150 ? 'El propietario de este vídeo no permite reproducirlo fuera de YouTube. Prueba con otro vídeo (por ejemplo una versión con letra).' : 'No se pudo cargar el vídeo.');
            },
          },
        });
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
      try {
        player?.destroy();
      } catch {
        /* already gone */
      }
      el.remove();
    };
  }, [videoId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="video" ref={host} />
      {error && <div className="notice warn mt-s">{error}</div>}
    </div>
  );
}

export function SpotifyMedia({ uri, onReady }: { uri: string; onReady: (api: MediaApi) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let ctrl: SpotifyController | null = null;
    let cancelled = false;
    const el = document.createElement('div');
    host.current?.appendChild(el);
    const state = { position: 0, duration: 0, paused: true, at: performance.now() };
    loadSpotifyEmbedApi()
      .then((IFrameAPI) => {
        if (cancelled) return;
        IFrameAPI.createController(el, { uri, width: '100%', height: 152, theme: 'dark' }, (c) => {
          ctrl = c;
          c.addListener('playback_update', (e) => {
            state.position = e.data.position / 1000;
            state.duration = e.data.duration / 1000;
            state.paused = e.data.isPaused;
            state.at = performance.now();
          });
          onReady({
            kind: 'spotify',
            time: () => state.position + (state.paused ? 0 : (performance.now() - state.at) / 1000),
            playing: () => !state.paused,
            play: () => (state.position > 0 ? c.resume() : c.play()),
            pause: () => c.pause(),
            seek: (t) => c.seek(Math.max(0, t)),
            duration: () => state.duration,
          });
        });
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
      try {
        ctrl?.destroy();
      } catch {
        /* ignore */
      }
      el.remove();
    };
  }, [uri]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div ref={host} style={{ borderRadius: 14, overflow: 'hidden', minHeight: 152, background: '#000' }} />
      {error && <div className="notice warn mt-s">{error}</div>}
      <p className="tiny dim mt-s">Si no has iniciado sesión en Spotify en este navegador, solo sonará un fragmento de 30 s.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Full Spotify playback inside Chordplay (Web Playback SDK). Chordplay shows up
// as a Spotify Connect device; needs a Premium account. Falls back to the embed.

type FallbackReason = 'connect' | 'reconnect' | 'premium' | 'unsupported' | 'error';

const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function SpotifyFullMedia({ uri, title, artist, image, onReady, onFallback }: { uri: string; title: string; artist: string; image?: string; onReady: (api: MediaApi) => void; onFallback: (r: FallbackReason) => void }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'starting'>('loading');
  const [ui, setUi] = useState({ pos: 0, dur: 0, paused: true });
  const [error, setError] = useState('');
  const r = useRef({ player: null as WebPlaybackPlayer | null, device: '', started: false, start: () => undefined as void, st: { position: 0, duration: 0, paused: true, at: performance.now() } });
  const fallback = useRef(onFallback);
  fallback.current = onFallback;

  useEffect(() => {
    let cancelled = false;
    const ref = r.current;
    ref.device = '';
    ref.started = false;
    ref.st = { position: 0, duration: 0, paused: true, at: performance.now() };
    let player: WebPlaybackPlayer | null = null;
    const give = (why: FallbackReason) => !cancelled && fallback.current(why);
    const timer = window.setTimeout(() => !ref.device && give('error'), 15000);

    const time = () => ref.st.position + (ref.st.paused ? 0 : (performance.now() - ref.st.at) / 1000);
    // First play: must run inside the tap, because iOS only lets audio start from a user gesture.
    ref.start = () => {
      const p = ref.player;
      if (!p || !ref.device || ref.started) return;
      p.activateElement().catch(() => undefined);
      ref.started = true;
      setPhase('starting');
      setError('');
      playOnDevice(ref.device, uri, ref.st.position * 1000)
        .catch((e: Error) => {
          ref.started = false;
          setError(e.message);
        })
        .finally(() => setPhase('ready'));
    };
    const api: MediaApi = {
      kind: 'spotify',
      time,
      playing: () => !ref.st.paused,
      play: () => (ref.started ? ref.player?.resume() : ref.start()),
      pause: () => {
        ref.player?.pause();
      },
      seek: (t) => {
        const s = Math.max(0, t);
        ref.st = { ...ref.st, position: s, at: performance.now() };
        setUi((u) => ({ ...u, pos: s }));
        if (ref.started) ref.player?.seek(Math.round(s * 1000));
      },
      duration: () => ref.st.duration,
    };

    loadWebPlaybackSdk()
      .then((Sp) => {
        if (cancelled) return;
        player = new Sp.Player({
          name: 'Chordplay',
          volume: 0.9,
          getOAuthToken: (cb) => {
            accessToken()
              .then((t) => (t ? cb(t) : give('reconnect')))
              .catch(() => give('reconnect'));
          },
        });
        ref.player = player;
        player.addListener('ready', ({ device_id }) => {
          if (cancelled) return;
          ref.device = device_id;
          window.clearTimeout(timer);
          setPhase('ready');
          onReady(api);
        });
        player.addListener('not_ready', () => {
          ref.device = '';
        });
        player.addListener('account_error', () => give('premium'));
        player.addListener('initialization_error', () => give('unsupported'));
        player.addListener('authentication_error', () => give('reconnect'));
        player.addListener('playback_error', (e) => setError('Spotify: ' + e.message));
        player.addListener('player_state_changed', (s) => {
          if (!s) return;
          ref.st = { position: s.position / 1000, duration: s.duration / 1000, paused: s.paused, at: performance.now() };
          setUi({ pos: ref.st.position, dur: ref.st.duration, paused: s.paused });
        });
        player.connect().then((ok) => !ok && give('unsupported'));
      })
      .catch(() => give('error'));

    // Smooth progress bar while playing.
    const tick = window.setInterval(() => {
      if (!ref.st.paused) setUi((u) => ({ ...u, pos: time() }));
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearInterval(tick);
      try {
        player?.pause();
      } catch {
        /* ignore */
      }
      player?.disconnect();
      ref.player = null;
    };
  }, [uri]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = r.current;
  const toggle = () => {
    if (!p.started) p.start();
    else if (ui.paused) p.player?.resume();
    else p.player?.pause();
  };

  return (
    <div className="card" style={{ background: 'linear-gradient(150deg,#16352a,#1d1838)', padding: 14 }}>
      <div className="row" style={{ gap: 12 }}>
        <Cover title={title || 'Spotify'} colors={['#1ed760', '#5ab8ff']} size={64} radius={12} image={image} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="title-s" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {title || 'Canción de Spotify'}
          </div>
          <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {artist}
          </div>
          <div className="tiny mt-s row gap-s" style={{ color: '#1ed760', fontWeight: 700 }}>
            <Icon name="spotify" size={14} /> {phase === 'loading' ? 'Conectando con Spotify…' : 'Canción completa en Chordplay'}
          </div>
        </div>
        <button className="icon-btn big" style={{ width: 56, height: 56, background: '#1ed760', color: '#062b14', border: 0 }} onClick={toggle} disabled={phase !== 'ready'} aria-label={ui.paused ? 'Reproducir' : 'Pausa'}>
          <Icon name={phase === 'starting' ? 'timer' : ui.paused ? 'play' : 'pause'} size={26} />
        </button>
      </div>
      <div className="row mt-s" style={{ gap: 8 }}>
        <span className="tiny muted" style={{ minWidth: 34 }}>
          {fmtTime(ui.pos)}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(1, ui.dur)}
          step={0.5}
          value={Math.min(ui.pos, ui.dur || ui.pos)}
          onChange={(e) => {
            const t = Number(e.target.value);
            p.st = { ...p.st, position: t, at: performance.now() };
            setUi((u) => ({ ...u, pos: t }));
            if (p.started) p.player?.seek(Math.round(t * 1000));
          }}
          aria-label="Posición"
          style={{ flex: 1, minWidth: 0, accentColor: '#1ed760' }}
          disabled={!p.started}
        />
        <span className="tiny muted" style={{ minWidth: 34, textAlign: 'right' }}>
          {ui.dur ? fmtTime(ui.dur) : '--:--'}
        </span>
      </div>
      {error && <div className="notice warn mt-s">{error}</div>}
    </div>
  );
}

const FALLBACK_TEXT: Record<FallbackReason, string> = {
  connect: 'Conecta tu cuenta de Spotify Premium para escuchar la canción completa dentro de Chordplay.',
  reconnect: 'Vuelve a conectar Spotify para escuchar la canción completa dentro de Chordplay.',
  premium: 'Tu cuenta de Spotify no es Premium, así que suena el reproductor de vista previa.',
  unsupported: 'Este navegador no permite el reproductor completo de Spotify. Suena el de vista previa.',
  error: 'No se pudo iniciar el reproductor completo de Spotify. Suena el de vista previa.',
};

/** Full player when possible, otherwise the embed with an explanation. */
export function SpotifyAutoMedia({ uri, title, artist, image, onReady, onConnect }: { uri: string; title: string; artist: string; image?: string; onReady: (api: MediaApi) => void; onConnect?: () => void }) {
  const initial: 'full' | FallbackReason = !isSpotifyConnected() ? 'connect' : canStreamSpotify() ? 'full' : 'reconnect';
  const [mode, setMode] = useState<'full' | FallbackReason>(initial);
  if (mode === 'full') return <SpotifyFullMedia uri={uri} title={title} artist={artist} image={image} onReady={onReady} onFallback={setMode} />;
  return (
    <div>
      <SpotifyMedia uri={uri} onReady={onReady} />
      <div className="notice mt-s row" style={{ gap: 10, alignItems: 'center' }}>
        <span className="grow small">{FALLBACK_TEXT[mode]}</span>
        {(mode === 'connect' || mode === 'reconnect') && onConnect && (
          <button className="btn spotify small" onClick={onConnect}>
            Conectar
          </button>
        )}
        {mode === 'error' && (
          <button className="btn ghost small" onClick={() => setMode('full')}>
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}
