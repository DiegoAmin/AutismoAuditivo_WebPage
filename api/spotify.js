const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

async function spotifyJson(response) {
  if (!response.ok) throw new Error('Spotify request failed');
  return response.json();
}

async function getSpotifyToken() {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64'),
    },
    body: 'grant_type=client_credentials',
  });
  const data = await spotifyJson(response);
  if (typeof data.access_token !== 'string' || !data.access_token) throw new Error('Missing Spotify token');
  return data.access_token;
}

const searchOptions = [
  { parameter: 'searchTrack', kind: 'track', limit: 10 },
  { parameter: 'searchAlbum', kind: 'album', limit: 10 },
  { parameter: 'searchArtist', kind: 'artist', limit: 5 },
  { parameter: 'artist', kind: 'artist', limit: 1, exact: true },
];

function metadata(item, kind) {
  return {
    id: item.id,
    name: item.name || 'Desconocido',
    ...(kind !== 'artist' && { artist: item.artists?.map(artist => artist.name).join(', ') || 'Desconocido' }),
    image: (kind === 'track' ? item.album : item)?.images?.[0]?.url ?? null,
    url: item.external_urls?.spotify || '',
  };
}

async function resolveSpotify(req, res) {
  const value = req.query.resolve;
  const keys = typeof value === 'string' && value.length <= 600 ? [...new Set(value.split(','))] : [];
  if (!keys.length || keys.length > 8 || keys.some(key => !/^(album|track|artist):[A-Za-z0-9]{1,64}$/.test(key))) {
    return res.status(400).json({ error: 'Referencias inválidas' });
  }
  const token = await getSpotifyToken();
  const entries = await Promise.all(keys.map(async key => {
    const [kind, id] = key.split(':');
    const response = await fetch(`https://api.spotify.com/v1/${kind}s/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) return null;
    const item = metadata(await spotifyJson(response), kind);
    return [key, { ...item, url: item.url || `https://open.spotify.com/${kind}/${id}`, provider: 'spotify', kind, id }];
  }));
  return res.status(200).json(Object.fromEntries(entries.filter(Boolean)));
}

export default async function handler(req, res) {
  res.setHeader?.('Cache-Control', 'no-store');
  if (process.env.VERCEL_ENV === 'production' && process.env.VITE_SPOTIFY_DISCOVERY_ENABLED !== 'true') {
    return res.status(503).json({ error: 'Spotify no está disponible' });
  }
  if ('resolve' in req.query) {
    try { return await resolveSpotify(req, res); }
    catch { return res.status(502).json({ error: 'Spotify no está disponible' }); }
  }
  const search = searchOptions.find(({ parameter }) => req.query[parameter]);
  const term = search && req.query[search.parameter];
  if (typeof term !== 'string' || !term.trim() || term.length > 250) {
    return res.status(400).json({ error: 'Búsqueda inválida' });
  }

  try {
    const token = await getSpotifyToken();
    const params = new URLSearchParams({ q: term.trim(), type: search.kind, limit: String(search.limit) });
    const data = await spotifyJson(await fetch(`https://api.spotify.com/v1/search?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    }));
    const items = data[`${search.kind}s`]?.items;
    if (!Array.isArray(items)) throw new Error('Invalid Spotify response');

    const results = items.filter(item => typeof item?.id === 'string').map(item => metadata(item, search.kind));
    if (!search.exact) return res.status(200).json(results);
    return results.length
      ? res.status(200).json(results[0])
      : res.status(404).json({ error: 'Artista no encontrado' });
  } catch {
    return res.status(502).json({ error: 'Spotify no está disponible' });
  }
}
