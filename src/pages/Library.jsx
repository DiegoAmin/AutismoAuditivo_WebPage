import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { db, personalEnabled } from '../firebase/config.js';
import { AlbumRecord, AlbumRecordForm, LibraryEntry } from '../personal/Entries.jsx';
import { personalCollection } from '../personal/store';
import { personalExport } from '../personal/export.js';
import { displayMusic } from '../catalog/reference.ts';
import { useSpotifyMetadata } from '../catalog/useSpotifyMetadata';
import '../personal/library.css';

const views = [
  ['musica', 'Biblioteca'],
  ['wishlist', 'Wishlist'],
  ['diario', 'Diario musical'],
  ['coleccion', 'Colección física'],
  ['favoritos', 'Favoritos'],
];

function usePersonalEntries(uid, area) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => onSnapshot(personalCollection(db, uid, area), result => {
    setSnapshot({ entries: result.docs.map(record => ({ ...record.data(), id: record.id })), error: false });
  }, () => setSnapshot({ entries: [], error: true })), [uid, area]);
  return { entries: snapshot?.entries ?? [], ready: snapshot != null && !snapshot.error, error: snapshot?.error };
}

const byTitle = (a, b) => a.title.localeCompare(b.title, 'es');
const byRecent = (a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);

function MusicSection({ uid, entries, view }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const query = search.trim().toLocaleLowerCase('es');
  const shown = entries
    .filter(({ item, status }) => (!filter || status === filter)
      && `${item.name} ${item.artist ?? ''}`.toLocaleLowerCase('es').includes(query))
    .sort(byRecent);
  const empty = {
    musica: 'Aún no tienes música guardada.',
    wishlist: 'Aún no hay música en tu wishlist. Puedes mover una entrada desde Biblioteca.',
    favoritos: 'Edita una entrada de Biblioteca para marcarla como favorita.',
  };

  return (
    <section className="personal-section">
      {view === 'wishlist' && <h2>Música por escuchar</h2>}
      {entries.length > 0 && (
        <div className="personal-fields">
          <label>Buscar en esta lista
            <input className="input-field" type="search" value={search} onChange={e => setSearch(e.target.value)} />
          </label>
          {view === 'musica' && (
            <label>Estado
              <select className="input-field" value={filter} onChange={e => setFilter(e.target.value)}>
                <option value="">Todos</option>
                <option value="pending">Pendientes</option>
                <option value="listened">Escuchados</option>
              </select>
            </label>
          )}
        </div>
      )}
      {shown.length === 0 && <p className="muted">{entries.length ? 'Ninguna entrada coincide.' : empty[view]}</p>}
      {view === 'musica' && entries.length === 0 && (
        <div className="personal-actions">
          <Link className="text-link" to="/explore">Buscar música</Link>
          <Link className="text-link" to="/muro">Ver Bangers</Link>
        </div>
      )}
      {shown.map(entry => <LibraryEntry key={entry.id} uid={uid} entry={entry} />)}
    </section>
  );
}

function RecordSection({ uid, entries, albums, area, wanted = false }) {
  const [creating, setCreating] = useState(false);
  const diary = area === 'listeningDiary';
  const sorted = [...entries].sort(diary
    ? (a, b) => b.listenedOn.localeCompare(a.listenedOn) || byRecent(a, b)
    : byTitle);

  return (
    <section className="personal-section">
      {wanted && <h2>Ejemplares que buscas</h2>}
      {!creating && (
        <div className="personal-actions">
          <button className="foundation-button" type="button" onClick={() => setCreating(true)}>
            {diary ? 'Registrar escucha' : wanted ? 'Agregar a wishlist' : 'Agregar ejemplar'}
          </button>
        </div>
      )}
      {creating && (
        <div className="card personal-entry">
          <AlbumRecordForm uid={uid} area={area} albums={albums} wanted={wanted} onDone={() => setCreating(false)} />
        </div>
      )}
      {entries.length === 0 && (
        <p className="muted">
          {diary ? 'Aún no has registrado escuchas.' : wanted ? 'Aún no hay ejemplares en tu wishlist.' : 'Aún no has agregado ejemplares.'}
        </p>
      )}
      {sorted.map(entry => <AlbumRecord key={entry.id} uid={uid} area={area} albums={albums} entry={entry} />)}
    </section>
  );
}

