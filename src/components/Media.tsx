// Embedded players with a common control API (time, play/pause, seek, rate).
import { useEffect, useRef, useState } from 'react';
import { loadYouTubeApi, type YTPlayer } from '../lib/youtube';
import { loadSpotifyEmbedApi, type SpotifyController } from '../lib/spotify';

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
