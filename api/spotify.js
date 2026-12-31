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

export default async function handler(req, res) {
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

    const results = items.map(item => ({
      id: item.id,
      name: item.name || 'Desconocido',
      ...(search.kind !== 'artist' && { artist: item.artists?.map(artist => artist.name).join(', ') || 'Desconocido' }),
      image: (search.kind === 'track' ? item.album : item)?.images?.[0]?.url ?? null,
      url: item.external_urls?.spotify || '',
    }));
    if (!search.exact) return res.status(200).json(results);
    return results.length
      ? res.status(200).json(results[0])
      : res.status(404).json({ error: 'Artista no encontrado' });
  } catch {
    return res.status(502).json({ error: 'Spotify no está disponible' });
  }
}
