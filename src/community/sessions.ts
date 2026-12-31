import {
  collection, doc, runTransaction, serverTimestamp, type Firestore, type Timestamp,
} from 'firebase/firestore';

export interface WeeklyArtist {
  name: string;
  category: 'actuales' | 'ogs';
  spotifyImage: string | null;
  spotifyUrl: string;
}

export interface WeeklySession extends WeeklyArtist {
  artistId: string;
  startedAt: Timestamp;
}

export async function publishWeeklySession(
  db: Firestore, artist: WeeklyArtist, artistId: string, expectedSessionId: string | null,
) {
  const currentRef = doc(db, 'globals', 'general');
  const sessionRef = doc(collection(db, 'weeklySessions'));
  return runTransaction(db, async transaction => {
    const current = (await transaction.get(currentRef)).data();
    if ((current?.sessionId ?? null) !== expectedSessionId) {
      throw new Error('La selección cambió. Confirma de nuevo para abrir otra sesión.');
    }
    const legacySelection = current?.name && !expectedSessionId && !current.legacySelection
      ? {
        name: current.name,
        category: current.category ?? null,
        spotifyUrl: current.spotifyUrl ?? null,
        spotifyImage: current.spotifyImage ?? null,
        updatedAt: current.updatedAt ?? null,
      }
      : null;
    const startedAt = serverTimestamp();
    transaction.set(sessionRef, { ...artist, artistId, startedAt });
    transaction.set(currentRef, {
      ...artist, artistId, sessionId: sessionRef.id, updatedAt: startedAt,
      ...(legacySelection && { legacySelection }),
    }, { merge: true });
    return sessionRef.id;
  });
}

export function progressCollection(db: Firestore, sessionId?: string) {
  return sessionId
    ? collection(db, 'weeklySessions', sessionId, 'progress')
    : collection(db, 'progress');
}
