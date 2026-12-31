export type MusicKind = 'artist' | 'album' | 'track';

export interface CatalogItem {
  provider: string;
  kind: MusicKind;
  id?: string;
  name: string;
  artist?: string;
  image?: string | null;
  url?: string;
}

export interface CatalogProvider {
  readonly id: string;
  search(kind: MusicKind, query: string, signal?: AbortSignal, idToken?: string): Promise<CatalogItem[]>;
}
