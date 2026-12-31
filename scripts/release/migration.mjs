import { createHash } from 'node:crypto';

const str = value => ({ stringValue: value });
const map = fields => ({ mapValue: { fields } });
const text = value => value?.stringValue;
const fieldsOf = value => value?.mapValue?.fields ?? {};
const idPattern = /^[A-Za-z0-9]{22}$/;
const historical = kind => ({ provider: str('historical'), kind: str(kind) });
const snapshotFields = new Set(['provider', 'kind', 'id', 'name', 'artist', 'image', 'url']);

export const inventoryQueries = [
  ['users', ['email', 'showcaseTrack', 'topTracks', 'topAlbums']],
  ['reviews', ['favoriteTracks', 'favoriteAlbum']],
  ['recommendations', ['type', 'catalogIdentity', 'itemName', 'artistName', 'imageUrl', 'spotifyUrl']],
  ['artists', ['spotifyImage', 'spotifyUrl']],
  ['globals', ['spotifyImage', 'spotifyUrl', 'legacySelection.spotifyImage', 'legacySelection.spotifyUrl']],
  ['weeklySessions', ['spotifyImage', 'spotifyUrl']],
  ['library', ['item'], true],
  ['listeningDiary', ['album', 'title', 'artist'], true],
  ['physicalCollection', ['album', 'title', 'artist'], true],
];