function PersonalLibrary({ uid }) {
  const [params] = useSearchParams();
  const requestedView = params.get('vista');
  const view = views.some(([id]) => id === requestedView) ? requestedView : 'musica';
  const library = usePersonalEntries(uid, 'library');
  const diary = usePersonalEntries(uid, 'listeningDiary');
  const physical = usePersonalEntries(uid, 'physicalCollection');
  const metadata = useSpotifyMetadata([...library.entries.map(entry => entry.item),
    ...diary.entries.map(entry => entry.album), ...physical.entries.map(entry => entry.album)]);
  const music = library.entries.map(entry => ({ ...entry, item: displayMusic(entry.item, metadata) }));
  const resolvedRecord = entry => {
    if (!entry.album) return entry;
    const album = displayMusic(entry.album, metadata);
    return { ...entry, album, title: album.name, artist: album.artist ?? '' };
  };
  const albums = music.filter(({ item }) => item.kind === 'album');
  const shown = music.filter(entry => {
    if (view === 'favoritos') return entry.favorite;
    return view === 'wishlist' ? entry.status === 'wishlist' : entry.status !== 'wishlist';
  });
  const sources = [library, diary, physical];
  const canExport = sources.every(source => source.ready);
  const visibleSources = view === 'wishlist' ? [library, physical]
    : view === 'diario' ? [diary] : view === 'coleccion' ? [physical] : [library];
  const missing = visibleSources.some(source => source.error);

  function exportData() {
    const data = personalExport(library.entries, diary.entries, physical.entries);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'musique-biblioteca.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <nav className="personal-tabs" aria-label="Secciones de Biblioteca">
        {views.map(([id, label]) => (
          <Link key={id} to={id === 'musica' ? '/library' : `/library?vista=${id}`} aria-current={view === id ? 'page' : undefined}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="personal-toolbar">
        {canExport && (
          <p className="muted">{library.entries.length} en biblioteca · {diary.entries.length} en diario · {physical.entries.filter(entry => entry.status === 'owned').length} en colección</p>
        )}
        <button className="btn" type="button" disabled={!canExport} onClick={exportData}>Exportar JSON</button>
      </div>
      {missing && <p role="alert">No se pudieron cargar algunos registros.</p>}
      {visibleSources.some(source => !source.ready && !source.error) && <p role="status">Cargando…</p>}
      {library.ready && !['diario', 'coleccion'].includes(view) && <MusicSection key={`music-${view}`} uid={uid} entries={shown} view={view} />}
      {diary.ready && view === 'diario' && <RecordSection key="diary" uid={uid} area="listeningDiary" entries={diary.entries.map(resolvedRecord)} albums={albums} />}
      {physical.ready && ['coleccion', 'wishlist'].includes(view) && (
        <RecordSection key={`physical-${view}`} uid={uid} area="physicalCollection" albums={albums} wanted={view === 'wishlist'}
          entries={physical.entries.filter(entry => entry.status === (view === 'wishlist' ? 'wanted' : 'owned')).map(resolvedRecord)} />
      )}
    </>
  );
}

export default function Library() {
  const { user } = useAuth();
  return (
    <main className="page-container">
      <header className="section-hero">
        <h1>Biblioteca</h1>
        <p>Solo tú puedes ver y exportar tus registros.</p>
      </header>
      {personalEnabled && user ? <PersonalLibrary key={user.uid} uid={user.uid} /> : (
        <section className="card">
          <h2>La biblioteca personal aún no está disponible</h2>
          <Link className="text-link" to="/profile">Ver mis favoritos del perfil</Link>
        </section>
      )}
    </main>
  );
}
