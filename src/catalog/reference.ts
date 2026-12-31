import type { CatalogItem, MusicKind } from './types';

export interface SpotifyReference {
  provider: 'spotify';
  kind: MusicKind;
  id: string;
}

export type DisplayMusic = CatalogItem | SpotifyReference;
type MusicFields = Partial<CatalogItem>;
const names = { album: 'Álbum en Spotify', track: 'Canción en Spotify', artist: 'Artista en Spotify' };

export function spotifyReference(item: MusicFields | null | undefined, kind = item?.kind): SpotifyReference | null {
  if (!item || !kind || !Object.hasOwn(names, kind) || (item.provider && item.provider !== 'spotify')) return null;
  const linkedId = item.url?.match(new RegExp(`^https://open\\.spotify\\.com/(?:intl-[a-z-]+/)?${kind}/([a-z0-9]+)(?:[/?#]|$)`, 'i'))?.[1];
  const id = item.id || linkedId;
  return id && /^[A-Za-z0-9]{1,64}$/.test(id) ? { provider: 'spotify', kind, id } : null;
}

export function referenceKey(ref: SpotifyReference) {
  return `${ref.kind}:${ref.id}`;
}

export function spotifyUrl(ref: SpotifyReference) {
  return `https://open.spotify.com/${ref.kind}/${ref.id}`;
}

export function storedSelection<T extends MusicFields>(item: T, kind?: MusicKind): SpotifyReference | T {
  return spotifyReference(item, kind) ?? item;
}

export function displayMusic(item: DisplayMusic, metadata: Record<string, CatalogItem>, kind?: MusicKind): CatalogItem {
  const ref = spotifyReference(item, kind);
  if (!ref) return item as CatalogItem;
  return metadata[referenceKey(ref)] ?? { ...item, ...ref, url: spotifyUrl(ref), name: (item as CatalogItem).name || names[ref.kind] };
}
