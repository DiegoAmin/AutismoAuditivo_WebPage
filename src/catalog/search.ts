import { spotifyCatalog } from '../spotify/search';
import { musicBrainzCatalog } from './musicbrainz';
import type { MusicKind } from './types';

const providers = { spotify: spotifyCatalog, musicbrainz: musicBrainzCatalog };

export function searchMusic(kind: MusicKind, query: string, signal?: AbortSignal,
  provider: keyof typeof providers = 'spotify', idToken?: string) {
  return providers[provider].search(kind, query, signal, idToken);
}
