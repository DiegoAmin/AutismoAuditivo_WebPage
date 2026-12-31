const entities = {
  artist: ['artist', 'artists'],
  album: ['release-group', 'release-groups'],
  track: ['recording', 'recordings'],
};

const mbid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const contact = 'https://github.com/DiegoAmin/AutismoAuditivo_WebPage';
const text = value => typeof value === 'string' ? value.trim().slice(0, 500) : '';

export function musicBrainzResults(data, kind) {
  const [entity, key] = entities[kind];
  if (!Array.isArray(data?.[key])) {
    if (data?.count === 0) return [];
    throw new Error('Unexpected MusicBrainz response');
  }
  return data[key].slice(0, 10).flatMap(row => {
    const name = text(kind === 'artist' ? row?.name : row?.title);
    if (!name || typeof row?.id !== 'string' || !mbid.test(row.id)) return [];
    const artist = Array.isArray(row['artist-credit'])
      ? text(row['artist-credit'].map(credit =>
        (credit?.name ?? credit?.artist?.name ?? '') + (credit?.joinphrase ?? '')).join(''))
      : '';
    return [{ provider: 'musicbrainz', kind, id: row.id, name,
      ...(artist && { artist }), url: `https://musicbrainz.org/${entity}/${row.id}` }];
  });
}

function quotaConfig(env) {
  if (env.VERCEL_ENV === 'production') {
    if (!/^[a-z][a-z0-9-]{4,29}$/.test(env.VITE_PROJECT_ID ?? '')) return null;
    return { host: 'https://firestore.googleapis.com', project: env.VITE_PROJECT_ID };
  }
  if (env.VERCEL === '1' && env.VERCEL_ENV !== 'development') return null;
  return { host: 'http://127.0.0.1:8080', project: 'demo-musique' };
}

export function musicBrainzHandler({ request = fetch, now = Date.now, env = process.env } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'method' });
    }
    const { kind, q } = req.query;
    const term = typeof q === 'string' ? q.trim() : '';
    if (typeof kind !== 'string' || !Object.hasOwn(entities, kind) || term.length < 2 || term.length > 120) {
      return res.status(400).json({ error: 'query' });
    }
    const authorization = req.headers.authorization;
    if (typeof authorization !== 'string' || !/^Bearer [\w.-]{20,8192}$/.test(authorization)) {
      return res.status(401).json({ error: 'auth' });
    }
    const quota = quotaConfig(env);
    if (!quota) return res.status(503).json({ error: 'unavailable' });
    const database = `projects/${quota.project}/databases/(default)`;
    const busy = () => {
      res.setHeader('Retry-After', '3');
      return res.status(429).json({ error: 'busy' });
    };
    try {
      const reservation = await request(`${quota.host}/v1/${database}/documents:commit`, {
        method: 'POST',
        headers: { authorization, 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes: [{
          update: { name: `${database}/documents/catalogControl/musicbrainz`, fields: {} },
          updateTransforms: [{ fieldPath: 'reservedAt', setToServerValue: 'REQUEST_TIME' }],
        }] }),
        signal: AbortSignal.timeout(1800),
      });
      if (reservation.status === 401) return res.status(401).json({ error: 'auth' });
      if ([403, 409, 429].includes(reservation.status)) return busy();
      if (!reservation.ok) return res.status(503).json({ error: 'unavailable' });
      const receipt = await reservation.json();
      const reservedAt = receipt.writeResults?.[0]?.transformResults?.[0]?.timestampValue;
      // The lease spaces reservations by three seconds across instances.
      // Discard stale receipts so delayed functions can't make adjacent calls.
      const age = now() - Date.parse(reservedAt);
      if (!(age >= -250 && age < 1500)) return busy();
      const [entity] = entities[kind];
      const escaped = term.replace(/[\\"]/g, '\\$&');
      const field = kind === 'album' ? 'releasegroup' : entity;
      const params = new URLSearchParams({ query: `${field}:"${escaped}"`, fmt: 'json', limit: '10' });
      const upstream = await request(`https://musicbrainz.org/ws/2/${entity}?${params}`, {
        headers: { 'User-Agent': `VoyagerMusique/2.0.0 (${contact})`, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      if (upstream.status === 429 || upstream.status === 503) return busy();
      if (!upstream.ok) return res.status(502).json({ error: 'provider' });
      return res.status(200).json(musicBrainzResults(await upstream.json(), kind));
    } catch {
      return res.status(503).json({ error: 'unavailable' });
    }
  };
}

export default musicBrainzHandler();
