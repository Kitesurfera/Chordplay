// YouTube helpers: link parsing and the IFrame Player API loader.

export interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  getVideoData(): { title: string; author: string; video_id: string };
  destroy(): void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement | string,
    opts: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      host?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayer }) => void;
        onStateChange?: (e: { data: number; target: YTPlayer }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number; BUFFERING: number };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(s.startsWith('http') ? s : 'https://' + s);
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
    if (host === 'youtu.be') return u.pathname.slice(1, 12) || null;
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const m = /\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/.exec(u.pathname);
      if (m) return m[1];
    }
  } catch {
    /* not a URL */
  }
  return null;
}

export const ytThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const ytSearchUrl = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
export const ytWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

let ytPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT) resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      ytPromise = null;
      reject(new Error('No se pudo cargar YouTube. ¿Hay conexión?'));
    };
    document.head.appendChild(s);
  });
  return ytPromise;
}

/** Title + channel without an API key (oEmbed via noembed, which allows CORS). */
export async function fetchYouTubeInfo(id: string): Promise<{ title: string; author: string } | null> {
  try {
    const r = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(ytWatchUrl(id))}`);
    if (!r.ok) return null;
    const j = await r.json();
    if (!j.title) return null;
    return { title: j.title, author: j.author_name ?? '' };
  } catch {
    return null;
  }
}

/** Splits "Artist - Title (Official Video)" into parts. */
export function splitVideoTitle(raw: string, channel = ''): { title: string; artist: string } {
  const clean = raw
    .replace(/\s*[([](official|oficial|lyric|lyrics|letra|video|vídeo|audio|hd|4k|remaster)[^)\]]*[)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = /^(.+?)\s+[-–—|]\s+(.+)$/.exec(clean);
  if (m) return { artist: m[1].trim(), title: m[2].trim() };
  return { title: clean, artist: channel.replace(/\s*-\s*Topic$/, '').replace(/VEVO$/i, '') };
}
