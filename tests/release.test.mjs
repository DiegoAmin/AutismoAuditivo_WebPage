import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectFirestoreEmulator, doc, getFirestore, getDocFromServer, getDocsFromServer,
  serverTimestamp, setDoc, terminate, updateDoc,
} from 'firebase/firestore';
import { publishWeeklySession } from '../src/community/sessions.ts';
import { saveReview, setReaction } from '../src/community/interactions.ts';
import { personalCollection, saveDiaryEntry, saveMusic } from '../src/personal/store.ts';
import { personalExport } from '../src/personal/export.js';
import handler from '../api/spotify.js';

test('rules protect legacy posts and private records while allowing MusicBrainz and claimed admins', { timeout: 30_000 }, async t => {
  const clients = [];
  function client(name, mockUserToken) {
    const app = initializeApp({ projectId: 'demo-musique-release-test', apiKey: 'demo' }, name);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', Number(process.env.MUSIQUE_RELEASE_TEST_PORT || 8380), { mockUserToken });
    clients.push({ app, db });
    return db;
  }
  t.after(() => Promise.all(clients.map(async ({ app, db }) => { await terminate(db); await deleteApp(app); })));
  const seed = client('release-fixtures', 'owner');
  const author = client('release-author', { sub: 'author' });
  const member = client('release-member', { sub: 'member' });
  const admin = client('release-admin', { sub: 'admin', admin: true });
  const denied = { code: 'permission-denied' };
  const item = { provider: 'musicbrainz', kind: 'album', id: '12345678-1234-1234-1234-123456789abc', name: 'Open title', artist: 'Open artist' };
  const restricted = { provider: 'spotify', kind: 'album', id: 'SyntheticAlbum' };
  const legacy = { artistName: 'Demo artist', userId: 'author', userName: 'Author', rating: 3,
    comment: 'Review to keep', favoriteTracks: [], favoriteAlbum: { name: 'Legacy selection' }, comments: [], reactions: {} };
  await setDoc(doc(seed, 'globals/general'), { name: 'Demo artist', category: 'actuales' });
  await setDoc(doc(seed, 'reviews/legacy'), legacy);
  await setDoc(doc(seed, 'recommendations/legacy'), { userId: 'author', pitch: 'Pitch to keep', reactions: {} });
  await assert.rejects(updateDoc(doc(member, 'reviews/legacy'), { comment: 'Changed' }), denied);
  await assert.rejects(updateDoc(doc(admin, 'reviews/legacy'), { comment: 'Changed' }), denied);
  await assert.rejects(updateDoc(doc(member, 'recommendations/legacy'), { pitch: 'Changed' }), denied);
  await setReaction(member, 'recommendations', 'legacy', '🎵', 'member', true);
  assert.equal((await getDocFromServer(doc(author, 'recommendations/legacy'))).data().pitch, 'Pitch to keep');
  await saveReview(author, { ...legacy, comment: 'Updated by owner' }, 'legacy');
  assert.deepEqual((await getDocFromServer(doc(author, 'reviews/legacy'))).data().favoriteAlbum, legacy.favoriteAlbum);
  await saveReview(author, { ...legacy, favoriteAlbum: item }, 'legacy');
  assert.deepEqual((await getDocFromServer(doc(author, 'reviews/legacy'))).data().favoriteAlbum, item);
  await assert.rejects(updateDoc(doc(author, 'reviews/legacy'), { favoriteAlbum: restricted, updatedAt: serverTimestamp() }), denied);
  const selected = Array.from({ length: 5 }, (_, index) => ({
    ...item, kind: 'track', id: `12345678-1234-1234-1234-123456789ab${index}`,
  }));
  await saveReview(author, { ...legacy, favoriteAlbum: item, favoriteTracks: selected.slice(0, 3) }, 'legacy');
  await setDoc(doc(author, 'users/author'), {
    uid: 'author', showcaseTrack: selected[0], topTracks: selected,
    topAlbums: selected.map(track => ({ ...track, kind: 'album' })),
  });
  assert.equal((await getDocFromServer(doc(author, 'users/author'))).data().topAlbums.length, 5);

  const selection = { name: 'Claim-only artist', category: 'ogs', spotifyImage: null, updatedAt: serverTimestamp() };
  await assert.rejects(updateDoc(doc(member, 'globals/general'), selection), denied);
  await updateDoc(doc(admin, 'globals/general'), selection);
  assert.equal((await getDocFromServer(doc(member, 'globals/general'))).data().name, selection.name);

  assert.equal(await saveMusic(author, 'author', item), true);
  assert.equal(await saveMusic(author, 'author', item), false);
  const library = (await getDocsFromServer(personalCollection(author, 'author', 'library'))).docs;
  assert.deepEqual(library[0].data().item, item);
  await assert.rejects(getDocsFromServer(personalCollection(admin, 'author', 'library')), denied);
  await assert.rejects(setDoc(doc(personalCollection(author, 'author', 'library'), 'snapshot'), {
    ...library[0].data(), item: restricted, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }), denied);
  const linked = await saveDiaryEntry(author, 'author', { album: item, title: '', artist: '', listenedOn: '2026-12-31', note: 'My note' });
  const diary = (await getDocFromServer(linked)).data();
  assert.deepEqual(diary.album, item);
  assert.equal(diary.title, '');
  assert.equal(diary.note, 'My note');
  await assert.rejects(setDoc(doc(author, 'users/author'), { uid: 'author', email: ['fixture', 'example.test'].join('@') }), denied);
  const weekly = { name: 'Independent selection', category: 'ogs', musicBrainzId: item.id, spotifyUrl: '', spotifyImage: null };
  await assert.rejects(publishWeeklySession(member, weekly, 'artist', null), denied);
  const session = await publishWeeklySession(admin, weekly, 'artist', null);
  assert.equal((await getDocFromServer(doc(member, 'weeklySessions', session))).data().musicBrainzId, item.id);
  assert.equal((await getDocFromServer(doc(member, 'globals/general'))).data().musicBrainzId, item.id);
});

test('personal export keeps user fields and Spotify resolves without caching', async t => {
  const provider = { provider: 'spotify', kind: 'album', name: 'Provider title', id: 'ProviderId', image: 'provider-image' };
  const data = personalExport(
    [{ id: 'a', item: provider, status: 'listened', favorite: true, rating: 4, note: 'My library note' }],
    [{ id: 'b', album: provider, title: 'Provider title', listenedOn: '2026-12-31', note: 'My diary note' }],
    [{ id: 'c', album: null, title: 'My own title', format: 'Vinyl', edition: 'My edition', note: 'My collection note' }],
  );
  assert.deepEqual(data.library[0].rating, 4);
  assert.equal(data.listeningDiary[0].note, 'My diary note');
  assert.equal(data.physicalCollection[0].title, 'My own title');
  assert.doesNotMatch(JSON.stringify(data), /Provider title|ProviderId|provider-image/);

  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url);
    if (path.pathname === '/api/token') return Response.json({ access_token: 'synthetic' });
    assert.equal(path.pathname, '/v1/albums/ProviderId');
    return Response.json({ id: 'ProviderId', name: 'Provider title' });
  });
  const response = { headers: {}, setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.code = code; return this; }, json(value) { return value; } };
  const result = await handler({ query: { resolve: 'album:ProviderId' } }, response);
  assert.equal(response.code, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(result['album:ProviderId'].url, 'https://open.spotify.com/album/ProviderId');
  await handler({ query: { resolve: 'album:invalid/path' } }, response);
  assert.equal(response.code, 400);
});
