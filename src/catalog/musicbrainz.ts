import type { CatalogItem, CatalogProvider, MusicKind } from './types';

const entities = { artist: 'artist', album: 'release-group', track: 'recording' };
const mbid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function musicBrainzUrl(kind: MusicKind, id?: string) {
  return id && mbid.test(id) && Object.hasOwn(entities, kind)
    ? `https://musicbrainz.org/${entities[kind]}/${id}`
    : undefined;
}

export function musicBrainzSelection(item: Partial<CatalogItem> | null | undefined) {
  if (item?.provider !== 'musicbrainz' || !item.kind || !item.id || !musicBrainzUrl(item.kind, item.id)
    || typeof item.name !== 'string' || !item.name.trim()) return null;
  const artist = typeof item.artist === 'string' ? item.artist.trim().slice(0, 500) : '';
  return { provider: 'musicbrainz' as const, kind: item.kind, id: item.id, name: item.name.trim().slice(0, 500),
    ...(artist && { artist }) };
}

async function search(kind: MusicKind, query: string, signal?: AbortSignal, idToken?: string): Promise<CatalogItem[]> {
  if (!idToken) throw new Error('auth');
  const params = new URLSearchParams({ kind, q: query.trim() });
  const response = await fetch(`/api/musicbrainz?${params}`, {
    signal, headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store',
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'busy' : 'provider');
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error('provider');
  return data.map(row => {
    const item = musicBrainzSelection(row);
    if (!item || item.kind !== kind) throw new Error('provider');
    return { ...item, url: musicBrainzUrl(kind, item.id) };
  });
}

export const musicBrainzCatalog: CatalogProvider = { id: 'musicbrainz', search };
