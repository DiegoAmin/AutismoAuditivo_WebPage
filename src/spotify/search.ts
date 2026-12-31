const searchParameters = {
  artist: 'searchArtist',
  album: 'searchAlbum',
  track: 'searchTrack',
} as const;

export type MusicKind = keyof typeof searchParameters;

export interface SearchResult {
  id?: string;
  name: string;
  artist?: string;
  image?: string | null;
  url?: string;
}

function isSearchResult(value: unknown): value is SearchResult {
  if (!value || typeof value !== 'object' || !('name' in value)) return false;
  return typeof value.name === 'string'
    && (!('id' in value) || typeof value.id === 'string')
    && (!('artist' in value) || typeof value.artist === 'string')
    && (!('url' in value) || typeof value.url === 'string')
    && (!('image' in value) || value.image === null || typeof value.image === 'string');
}

export async function searchMusic(kind: MusicKind, query: string, signal: AbortSignal) {
  const params = new URLSearchParams({ [searchParameters[kind]]: query.trim() });
  const response = await fetch(`/api/spotify?${params}`, { signal });
  if (!response.ok) throw new Error('Spotify no está disponible.');
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isSearchResult)) throw new Error('Resultados inválidos.');
  return data;
}