function idFromLink(value, kind) {
  const match = text(value)?.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(artist|album|track)\/([A-Za-z0-9]{22})(?:[/?#]|$)/);
  return match && (!kind || match[1] === kind) ? match[2] : undefined;
}

function reference(fields, kind) {
  const provider = text(fields.provider);
  const knownKind = text(fields.kind);
  if (!['artist', 'album', 'track'].includes(kind) || (provider && provider !== 'spotify')
    || (knownKind && knownKind !== kind)) return null;
  const fromLink = idFromLink(fields.url, kind);
  const stored = text(fields.id);
  if (fields.url && text(fields.url) && !fromLink) return null;
  if ((stored && !idPattern.test(stored)) || (stored && fromLink && stored !== fromLink)) return null;
  const id = fromLink ?? (provider === 'spotify' ? stored : undefined);
  return id ? { provider: str('spotify'), kind: str(kind), id: str(id) } : null;
}

function classifySelection(value, kind) {
  if (!value || 'nullValue' in value) return {};
  const fields = fieldsOf(value);
  const provider = text(fields.provider);
  if (provider && provider !== 'spotify') return {};
  if (!value.mapValue || Object.keys(fields).some(key => !snapshotFields.has(key))) return { review: 'unexpected-selection-shape' };
  const ref = reference(fields, kind ?? text(fields.kind));
  if (!ref) return { review: 'missing-or-conflicting-spotify-id' };
  return { next: map(historical(text(ref.kind))) };
}

function setPath(fields, path, value) {
  const [head, ...tail] = path.split('.');
  if (tail.length) {
    fields[head] ??= map({});
    setPath(fields[head].mapValue.fields, tail.join('.'), value);
  } else if (value !== undefined) {
    fields[head] = value;
  }
}

function patch(document, changes) {
  const fields = {};
  for (const [path, value] of changes) setPath(fields, path, value);
  return {
    update: { name: document.name, fields },
    updateMask: { fieldPaths: [...changes.keys()].sort() },
    currentDocument: { updateTime: document.updateTime },
  };
}

export function planMigration(documents, contacts = new Map()) {
  const jobs = [];
  const manual = [];
  const counts = Object.fromEntries(inventoryQueries.map(([name]) => [name, { examined: 0, changes: 0, review: 0 }]));
  for (const doc of [...documents].sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = doc.name.split('/documents/')[1];
    const parts = relative?.split('/') ?? [];
    const collection = parts.at(-2);
    if (!Object.hasOwn(counts, collection)
      || !(parts.length === 2 || (parts.length === 4 && parts[0] === 'users'))) continue;
    counts[collection].examined++;
    const data = doc.fields ?? {};
    const changes = new Map();
    const writeBefore = [];
    const issues = [];
    const review = (field, reason) => issues.push({ field, reason });
    const selection = (field, kind) => {
      const result = classifySelection(data[field], kind);
      if (result.review) review(field, result.review);
      if (result.next) changes.set(field, result.next);
    };
    const selections = (field, kind) => {
      if (!data[field]) return;
      if (!data[field].arrayValue) return review(field, 'unexpected-list-shape');
      let changed = false;
      const values = (data[field].arrayValue.values ?? []).map((item, index) => {
        const result = classifySelection(item, kind);
        if (result.review) review(`${field}[${index}]`, result.review);
        changed ||= Boolean(result.next);
        return result.next ?? item;
      });
      if (changed) changes.set(field, { arrayValue: { values } });
    };
    const artistSource = (record, path = '') => {
      const link = record.spotifyUrl;
      const image = record.spotifyImage;
      if (link && !('nullValue' in link) && text(link) !== '') {
        if (idFromLink(link, 'artist')) changes.set(`${path}spotifyUrl`, undefined);
        else review(`${path}spotifyUrl`, 'unverified-artist-link');
      }
      if (image && !('nullValue' in image) && text(image) !== '') {
        if (/^https:\/\/(?:i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)\//i.test(text(image) ?? '')) {
          changes.set(`${path}spotifyImage`, undefined);
        } else review(`${path}spotifyImage`, 'unverified-artist-image');
      }
    };

    switch (collection) {
      case 'users': {
        if (Object.hasOwn(data, 'email')) {
          const email = text(data.email);
          const name = `${doc.name}/private/contact`;
          const existing = contacts.get(name);
          const previousEmail = text(existing?.fields?.email);
          if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
            review('email', 'invalid-public-email');
          } else if (existing?.fields?.email && previousEmail !== email) {
            review('email', 'private-email-conflict');
          } else {
            writeBefore.push({
              update: { name, fields: { email: data.email } },
              updateMask: { fieldPaths: ['email'] },
              currentDocument: existing ? { updateTime: existing.updateTime } : { exists: false },
            });
            changes.set('email', undefined);
          }
        }
        selection('showcaseTrack', 'track');
        selections('topTracks', 'track');
        selections('topAlbums', 'album');
        break;
      }
      case 'reviews':
        selections('favoriteTracks', 'track');
        selection('favoriteAlbum', 'album');
        break;
      case 'recommendations': {
        const kind = text(data.type);
        const identity = fieldsOf(data.catalogIdentity);
        const source = text(identity.provider);
        if (source && source !== 'spotify') {
          if (['musicbrainz', 'historical'].includes(source) && (text(data.spotifyUrl) || text(data.imageUrl))) {
            review('catalogIdentity', 'unexpected-provider-fields');
          }
          break;
        }
        const ref = ['track', 'album'].includes(kind) && reference({ ...identity, url: data.spotifyUrl }, kind);
        if (!ref || Object.keys(identity).some(key => !['provider', 'id'].includes(key))
          || ['itemName', 'artistName', 'imageUrl', 'spotifyUrl'].some(key => data[key] && text(data[key]) === undefined)) {
          review('catalogIdentity', 'unverified-recommendation-origin');
          break;
        }
        changes.set('catalogIdentity', map({ provider: str('historical') }));
        for (const key of ['itemName', 'artistName', 'imageUrl', 'spotifyUrl']) changes.set(key, str(''));
        break;
      }
      case 'artists':
      case 'weeklySessions':
        artistSource(data);
        break;
      case 'globals':
        if (parts[1] !== 'general') break;
        artistSource(data);
        artistSource(fieldsOf(data.legacySelection), 'legacySelection.');
        break;
      case 'library':
        selection('item');
        break;
      case 'listeningDiary':
      case 'physicalCollection': {
        const album = classifySelection(data.album, 'album');
        if (album.review) review('album', album.review);
        if (album.next) {
          const source = fieldsOf(data.album);
          const hasManualLabel = ['title', 'artist'].some(key => data[key] && text(data[key]) !== ''
            && text(data[key]) !== text(source[key === 'title' ? 'name' : 'artist']));
          if (hasManualLabel) review('album', 'linked-record-has-possibly-authored-label');
          else {
            changes.set('album', album.next);
            changes.set('title', str(''));
            changes.set('artist', str(''));
          }
        }
        break;
      }
    }
    if (issues.length) {
      counts[collection].review++;
      manual.push({ document: relative, issues });
    }
    if (changes.size) {
      counts[collection].changes++;
      jobs.push({ writes: [...writeBefore, patch(doc, changes)] });
    }
  }
  return { counts, jobs, manual };
}

export function planDigest(plan) {
  const canonical = JSON.stringify([plan.jobs, plan.manual], (_key, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return createHash('sha256').update(canonical).digest('hex');
}
