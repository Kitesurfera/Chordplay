// Spotify: Authorization Code with PKCE (no backend needed), Web API calls
// and the Embed IFrame API for playback with position updates.

const TOKEN_KEY = 'chordplay-spotify-token';
const VERIFIER_KEY = 'chordplay-spotify-verifier';
const STATE_KEY = 'chordplay-spotify-state';
const CLIENT_KEY = 'chordplay-spotify-client';
const SCOPES = [
  'user-top-read',
  'user-library-read',
  'user-read-recently-played',
  'playlist-read-private',
  // Full playback inside Chordplay (Web Playback SDK, Premium accounts).
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
];

/** Client ID set once by whoever deploys Chordplay (Vercel env var), so users only tap "Conectar". */
export const BUILT_IN_CLIENT_ID: string = (import.meta.env.VITE_SPOTIFY_CLIENT_ID ?? '').trim();

export interface SpotifyTrack {
  id: string;
  uri: string;
  name: string;
  artists: { name: string }[];
  album: { name: string; images: { url: string; width: number }[] };
  duration_ms: number;
}

interface Token {
  access: string;
  refresh: string;
  expiresAt: number;
  scope?: string;
}

export function redirectUri(): string {
  return location.origin + location.pathname;
}

export function parseSpotifyLink(input: string): { kind: 'track' | 'album' | 'playlist'; id: string; uri: string } | null {
  const s = input.trim();
  let m = /^spotify:(track|album|playlist):([A-Za-z0-9]{22})$/.exec(s);
  if (!m) m = /open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist)\/([A-Za-z0-9]{22})/.exec(s);
  if (!m) return null;
  const kind = m[1] as 'track' | 'album' | 'playlist';
  return { kind, id: m[2], uri: `spotify:${kind}:${m[2]}` };
}

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  arr.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(len = 64): string {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return b64url(arr).slice(0, len);
}

export async function startSpotifyLogin(clientId: string, returnHash: string) {
  if (!crypto?.subtle) throw new Error('Spotify necesita abrir la app con HTTPS.');
  const verifier = randomString(64);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = randomString(16);
  localStorage.setItem(VERIFIER_KEY, verifier);
  localStorage.setItem(STATE_KEY, state + '|' + returnHash);
  localStorage.setItem(CLIENT_KEY, clientId);
  const p = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SCOPES.join(' '),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    redirect_uri: redirectUri(),
    state,
  });
  location.assign('https://accounts.spotify.com/authorize?' + p.toString());
}

/** Call once at startup. Returns the hash to go back to, or null if not a Spotify redirect. */
export async function handleSpotifyRedirect(): Promise<{ ok: boolean; hash: string; error?: string } | null> {
  const q = new URLSearchParams(location.search);
  const code = q.get('code');
  const state = q.get('state');
  const err = q.get('error');
  if (!code && !err) return null;
  const [savedState, hash = '#/songs'] = (localStorage.getItem(STATE_KEY) ?? '').split('|');
  history.replaceState(null, '', location.pathname + hash);
  if (err) return { ok: false, hash, error: err === 'access_denied' ? 'Has cancelado la conexión con Spotify.' : err };
  if (!state || state !== savedState) return { ok: false, hash, error: 'La respuesta de Spotify no coincide. Vuelve a intentarlo.' };
  const verifier = localStorage.getItem(VERIFIER_KEY) ?? '';
  const clientId = localStorage.getItem(CLIENT_KEY) ?? '';
  try {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code!,
        redirect_uri: redirectUri(),
        client_id: clientId,
        code_verifier: verifier,
      }),
    });
    const j = await r.json();
    if (!r.ok) return { ok: false, hash, error: j.error_description || 'Spotify rechazó el inicio de sesión.' };
    saveToken(j);
    return { ok: true, hash };
  } catch {
    return { ok: false, hash, error: 'No se pudo contactar con Spotify.' };
  } finally {
    localStorage.removeItem(VERIFIER_KEY);
    localStorage.removeItem(STATE_KEY);
  }
}

function saveToken(j: { access_token: string; refresh_token?: string; expires_in: number; scope?: string }) {
  const prev = readToken();
  const t: Token = {
    access: j.access_token,
    refresh: j.refresh_token ?? prev?.refresh ?? '',
    expiresAt: Date.now() + (j.expires_in - 60) * 1000,
    scope: j.scope ?? prev?.scope ?? '',
  };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
}

