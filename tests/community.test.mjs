import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  collection, connectFirestoreEmulator, doc, getDocFromServer, getDocsFromServer, getFirestore, orderBy,
  query, serverTimestamp, setDoc, terminate, updateDoc,
} from 'firebase/firestore';
import { addReply, removeReply, saveReview, setReaction } from '../src/community/interactions.ts';
import { progressCollection, publishWeeklySession } from '../src/community/sessions.ts';
import { spotifyCatalog } from '../src/spotify/search.ts';
import spotifyHandler from '../api/spotify.js';

test('sesiones, archivo e interacciones con dos miembros en Firestore Emulator', { timeout: 45_000 }, async t => {
  const projectId = 'demo-musique-community-test';
  const clients = [];
  const client = (name, token) => {
    const app = initializeApp({ projectId, apiKey: 'demo' }, name);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', 8180, token ? { mockUserToken: token } : {});
    clients.push({ app, db });
    return db;
  };
  t.after(async () => {
    await Promise.all(clients.map(async ({ app, db }) => { await terminate(db); await deleteApp(app); }));
  });

  const fixtures = client('fixtures', 'owner');
  const admin = client('admin', { sub: 'admin', admin: true });
  const member = client('member', { sub: 'member' });
  const second = client('second', { sub: 'second' });
  const guest = client('guest');
  const artist = { name: 'Artista de prueba', category: 'actuales', spotifyImage: null, spotifyUrl: '' };
  const previous = {
    artistName: 'Artista anterior', userId: 'member', userName: 'Cuenta de prueba', rating: 4,
    comment: 'Reseña de archivo', favoriteTracks: [], favoriteAlbum: null,
    comments: [{ id: 'old', userId: 'member', userName: 'Cuenta de prueba', text: 'Respuesta anterior', createdAt: 'old' }],
    reactions: { '🎵': ['second'] },
  };
  await Promise.all([
    setDoc(doc(fixtures, 'globals', 'general'), { ...artist, name: previous.artistName, customField: 'conservar' }),
    setDoc(doc(fixtures, 'reviews', 'legacy-review'), previous),
    setDoc(doc(fixtures, 'progress', 'member'), { artistName: previous.artistName, status: 'terminado' }),
  ]);
  const deny = { code: 'permission-denied' };
  await assert.rejects(publishWeeklySession(member, artist, 'artist-fixture', null), deny);
  await assert.rejects(getDocsFromServer(collection(guest, 'weeklySessions')), deny);
  await assert.rejects(getDocFromServer(doc(guest, 'reviews', 'legacy-review')), deny);
  await assert.rejects(setDoc(doc(admin, 'weeklySessions', 'unpaired'), {
    ...artist, artistId: 'fixture', startedAt: serverTimestamp(),
  }), deny);
  const first = await publishWeeklySession(admin, artist, 'artist-fixture', null);
  await assert.rejects(publishWeeklySession(admin, artist, 'artist-fixture', null), /La selección cambió/);
  const current = (await getDocFromServer(doc(member, 'globals', 'general'))).data();
  assert.equal(current.sessionId, first);
  assert.equal(current.customField, 'conservar');
  assert.equal(current.legacySelection.name, previous.artistName);
  assert.equal(current.legacySelection.updatedAt, null);

  const progress = { artistName: artist.name, displayName: 'Cuenta de prueba', status: 'terminado', updatedAt: serverTimestamp() };
  await setDoc(doc(progressCollection(member, first), 'member'), progress);
  await assert.rejects(setDoc(doc(progressCollection(second, first), 'member'), progress), deny);
  assert.equal((await getDocFromServer(doc(member, 'progress', 'member'))).data().artistName, previous.artistName);

  const legacyRef = doc(member, 'reviews', 'legacy-review');
  const review = {
    artistName: artist.name, sessionId: first, userId: 'member', userName: 'Cuenta de prueba',
    rating: 5, comment: 'Reseña nueva', favoriteTracks: [], favoriteAlbum: null,
  };
  await saveReview(member, review);
  const reviewId = `${first}:member`;
  const reviewRef = doc(member, 'reviews', reviewId);
  const alice = { uid: 'member', displayName: 'Cuenta de prueba' };
  const bob = { uid: 'second', displayName: 'Otra cuenta de prueba' };
  const actions = {
    'reacción de la primera cuenta': setReaction(member, 'reviews', reviewId, '🎵', alice.uid, true),
    'reacción de la segunda cuenta': setReaction(second, 'reviews', reviewId, '🎵', bob.uid, true),
    'respuesta de la primera cuenta': addReply(member, reviewId, alice, 'Respuesta A'),
    'respuesta de la segunda cuenta': addReply(second, reviewId, bob, 'Respuesta B'),
    'edición de la reseña': saveReview(member, { ...review, comment: 'Reseña editada' }, reviewId),
  };
  const results = await Promise.allSettled(Object.values(actions));
  results.forEach((result, index) => assert.equal(
    result.status, 'fulfilled', `${Object.keys(actions)[index]}: ${result.reason ?? ''}`,
  ));
  const saved = (await getDocFromServer(reviewRef)).data();
  assert.deepEqual(new Set(saved.reactions['🎵']), new Set(['member', 'second']));
  assert.deepEqual(new Set(saved.comments.map(reply => reply.text)), new Set(['Respuesta A', 'Respuesta B']));
  assert.equal(saved.comment, 'Reseña editada');
  assert.deepEqual((await getDocFromServer(legacyRef)).data(), previous);

  const ownReply = saved.comments.find(reply => reply.userId === alice.uid);
  await assert.rejects(updateDoc(doc(second, 'reviews', reviewId), {
    comments: saved.comments.filter(reply => reply !== ownReply), lastInteraction: { reply: 'remove' },
  }), deny);
  await assert.rejects(updateDoc(doc(second, 'reviews', reviewId), {
    reactions: { '🎵': [] }, lastInteraction: { emoji: '🎵' },
  }), deny);
  await Promise.all([
    removeReply(member, reviewId, ownReply, alice.uid, false),
    addReply(second, reviewId, bob, 'Respuesta C'),
    setReaction(member, 'reviews', reviewId, '🎵', alice.uid, false),
  ]);
  const updated = (await getDocFromServer(reviewRef)).data();
  assert.deepEqual(updated.comments.map(reply => reply.text), ['Respuesta B', 'Respuesta C']);
  assert.deepEqual(updated.reactions['🎵'], ['second']);
  await removeReply(admin, reviewId, updated.comments[0], 'admin', true);
  await setReaction(second, 'reviews', reviewId, '🎵', bob.uid, false);
  assert.deepEqual((await getDocFromServer(reviewRef)).data().reactions['🎵'], []);

  const recommendation = doc(member, 'recommendations', 'fixture');
  await setDoc(recommendation, {
    userId: alice.uid, userName: alice.displayName, type: 'album', itemName: 'Álbum de prueba',
    artistName: '', catalogIdentity: { provider: 'musicbrainz', id: '12345678-1234-1234-1234-123456789abc' }, imageUrl: '', spotifyUrl: '', pitch: 'Disco de prueba',
    tag: 'chill', reactions: {}, createdAt: serverTimestamp(),
  });
  await Promise.all([
    setReaction(member, 'recommendations', recommendation.id, '🎵', alice.uid, true),
    setReaction(second, 'recommendations', recommendation.id, '🎵', bob.uid, true),
  ]);
  assert.deepEqual(new Set((await getDocFromServer(recommendation)).data().reactions['🎵']), new Set(['member', 'second']));
  await assert.rejects(setDoc(doc(member, 'artists', 'official'), { ...artist, status: 'official' }), deny);
  await setDoc(doc(member, 'artists', 'suggestion'), { ...artist, status: 'suggestion' });
  await updateDoc(doc(admin, 'artists', 'suggestion'), { status: 'official' });

  const next = await publishWeeklySession(admin, artist, 'artist-fixture', first);
  const history = await getDocsFromServer(query(collection(member, 'weeklySessions'), orderBy('startedAt', 'desc')));
  assert.deepEqual(history.docs.map(entry => entry.id), [next, first]);
  assert.equal((await getDocsFromServer(collection(member, 'weeklySessions', next, 'progress'))).size, 0);
  assert.equal((await getDocFromServer(doc(progressCollection(member, first), 'member'))).data().status, 'terminado');
  await assert.rejects(setDoc(doc(progressCollection(member, first), 'member'), progress), deny);
  assert.equal((await getDocFromServer(reviewRef)).data().sessionId, first);
});

test('el adaptador normaliza los resultados y conserva el contrato de /api/spotify', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = String(url);
    if (path.startsWith('/api/spotify')) {
      requests.push(path);
      return Response.json([{ name: 'Álbum antiguo' }]);
    }
    if (path.includes('/api/token')) return Response.json({ access_token: 'simulado' });
    assert.match(path, /type=track/);
    return Response.json({
      tracks: { items: [{ id: 'test-track', name: 'Canción ficticia', artists: [{ name: 'Prueba' }] }] },
    });
  });
  const [item] = await spotifyCatalog.search('album', ' álbum ');
  assert.equal(new URL(requests[0], 'http://localhost').searchParams.get('searchAlbum'), 'álbum');
  assert.deepEqual(item, { provider: 'spotify', kind: 'album', name: 'Álbum antiguo' });
  const response = { status: Number, json: value => value };
  response.status = code => { response.code = code; return response; };
  assert.deepEqual(await spotifyHandler({ query: { searchTrack: 'prueba' } }, response), [
    { id: 'test-track', name: 'Canción ficticia', artist: 'Prueba', image: null, url: '' },
  ]);
  assert.equal(response.code, 200);
});
