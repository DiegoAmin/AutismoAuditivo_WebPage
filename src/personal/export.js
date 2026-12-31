function recordDetails(entry) {
  const { id, note, createdAt, updatedAt } = entry;
  return { id, note, createdAt, updatedAt };
}

function manualAlbum(entry) {
  return entry.album ? {} : { title: entry.title, artist: entry.artist };
}

export function personalExport(library, diary, physical) {
  return {
    version: 2,
    library: library.map(entry => ({
      ...recordDetails(entry), kind: entry.item.kind, status: entry.status, favorite: entry.favorite, rating: entry.rating,
    })),
    listeningDiary: diary.map(entry => ({ ...recordDetails(entry), ...manualAlbum(entry), listenedOn: entry.listenedOn })),
    physicalCollection: physical.map(entry => ({
      ...recordDetails(entry), ...manualAlbum(entry), status: entry.status,
      format: entry.format, edition: entry.edition, condition: entry.condition,
    })),
  };
}
