import {
  addDoc, collection, deleteDoc, doc, runTransaction, serverTimestamp, updateDoc, type Firestore,
} from 'firebase/firestore';
import type { CatalogItem } from '../catalog/types';
import { displayMusic, spotifyReference, type DisplayMusic } from '../catalog/reference.ts';

export type PersonalArea = 'library' | 'listeningDiary' | 'physicalCollection';
export type LibraryStatus = 'pending' | 'listened' | 'wishlist';

export interface LibraryDetails {
  status: LibraryStatus;
  favorite: boolean;
  rating: number | null;
  note: string;
}

export interface AlbumDetails {
  album: DisplayMusic | null;
  title: string;
  artist: string;
  note: string;
}

export interface DiaryDetails extends AlbumDetails {
  listenedOn: string;
}

export interface PhysicalDetails extends AlbumDetails {
  status: 'owned' | 'wanted';
  format: string;
  edition: string;
  condition: string;
}

interface BangerMusic {
  type: 'album' | 'track';
  itemName: string;
  artistName?: string;
  imageUrl?: string;
  spotifyUrl?: string;
  catalogIdentity?: { provider: string; id?: string };
}

export function musicFromBanger(post: BangerMusic): CatalogItem {
  return {
    provider: post.catalogIdentity?.provider || 'spotify',
    ...(post.catalogIdentity?.id && { id: post.catalogIdentity.id }),
    kind: post.type,
    name: post.itemName,
    ...(post.artistName && { artist: post.artistName }),
    ...(post.imageUrl && { image: post.imageUrl }),
    ...(post.spotifyUrl && { url: post.spotifyUrl }),
  };
}

function httpsUrl(value?: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : undefined;
  } catch {
    return undefined;
  }
}

function cleanedMusic(input: CatalogItem): CatalogItem {
  const name = input.name.trim();
  const provider = input.provider.trim().toLowerCase();
  if (!name || !provider || !['album', 'track', 'artist'].includes(input.kind)) {
    throw new Error('Elige un álbum, una canción o un artista.');
  }
  const url = httpsUrl(input.url);
  const image = httpsUrl(input.image);
  const spotifyId = provider === 'spotify' && url?.hostname === 'open.spotify.com'
    ? url.pathname.match(new RegExp(`^/(?:intl-[a-z-]+/)?${input.kind}/([A-Za-z0-9]+)/?$`, 'i'))?.[1]
    : undefined;
  const id = input.id?.trim() || spotifyId;
  const artist = input.artist?.trim();
  return {
    provider, kind: input.kind, name,
    ...(id && { id }),
    ...(artist && { artist }),
    ...(url && { url: url.href }),
    ...(image && { image: image.href }),
  };
}

const normalized = (value: string) => value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');

function musicIdentity(item: CatalogItem) {
  return item.id
    ? [item.provider, item.kind, 'id', item.id]
    : [item.provider, item.kind, 'name', normalized(item.name), normalized(item.artist ?? '')];
}

async function keyFor(parts: unknown[]) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(parts)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function personalCollection(db: Firestore, uid: string, area: PersonalArea) {
  return collection(db, 'users', uid, area);
}

export async function saveMusic(db: Firestore, uid: string, input: CatalogItem) {
  const reference = spotifyReference(input);
  if (input.provider === 'spotify' && !reference) throw new Error('Esta entrada de Spotify no tiene un enlace identificable.');
  const item = cleanedMusic(displayMusic(input, {}));
  const id = await keyFor(musicIdentity(item));
  const ref = doc(personalCollection(db, uid, 'library'), id);
  return runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).exists()) return false;
    const timestamp = serverTimestamp();
    transaction.set(ref, {
      item: reference ?? item, status: 'pending', favorite: false, rating: null, note: '', createdAt: timestamp, updatedAt: timestamp,
    });
    return true;
  });
}

export function updateLibraryEntry(db: Firestore, uid: string, id: string, details: LibraryDetails) {
  return updateDoc(doc(personalCollection(db, uid, 'library'), id), {
    ...details, note: details.note.trim(), updatedAt: serverTimestamp(),
  });
}

function cleanAlbum(details: AlbumDetails): AlbumDetails {
  const reference = spotifyReference(details.album);
  if (reference?.kind === 'album') return { album: reference, title: '', artist: '', note: details.note.trim() };
  const album = details.album ? cleanedMusic(displayMusic(details.album, {})) : null;
  if (album?.provider === 'spotify') throw new Error('Selecciona un álbum con un enlace de Spotify válido.');
  const title = album?.name ?? details.title.trim();
  if (!title || (album && album.kind !== 'album')) throw new Error('Indica un álbum.');
  return { album, title, artist: album ? album.artist ?? '' : details.artist.trim(), note: details.note.trim() };
}

export async function saveDiaryEntry(db: Firestore, uid: string, details: DiaryDetails, id?: string) {
  const { listenedOn } = details;
  const date = new Date(`${listenedOn}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(listenedOn)
    || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== listenedOn) {
    throw new Error('Indica una fecha válida.');
  }
  const records = personalCollection(db, uid, 'listeningDiary');
  const fields = { ...cleanAlbum(details), listenedOn, updatedAt: serverTimestamp() };
  if (id) return updateDoc(doc(records, id), fields);
  return addDoc(records, { ...fields, createdAt: serverTimestamp() });
}

export async function savePhysicalEntry(db: Firestore, uid: string, details: PhysicalDetails, previousId?: string) {
  const album = cleanAlbum(details);
  const format = details.format.trim();
  const edition = details.edition.trim();
  const identity = album.album ? musicIdentity(displayMusic(album.album, {})) : [normalized(album.title), normalized(album.artist)];
  const id = await keyFor([...identity, normalized(format), normalized(edition)]);
  const records = personalCollection(db, uid, 'physicalCollection');
  const ref = doc(records, id);
  const fields = {
    ...album, format, edition, condition: details.condition.trim(), status: details.status, updatedAt: serverTimestamp(),
  };
  if (id === previousId) return updateDoc(ref, fields);
  return runTransaction(db, async transaction => {
    const previous = previousId ? doc(records, previousId) : null;
    if (previous && !(await transaction.get(previous)).exists()) throw new Error('El ejemplar ya no está disponible.');
    if ((await transaction.get(ref)).exists()) throw new Error('Ya tienes un ejemplar con esos datos.');
    transaction.set(ref, { ...fields, createdAt: serverTimestamp() });
    if (previous) transaction.delete(previous);
  });
}

export function removePersonalEntry(db: Firestore, uid: string, area: PersonalArea, id: string) {
  return deleteDoc(doc(personalCollection(db, uid, area), id));
}
