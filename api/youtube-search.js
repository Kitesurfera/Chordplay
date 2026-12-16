// Vercel Function: GET /api/youtube-search?q=…
// Searches YouTube for embeddable videos with the YouTube Data API v3.
// The key lives only on the server, in the YOUTUBE_API_KEY environment variable.
// Identical queries are cached at Vercel's edge, so each search spends
// quota (100 units of the 10,000 daily) only once a day.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#34': '"' };
const decode = (s) => s.replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? (e[0] === '#' ? String.fromCharCode(Number(e.slice(1))) : m));

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache ?? 'no-store');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
  if (!q) return send(res, 400, { error: 'missing-query' });

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return send(res, 501, { error: 'no-key' });

  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    maxResults: '12',
    safeSearch: 'moderate',
    q,
    key,
  });

  let r;
  try {
    r = await fetch('https://www.googleapis.com/youtube/v3/search?' + params);
  } catch {
    return send(res, 502, { error: 'unreachable' });
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = j?.error?.errors?.[0]?.reason ?? '';
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') return send(res, 429, { error: 'quota' });
    if (r.status === 400 || r.status === 403) return send(res, 502, { error: 'bad-key', reason });
    return send(res, 502, { error: 'youtube', status: r.status });
  }

  const items = (j?.items ?? [])
    .filter((it) => it?.id?.videoId)
    .map((it) => ({
      id: it.id.videoId,
      title: decode(it.snippet?.title ?? ''),
      channel: decode(it.snippet?.channelTitle ?? ''),
      thumb: it.snippet?.thumbnails?.medium?.url ?? it.snippet?.thumbnails?.default?.url ?? '',
    }));

  return send(res, 200, { items }, 'public, s-maxage=86400, stale-while-revalidate=604800');
}
