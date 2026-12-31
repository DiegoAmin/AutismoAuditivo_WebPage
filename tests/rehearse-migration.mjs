import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { initializeApp, deleteApp } from 'firebase/app';
import { createMockUserToken } from '@firebase/util';
import { musicBrainzHandler } from '../api/musicbrainz.js';
import { personalExport } from '../src/personal/export.js';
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
const albumRef = { provider: 'historical', kind: 'album' };
const mbid = '12345678-1234-1234-1234-123456789abc';
const mbAlbum = { provider: 'musicbrainz', kind: 'album', id: mbid, name: 'Synthetic open album' };
const date = new Date('2026-01-01T12:00:00Z');
const records = {
  'users/owner': { uid: 'owner', username: 'Profile label', email: primaryEmail, topAlbums: [album, { provider: 'spotify', kind: 'album', id: albumId }, mbAlbum] },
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
  'globals/general': { name: 'Editorial label', category: 'ogs', updatedAt: date,
    legacySelection: { name: 'Earlier editorial label', spotifyUrl: `https://open.spotify.com/artist/${artistId}`, updatedAt: date } },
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

async function exerciseCatalog(owner) {
  const calls = [];
  const request = async (url, options) => {
    if (url.startsWith('https://firestore.googleapis.com/')) {
      return fetch(url.replace('https://firestore.googleapis.com', `http://${endpoint}`), options);
    }
    calls.push({ url, options });
    return new Response(JSON.stringify({ 'release-groups': [{
      id: mbid, title: mbAlbum.name, tags: [{ name: 'omit' }], 'artist-credit': [{ name: 'Open artist' }],
    }] }));
  };
  const env = { VERCEL_ENV: 'production', VITE_PROJECT_ID: projectId };
  const authorization = `Bearer ${createMockUserToken({ sub: 'owner' }, projectId)}`;
  const run = async (handler, headers) => {
    const result = { headers: {} };
    const res = {
      setHeader(key, value) { result.headers[key] = value; },
      status(code) { result.status = code; return this; },
      json(body) { result.body = body; },
    };
    await handler({ method: 'GET', query: { kind: 'album', q: 'Open "Album"' }, headers }, res);
    return result;
  };
  const first = musicBrainzHandler({ request, env });
  const second = musicBrainzHandler({ request, env });
  assert.equal((await run(first, {})).status, 401);
  assert.equal((await run(musicBrainzHandler({ request, env: { VERCEL: '1', VERCEL_ENV: 'preview' } }), { authorization })).status, 503);
  const results = await Promise.all([run(first, { authorization }), run(second, { authorization })]);
  assert.deepEqual(results.map(result => result.status).sort(), [200, 429]);
  assert.equal(calls.length, 1);
  assert.equal(new URL(calls[0].url).searchParams.get('query'), String.raw`releasegroup:"Open \"Album\""`);
  assert.equal(calls[0].options.headers.authorization, undefined);
  assert.match(calls[0].options.headers['User-Agent'], /VoyagerMusique\/2\.0\.0/);
  const accepted = results.find(result => result.status === 200);
  assert.equal(accepted.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(accepted.body, [{ ...mbAlbum, artist: 'Open artist', url: `https://musicbrainz.org/release-group/${mbid}` }]);
  assert.equal(results.find(result => result.status === 429).headers['Retry-After'], '3');
  await assert.rejects(getDocFromServer(doc(owner, 'catalogControl/musicbrainz')), { code: 'permission-denied' });
  await assert.rejects(setDoc(doc(owner, 'catalogControl/musicbrainz'), { reservedAt: date }), { code: 'permission-denied' });

  const stale = musicBrainzHandler({ env, now: () => Date.parse('2026-12-31T00:00:05Z'), request: async () =>
    new Response(JSON.stringify({ writeResults: [{ transformResults: [{ timestampValue: '2026-12-31T00:00:00Z' }] }] })) });
  assert.equal((await run(stale, { authorization })).status, 429);
}

async function rehearse(mode) {
  const fixture = connect('fixture', 'owner');
  const owner = connect('synthetic-owner', { sub: 'owner' });
  const admin = connect('synthetic-admin', { sub: 'admin', admin: true });
  const member = connect('synthetic-member', { sub: 'member' });
  const read = async path => (await getDocFromServer(doc(fixture, path))).data();
  if (mode === 'seed') {
    await Promise.all(Object.entries(records).map(([path, data]) => setDoc(doc(fixture, path), data)));
    const plan = execute();
    assert.equal(plan.manualDocuments, 3);
    assert.equal(plan.plannedDocuments, 7);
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
  assert.equal(applied.plannedDocuments, 7);
  const { email: _email, ...profile } = records['users/owner'];
  same(await read('users/owner'), { ...profile, topAlbums: [albumRef, albumRef, mbAlbum] });
  same(await read('users/owner/private/contact'), { email: primaryEmail });
  same(await read('users/conflict'), records['users/conflict']);
  same(await read('users/conflict/private/contact'), records['users/conflict/private/contact']);
  same(await read('reviews/post'), { ...records['reviews/post'], favoriteTracks: [
    { provider: 'historical', kind: 'track' }, records['reviews/post'].favoriteTracks[1],
  ] });
  same(await read('recommendations/post'), { ...records['recommendations/post'], itemName: '', artistName: '', spotifyUrl: '',
    catalogIdentity: { provider: 'historical' } });
  same(await read('artists/artist'), { name: 'Editorial label', status: 'official', addedBy: 'owner' });
  same(await read('globals/general'), { name: 'Editorial label', category: 'ogs', updatedAt: date,
    legacySelection: { name: 'Earlier editorial label', updatedAt: date } });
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
  const catalog = { catalogIdentity: { provider: 'musicbrainz', id: mbid },
    itemName: mbAlbum.name, artistName: '', imageUrl: '', spotifyUrl: '' };
  await assert.rejects(updateDoc(doc(member, 'recommendations/post'), catalog), denied);
  await assert.rejects(updateDoc(doc(owner, 'recommendations/post'), { ...catalog, pitch: 'Altered text' }), denied);
  await updateDoc(doc(owner, 'recommendations/post'), catalog);
  const relinked = await read('recommendations/post');
  assert.equal(relinked.pitch, records['recommendations/post'].pitch);
  assert.deepEqual(relinked.reactions, records['recommendations/post'].reactions);
  await assert.rejects(updateDoc(doc(owner, 'recommendations/post'), { ...catalog, itemName: 'Overwrite' }), denied);
  const exported = personalExport([{ id: 'open', item: { ...mbAlbum, image: 'https://example.test/omit' } },
    { id: 'legacy', item: album, note: 'Keep' }], [], []);
  assert.deepEqual(exported.library[0].item, mbAlbum);
  assert.equal(exported.library[1].item, undefined);
  assert.ok(!JSON.stringify(exported).includes(albumId));
  await exerciseCatalog(owner);
  assert.equal((await getDocFromServer(doc(owner, 'users/owner/private/contact'))).data().email, primaryEmail);
  await assert.rejects(getDocFromServer(doc(admin, 'users/owner/private/contact')), denied);
  await activateRules('firestore.migration-readonly.rules');
  await assert.rejects(updateDoc(doc(owner, libraryPath), { ...update, note: 'Should not persist' }), denied);
  assert.equal((await getDocFromServer(doc(owner, libraryPath))).data().note, 'New note after release');
  assert.equal((await read('users/owner')).email, undefined);
  console.log('Backup imported intact. Seven updates, three manual cases, stale-plan rejection, idempotence, catalog permissions and read-only rollback passed.');
}

try {
  await rehearse(process.argv[2]);
} finally {
  await Promise.all(clients.map(async ({ db, app }) => { await terminate(db); await deleteApp(app); }));
}
