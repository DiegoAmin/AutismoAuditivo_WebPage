import type { CatalogItem, CatalogProvider, MusicKind } from '../catalog/types';

const searchParameters = {
  artist: 'searchArtist',
  album: 'searchAlbum',
  track: 'searchTrack',
} as const;

type SpotifyResult = Omit<CatalogItem, 'provider' | 'kind'>;

function isSearchResult(value: unknown): value is SpotifyResult {
  if (!value || typeof value !== 'object' || !('name' in value)) return false;
  return typeof value.name === 'string'
    && (!('id' in value) || typeof value.id === 'string')
    && (!('artist' in value) || typeof value.artist === 'string')
    && (!('url' in value) || typeof value.url === 'string')
    && (!('image' in value) || value.image === null || typeof value.image === 'string');
}

async function search(kind: MusicKind, query: string, signal?: AbortSignal): Promise<CatalogItem[]> {
  const params = new URLSearchParams({ [searchParameters[kind]]: query.trim() });
  const response = await fetch(`/api/spotify?${params}`, { signal });
  if (!response.ok) throw new Error('Spotify no está disponible.');
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isSearchResult)) throw new Error('Resultados inválidos.');
  return data.map(item => ({ ...item, provider: 'spotify', kind }));
}

export const spotifyCatalog: CatalogProvider = { id: 'spotify', search };

export async function findSpotifyArtist(name: string): Promise<CatalogItem | null> {
  const params = new URLSearchParams({ artist: name.trim() });
  const response = await fetch(`/api/spotify?${params}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Spotify no está disponible.');
  const item: unknown = await response.json();
  if (!isSearchResult(item)) throw new Error('Resultado inválido.');
  return { ...item, provider: spotifyCatalog.id, kind: 'artist' };
}
