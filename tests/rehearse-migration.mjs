import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator, doc, getDocFromServer, getFirestore, serverTimestamp, setDoc, terminate, updateDoc,
} from 'firebase/firestore';

const projectId = 'demo-musique-migration';
const endpoint = '127.0.0.1:8480';
const command = ['scripts/release/prepare.mjs', '--project', projectId, '--emulator', endpoint];
const credentials = { apiKey: 'synthetic', projectId };
const primaryEmail = ['synthetic-user', 'example.test'].join('@');
const privateEmail = ['private-existing', 'example.test'].join('@');
const albumId = 'A'.repeat(22);
const trackId = 'B'.repeat(22);
const artistId = 'C'.repeat(22);
const album = { provider: 'spotify', kind: 'album', id: albumId, name: 'Synthetic provider album', artist: 'Synthetic provider artist' };
const track = { name: 'Synthetic provider track', artist: 'Synthetic provider artist', url: `https://open.spotify.com/track/${trackId}` };
const albumRef = { provider: 'spotify', kind: 'album', id: albumId };
const date = new Date('2026-01-01T12:00:00Z');
const records = {
  'users/owner': { uid: 'owner', username: 'Profile label', email: primaryEmail, topAlbums: [album] },
  'users/conflict': { uid: 'conflict', username: 'Second profile label', email: primaryEmail },
  'users/conflict/private/contact': { email: privateEmail, preferred: 'Author contact setting' },
  'reviews/post': { userId: 'owner', artistName: 'Editorial label', comment: 'Written review',
    rating: 5, favoriteTracks: [track, { name: 'Unidentified selection' }], comments: [{ text: 'Written reply' }],
    reactions: { music: ['owner'] }, updatedAt: date },
  'recommendations/post': { userId: 'owner', type: 'album', itemName: album.name, artistName: album.artist,
    spotifyUrl: `https://open.spotify.com/album/${albumId}`, imageUrl: '', pitch: 'Written recommendation',
    tag: 'chill', reactions: { music: ['owner'] }, createdAt: date },
  'artists/artist': { name: 'Editorial label', status: 'official', addedBy: 'owner',
    spotifyUrl: `https://open.spotify.com/artist/${artistId}`, spotifyImage: 'https://i.scdn.co/image/synthetic' },
  'users/owner/library/item': { item: album, note: 'Written library note', status: 'pending',
    favorite: false, rating: null, createdAt: date, updatedAt: date },
  'users/owner/listeningDiary/edited': { album, title: 'Possibly written title', artist: album.artist,
    note: 'Written listening note', listenedOn: '2026-01-01', createdAt: date, updatedAt: date },
  'users/owner/physicalCollection/linked': { album, title: album.name, artist: album.artist,
    note: 'Written collection note', format: 'Vinilo', edition: 'Written edition', condition: 'Bought used',
    status: 'owned', createdAt: date, updatedAt: date },
  'users/owner/physicalCollection/manual': { album: null, title: 'Written title', artist: 'Written artist',
    note: 'Written collection note', format: 'Vinilo', edition: '', condition: '',
    status: 'wanted', createdAt: date, updatedAt: date },
};

const clients = [];
function connect(name, mockUserToken) {
  const app = initializeApp(credentials, name);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8480, { mockUserToken });
  clients.push({ db, app });
  return db;
}

async function activateRules(file) {
  const response = await fetch(`http://${endpoint}/emulator/v1/projects/${projectId}:securityRules`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ignore_errors: false, rules: { files: [{ name: 'firestore.rules', content: readFileSync(file, 'utf8') }] } }),
  });
  assert.equal(response.status, 200);
}

const execute = (...args) => JSON.parse(execFileSync(process.execPath, [...command, ...args], { encoding: 'utf8' }));
const comparable = value => JSON.parse(JSON.stringify(value, (_key, item) => (
  item?.type === 'firestore/timestamp/1.0' ? new Date(item.seconds * 1000 + item.nanoseconds / 1000000).toISOString() : item
)));
const same = (actual, expected) => assert.deepEqual(comparable(actual), comparable(expected));

