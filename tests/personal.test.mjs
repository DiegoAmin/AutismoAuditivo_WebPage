import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator, deleteDoc, doc, getDocFromServer, getDocsFromServer, getFirestore,
  serverTimestamp, setDoc, terminate, updateDoc,
} from 'firebase/firestore';
import {
  musicFromBanger, personalCollection, removePersonalEntry, saveDiaryEntry,
  saveMusic, savePhysicalEntry, updateLibraryEntry,
} from '../src/personal/store.ts';
import spotifyHandler from '../api/spotify.js';

test('datos privados por UID, identidad de origen y flujos personales en Firestore Emulator', { timeout: 30_000 }, async t => {
  const clients = [];
  function client(name, claims) {
    const app = initializeApp({ projectId: 'demo-musique-personal-test', apiKey: 'demo' }, name);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', 8280, claims ? { mockUserToken: claims } : {});
    clients.push({ app, db });
    return db;
  }
  t.after(async () => {
    await Promise.all(clients.map(async ({ app, db }) => { await terminate(db); await deleteApp(app); }));
  });

  const alice = client('personal-owner', { sub: 'alice' });
  const bob = client('personal-member', { sub: 'bob' });
  const admin = client('personal-admin', { sub: 'admin', admin: true });
  const guest = client('personal-guest');
  const uid = 'alice';
  const denied = { code: 'permission-denied' };
  const album = { provider: 'spotify', kind: 'album', id: 'FixtureAlbum', name: 'Álbum sintético', artist: 'Cuenta de prueba' };
  const oldBanger = musicFromBanger({
    type: 'album', itemName: album.name, artistName: album.artist,
    spotifyUrl: 'https://open.spotify.com/intl-es/album/FixtureAlbum?si=demo',
  });
  const results = await Promise.all([saveMusic(alice, uid, album), saveMusic(alice, uid, oldBanger)]);
  assert.deepEqual(results.sort(), [false, true]);

  const library = personalCollection(alice, uid, 'library');
  const initial = await getDocsFromServer(library);
  assert.equal(initial.size, 1);
  const saved = initial.docs[0];
  assert.equal(saved.data().item.id, album.id);
  assert.equal(saved.data().item.provider, album.provider);
  await updateLibraryEntry(alice, uid, saved.id, { status: 'wishlist', favorite: true, rating: 4, note: 'Nota privada' });
  assert.equal(await saveMusic(alice, uid, musicFromBanger({
    type: 'album', itemName: 'Título mostrado distinto', catalogIdentity: { provider: 'spotify', id: album.id },
  })), false);
  const afterDuplicate = (await getDocFromServer(saved.ref)).data();
  assert.equal(afterDuplicate.status, 'wishlist');
  assert.equal(afterDuplicate.rating, 4);
  assert.equal(afterDuplicate.favorite, true);
  assert.equal(afterDuplicate.note, 'Nota privada');
  await updateLibraryEntry(alice, uid, saved.id, { status: 'listened', favorite: true, rating: 5, note: 'Nota privada' });

  assert.equal(await saveMusic(alice, uid, { ...album, provider: 'fixture-provider' }), true);
  assert.equal(await saveMusic(alice, uid, { ...album, kind: 'track' }), true);
  const unidentified = { provider: 'fixture-provider', kind: 'track', name: 'Sin ID', artist: 'A' };
  assert.equal(await saveMusic(alice, uid, unidentified), true);
  assert.equal(await saveMusic(alice, uid, { ...unidentified, name: ' sin  id ', artist: 'a' }), false);
  await assert.rejects(updateDoc(saved.ref, { item: { ...album, id: 'altered' }, updatedAt: serverTimestamp() }), denied);
  assert.equal(await saveMusic(bob, 'bob', album), true);

  const diary = { album, title: '', artist: '', listenedOn: '2026-12-21', note: 'Escucha privada' };
  const listening = await saveDiaryEntry(alice, uid, diary);
  const repeat = await saveDiaryEntry(alice, uid, diary);
  assert.notEqual(listening.id, repeat.id);
  await saveDiaryEntry(alice, uid, { ...diary, listenedOn: '2026-12-22', note: '' }, listening.id);
  assert.equal((await getDocFromServer(listening)).data().listenedOn, '2026-12-22');
  assert.equal((await getDocFromServer(listening)).data().album.id, album.id);
  await assert.rejects(saveDiaryEntry(alice, uid, { ...diary, listenedOn: '2026-02-30' }), /fecha válida/);
  await removePersonalEntry(alice, uid, 'listeningDiary', repeat.id);

  const vinyl = { album: null, title: 'Álbum manual', artist: 'Artista de prueba', note: '',
    format: 'Vinilo', edition: 'Primera', condition: '', status: 'wanted' };
  await savePhysicalEntry(alice, uid, vinyl);
  await assert.rejects(savePhysicalEntry(alice, uid, { ...vinyl, title: ' álbum  manual ' }), /Ya tienes/);
  const physical = personalCollection(alice, uid, 'physicalCollection');
  const wanted = (await getDocsFromServer(physical)).docs[0];
  await savePhysicalEntry(alice, uid, { ...vinyl, status: 'owned', condition: 'Bueno' }, wanted.id);
  assert.equal((await getDocFromServer(wanted.ref)).data().status, 'owned');
  await savePhysicalEntry(alice, uid, { ...vinyl, status: 'owned', edition: 'Segunda' }, wanted.id);
  const collection = await getDocsFromServer(physical);
  assert.equal(collection.size, 1);
  assert.equal(collection.docs[0].data().edition, 'Segunda');
  assert.equal((await getDocFromServer(wanted.ref)).exists(), false);

  for (const [area, id] of [
    ['library', saved.id], ['listeningDiary', listening.id], ['physicalCollection', collection.docs[0].id],
  ]) {
    for (const other of [bob, admin, guest]) {
      const records = personalCollection(other, uid, area);
      await assert.rejects(getDocsFromServer(records), denied);
      await assert.rejects(getDocFromServer(doc(records, id)), denied);
      await assert.rejects(deleteDoc(doc(records, id)), denied);
    }
    const target = doc(personalCollection(bob, uid, area), 'injected');
    const source = (await getDocFromServer(doc(personalCollection(alice, uid, area), id))).data();
    await assert.rejects(setDoc(target, { ...source, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), denied);
    await assert.rejects(updateDoc(doc(personalCollection(bob, uid, area), id), { note: 'Inyectada' }), denied);
  }
});

test('Spotify distingue una búsqueda vacía de fallos de autenticación, búsqueda y formato', async t => {
  let mode = 'empty';
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('/api/token')) {
      return mode === 'token' ? Response.json({}, { status: 401 }) : Response.json({ access_token: 'simulado' });
    }
    assert.equal(new URL(url).searchParams.get('type'), 'album');
    if (mode === 'upstream') return Response.json({ error: 'Simulado' }, { status: 429 });
    if (mode === 'invalid') return Response.json({ albums: {} });
    return Response.json({ albums: { items: [] } });
  });
  const response = { code: 0, status(code) { this.code = code; return this; }, json(body) { return body; } };
  assert.deepEqual(await spotifyHandler({ query: { searchAlbum: 'sin coincidencias' } }, response), []);
  assert.equal(response.code, 200);
  for (const error of ['token', 'upstream', 'invalid']) {
    mode = error;
    const body = await spotifyHandler({ query: { searchAlbum: 'prueba' } }, response);
    assert.equal(response.code, 502);
    assert.equal(typeof body.error, 'string');
  }
});