function readToken(): Token | null {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function isSpotifyConnected(): boolean {
  return !!readToken();
}

export function spotifyLogout() {
  localStorage.removeItem(TOKEN_KEY);
}

/** True when the saved login allows playing full songs inside Chordplay. */
export function canStreamSpotify(): boolean {
  return (readToken()?.scope ?? '').split(' ').includes('streaming');
}

export async function accessToken(): Promise<string | null> {
  const t = readToken();
  if (!t) return null;
  if (Date.now() < t.expiresAt) return t.access;
  const clientId = localStorage.getItem(CLIENT_KEY) ?? '';
  if (!t.refresh || !clientId) {
    spotifyLogout();
    return null;
  }
  let r: Response;
  try {
    r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: clientId }),
    });
  } catch {
    throw new Error('No se pudo contactar con Spotify. ¿Hay conexión?');
  }
  if (!r.ok) {
    // Spotify refresh tokens expire 6 months after login (400 invalid_grant): sign in again.
    spotifyLogout();
    throw new Error('Tu sesión de Spotify ha caducado (dura 6 meses). Vuelve a conectar.');
  }
  saveToken(await r.json());
  return readToken()?.access ?? null;
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const tok = await accessToken();
  if (!tok) throw new Error('Conecta tu cuenta de Spotify.');
  const r = await fetch('https://api.spotify.com/v1' + path, {
    method,
    headers: { Authorization: 'Bearer ' + tok, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    spotifyLogout();
    throw new Error('La sesión de Spotify ha caducado. Vuelve a conectar.');
  }
  if (r.status === 403) throw new Error('Spotify no permite este acceso. Revisa que tu cuenta esté añadida como usuaria en tu app de Spotify for Developers.');
  if (r.status === 429) {
    const j = await r.json().catch(() => null);
    throw new Error(j?.error?.reason === 'QUOTA_EXCEEDED' ? 'Tu app de Spotify ha llegado a su cupo de uso. Prueba más tarde.' : 'Demasiadas peticiones a Spotify. Espera un momento.');
  }
  return r;
}

async function api<T>(path: string): Promise<T> {
  const r = await request('GET', path);
  if (!r.ok) throw new Error('Error de Spotify (' + r.status + ').');
  return r.json();
}

/** Starts a track on a Spotify Connect device (our in-page player). Retries once while the device registers. */
export async function playOnDevice(deviceId: string, uri: string, positionMs = 0): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await request('PUT', '/me/player/play?device_id=' + encodeURIComponent(deviceId), { uris: [uri], position_ms: Math.max(0, Math.round(positionMs)) });
    if (r.ok) return;
    if (r.status === 404 && attempt < 2) {
      await new Promise((ok) => setTimeout(ok, 800));
      continue;
    }
    throw new Error(r.status === 404 ? 'Spotify no encuentra el reproductor de Chordplay. Vuelve a intentarlo.' : 'Spotify no pudo empezar la canción (' + r.status + ').');
  }
}

export const spotify = {
  me: () => api<{ display_name: string; images?: { url: string }[] }>('/me'),
  top: () => api<{ items: SpotifyTrack[] }>('/me/top/tracks?limit=20&time_range=medium_term').then((r) => r.items),
  saved: () => api<{ items: { track: SpotifyTrack }[] }>('/me/tracks?limit=20').then((r) => r.items.map((i) => i.track)),
  recent: () =>
    api<{ items: { track: SpotifyTrack }[] }>('/me/player/recently-played?limit=20').then((r) => {
      const seen = new Set<string>();
      return r.items.map((i) => i.track).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
    }),
  search: (q: string) => api<{ tracks: { items: SpotifyTrack[] } }>('/search?type=track&limit=10&q=' + encodeURIComponent(q)).then((r) => r.tracks.items),
};

export const trackImage = (t: SpotifyTrack) => t.album.images.slice().sort((a, b) => a.width - b.width).find((i) => i.width >= 200)?.url ?? t.album.images[0]?.url;

// ---------------------------------------------------------------------------
// Embed IFrame API

export interface SpotifyController {
  loadUri(uri: string): void;
  play(): void;
  togglePlay(): void;
  pause(): void;
  resume(): void;
  seek(seconds: number): void;
  destroy(): void;
  addListener(ev: 'playback_update', cb: (e: { data: { position: number; duration: number; isPaused: boolean } }) => void): void;
  addListener(ev: 'ready', cb: () => void): void;
}

interface SpotifyIFrameAPI {
  createController(el: HTMLElement, opts: { uri: string; width?: string | number; height?: string | number; theme?: string }, cb: (c: SpotifyController) => void): void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameAPI) => void;
  }
}

let spPromise: Promise<SpotifyIFrameAPI> | null = null;

export function loadSpotifyEmbedApi(): Promise<SpotifyIFrameAPI> {
  if (spPromise) return spPromise;
  spPromise = new Promise((resolve, reject) => {
    window.onSpotifyIframeApiReady = (a) => resolve(a);
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.async = true;
    s.onerror = () => {
      spPromise = null;
      reject(new Error('No se pudo cargar Spotify.'));
    };
    document.head.appendChild(s);
  });
  return spPromise;
}

/** Title/artist/cover for a pasted link without login (oEmbed). */
export async function fetchSpotifyInfo(url: string): Promise<{ title: string; image?: string } | null> {
  try {
    const r = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(url));
    if (!r.ok) return null;
    const j = await r.json();
    return { title: j.title, image: j.thumbnail_url };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Web Playback SDK: a real Spotify player inside the page (Premium accounts).

export interface WebPlaybackState {
  position: number;
  duration: number;
  paused: boolean;
  track_window: { current_track: { uri: string; name: string } | null };
}

type SdkError = { message: string };

export interface WebPlaybackPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(ev: 'ready' | 'not_ready', cb: (e: { device_id: string }) => void): boolean;
  addListener(ev: 'player_state_changed', cb: (s: WebPlaybackState | null) => void): boolean;
  addListener(ev: 'initialization_error' | 'authentication_error' | 'account_error' | 'playback_error', cb: (e: SdkError) => void): boolean;
  getCurrentState(): Promise<WebPlaybackState | null>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
  activateElement(): Promise<void>;
}

interface WebPlaybackNamespace {
  Player: new (opts: { name: string; getOAuthToken: (cb: (token: string) => void) => void; volume?: number }) => WebPlaybackPlayer;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: WebPlaybackNamespace;
  }
}

let sdkPromise: Promise<WebPlaybackNamespace> | null = null;

export function loadWebPlaybackSdk(): Promise<WebPlaybackNamespace> {
  if (window.Spotify?.Player) return Promise.resolve(window.Spotify);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => (window.Spotify ? resolve(window.Spotify) : reject(new Error('Spotify no está disponible.')));
    const s = document.createElement('script');
    s.src = 'https://sdk.scdn.co/spotify-player.js';
    s.async = true;
    s.onerror = () => {
      sdkPromise = null;
      reject(new Error('No se pudo cargar el reproductor de Spotify.'));
    };
    document.head.appendChild(s);
  });
  return sdkPromise;
}
