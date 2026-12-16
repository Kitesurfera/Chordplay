// Tiny hash router: #/songs, #/song/la-bamba, #/tool/metronome …
import { useSyncExternalStore } from 'react';

function current(): string {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/learn';
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): { path: string; parts: string[]; query: URLSearchParams } {
  const raw = useSyncExternalStore(subscribe, current, current);
  const [path, q = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(q) };
}

// How many in-app pages we pushed, so "back" never leaves the app.
let depth = 0;
window.addEventListener('popstate', () => {
  depth = Math.max(0, depth - 1);
});

export function go(path: string, replace = false) {
  const url = '#' + path;
  if (replace) history.replaceState({ d: depth }, '', url);
  else {
    history.pushState({ d: depth + 1 }, '', url);
    depth++;
  }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  window.scrollTo({ top: 0 });
}

export function back(fallback = '/learn') {
  if (depth > 0) history.back();
  else go(fallback, true);
}
