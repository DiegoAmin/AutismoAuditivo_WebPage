import { musicBrainzSelection } from '../catalog/musicbrainz.ts';

function recordDetails(entry) {
  const { id, note, createdAt, updatedAt } = entry;
  return { id, note, createdAt, updatedAt };
}

function manualAlbum(entry) {
  const album = musicBrainzSelection(entry.album);
  return album ? { album } : entry.album ? {} : { title: entry.title, artist: entry.artist };
}

export function personalExport(library, diary, physical) {
  return {
    version: 3,
    library: library.map(entry => {
      const item = musicBrainzSelection(entry.item);
      return {
        ...recordDetails(entry), kind: entry.item.kind, ...(item && { item }),
        status: entry.status, favorite: entry.favorite, rating: entry.rating,
      };
    }),
    listeningDiary: diary.map(entry => ({ ...recordDetails(entry), ...manualAlbum(entry), listenedOn: entry.listenedOn })),
    physicalCollection: physical.map(entry => ({
      ...recordDetails(entry), ...manualAlbum(entry), status: entry.status,
      format: entry.format, edition: entry.edition, condition: entry.condition,
    })),
  };
}