async function rehearse(mode) {
  const fixture = connect('fixture', 'owner');
  const owner = connect('synthetic-owner', { sub: 'owner' });
  const admin = connect('synthetic-admin', { sub: 'admin', admin: true });
  const read = async path => (await getDocFromServer(doc(fixture, path))).data();
  if (mode === 'seed') {
    await Promise.all(Object.entries(records).map(([path, data]) => setDoc(doc(fixture, path), data)));
    const plan = execute();
    assert.equal(plan.manualDocuments, 3);
    assert.equal(plan.plannedDocuments, 6);
    console.log('Synthetic baseline ready for managed emulator export.');
    return;
  }
  if (mode !== 'restore') throw new Error('Choose seed or restore');

  for (const [path, data] of Object.entries(records)) same(await read(path), data);
  assert.equal(await read('users/owner/private/contact'), undefined);
  const original = execute();
  await updateDoc(doc(fixture, 'users/owner/library/item'), { note: 'Written after dry run' });
  assert.throws(() => execute('--apply', '--expect', original.digest), /data changed/);
  same(await read('users/owner'), records['users/owner']);
  const freshPlan = execute();
  const applied = execute('--apply', '--expect', freshPlan.digest);
  assert.equal(applied.plannedDocuments, 6);
  const { email: _email, ...profile } = records['users/owner'];
  same(await read('users/owner'), { ...profile, topAlbums: [albumRef] });
  same(await read('users/owner/private/contact'), { email: primaryEmail });
  same(await read('users/conflict'), records['users/conflict']);
  same(await read('users/conflict/private/contact'), records['users/conflict/private/contact']);
  same(await read('reviews/post'), { ...records['reviews/post'], favoriteTracks: [
    { provider: 'spotify', kind: 'track', id: trackId }, records['reviews/post'].favoriteTracks[1],
  ] });
  same(await read('recommendations/post'), { ...records['recommendations/post'], itemName: '', artistName: '', spotifyUrl: '',
    catalogIdentity: { provider: 'spotify', id: albumId } });
  same(await read('artists/artist'), { ...records['artists/artist'], spotifyImage: null });
  same(await read('users/owner/listeningDiary/edited'), records['users/owner/listeningDiary/edited']);
  same(await read('users/owner/physicalCollection/manual'), records['users/owner/physicalCollection/manual']);
  same(await read('users/owner/physicalCollection/linked'), {
    ...records['users/owner/physicalCollection/linked'], album: albumRef, title: '', artist: '',
  });
  const libraryPath = 'users/owner/library/item';
  same(await read(libraryPath), { ...records[libraryPath], item: albumRef, note: 'Written after dry run' });
  const repeated = execute();
  assert.equal(repeated.plannedDocuments, 0);
  assert.equal(repeated.manualDocuments, 3);

  const denied = { code: 'permission-denied' };
  const update = { note: 'New note after release', updatedAt: serverTimestamp() };
  await assert.rejects(updateDoc(doc(owner, libraryPath), update), denied);
  await activateRules('firestore.rules');
  await updateDoc(doc(owner, libraryPath), update);
  assert.equal((await getDocFromServer(doc(owner, 'users/owner/private/contact'))).data().email, primaryEmail);
  await assert.rejects(getDocFromServer(doc(admin, 'users/owner/private/contact')), denied);
  await activateRules('firestore.migration-readonly.rules');
  await assert.rejects(updateDoc(doc(owner, libraryPath), { ...update, note: 'Should not persist' }), denied);
  assert.equal((await getDocFromServer(doc(owner, libraryPath))).data().note, 'New note after release');
  assert.equal((await read('users/owner')).email, undefined);
  console.log('Backup imported intact. Six updates, three manual cases, stale-plan rejection, idempotence, and read-only rollback passed.');
}

try {
  await rehearse(process.argv[2]);
} finally {
  await Promise.all(clients.map(async ({ db, app }) => { await terminate(db); await deleteApp(app); }));
}
