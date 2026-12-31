import {
  arrayRemove, arrayUnion, collection, doc, FieldPath, runTransaction, serverTimestamp, updateDoc, type Firestore,
} from 'firebase/firestore';
import type { CatalogItem } from '../catalog/types';
import { storedSelection } from '../catalog/reference.ts';

type PostCollection = 'reviews' | 'recommendations';

export interface ReviewReply {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

interface ReviewContent {
  artistName: string;
  sessionId?: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  favoriteTracks: CatalogItem[];
  favoriteAlbum: CatalogItem | null;
}

export async function saveReview(db: Firestore, content: ReviewContent, existingId?: string) {
  const scope = content.sessionId ?? `legacy:${encodeURIComponent(content.artistName)}`;
  const ref = doc(db, 'reviews', existingId ?? `${scope}:${content.userId}`);
  const { userName, rating, comment, favoriteTracks, favoriteAlbum } = content;
  const fields = {
    userName, rating, comment,
    favoriteTracks: favoriteTracks.map(item => storedSelection(item, 'track')),
    favoriteAlbum: favoriteAlbum ? storedSelection(favoriteAlbum, 'album') : null,
    updatedAt: serverTimestamp(),
  };
  if (existingId) {
    await updateDoc(ref, fields);
    return;
  }
  await runTransaction(db, async transaction => {
    const current = (await transaction.get(ref)).data();
    if (!current) {
      transaction.set(ref, { ...content, ...fields, reactions: {}, comments: [] });
      return;
    }
    if (current.userId !== content.userId || current.artistName !== content.artistName
      || (current.sessionId ?? undefined) !== content.sessionId) {
      throw new Error('La reseña cambió. Vuelve a abrir el foro.');
    }
    transaction.update(ref, fields);
  });
}

export async function setReaction(
  db: Firestore, collectionName: PostCollection, id: string,
  emoji: string, uid: string, active: boolean,
) {
  const ref = doc(db, collectionName, id);
  const field = new FieldPath('reactions', emoji);
  const change = active ? arrayUnion(uid) : arrayRemove(uid);
  await updateDoc(ref, field, change, 'lastInteraction', { emoji });
}

export async function addReply(
  db: Firestore, reviewId: string, author: { uid: string; displayName: string | null },
  text: string,
) {
  const ref = doc(db, 'reviews', reviewId);
  const reply: ReviewReply = {
    id: doc(collection(db, 'reviews')).id,
    userId: author.uid,
    userName: author.displayName || 'Usuario',
    text,
    createdAt: new Date().toISOString(),
  };
  await updateDoc(ref, {
    comments: arrayUnion(reply),
    lastInteraction: { reply: 'add' },
  });
}

export async function removeReply(
  db: Firestore, reviewId: string, reply: ReviewReply, uid: string, isAdmin: boolean,
) {
  if (reply.userId !== uid && !isAdmin) throw new Error('No tienes permiso para eliminar esta respuesta.');
  await updateDoc(doc(db, 'reviews', reviewId), {
    comments: arrayRemove(reply),
    lastInteraction: { reply: 'remove' },
  });
}
