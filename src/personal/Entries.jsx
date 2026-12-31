import { useState } from 'react';
import { db } from '../firebase/config.js';
import { removePersonalEntry, saveDiaryEntry, savePhysicalEntry, updateLibraryEntry } from './store';

const libraryStatuses = {
  pending: 'Pendiente',
  listened: 'Escuchado',
  wishlist: 'Wishlist',
};
const musicKinds = { album: 'Álbum', track: 'Canción', artist: 'Artista' };

const dateFormatter = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' });

function formatDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
}

function useWrite() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function write(operation, onSuccess) {
    if (pending) return;
    setError('');
    setPending(true);
    try {
      await operation();
      onSuccess?.();
    } catch (failure) {
      setError(failure.code ? 'No se pudo guardar el cambio. Inténtalo de nuevo.' : failure.message);
    } finally {
      setPending(false);
    }
  }
  return { pending, error, write };
}

function EditActions({ pending, onCancel }) {
  return (
    <div className="personal-actions">
      <button className="foundation-button" type="submit" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
      <button className="btn" type="button" onClick={onCancel} disabled={pending}>Cancelar</button>
    </div>
  );
}

function EntryTitle({ item, title, artist }) {
  return (
    <div className="personal-entry-title">
      {item?.image && <img src={item.image} width="48" height="48" loading="lazy" alt="" />}
      <div>
        <h3>{title}</h3>
        {artist && <p className="muted">{artist}</p>}
      </div>
    </div>
  );
}

export function LibraryEntry({ uid, entry }) {
  const [editing, setEditing] = useState(false);
  const { pending, error, write } = useWrite();
  const { item } = entry;

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const rating = form.get('rating');
    void write(() => updateLibraryEntry(db, uid, entry.id, {
      status: form.get('status'),
      favorite: form.has('favorite'),
      rating: rating ? Number(rating) : null,
      note: form.get('note'),
    }), () => setEditing(false));
  }

  return (
    <article className="card personal-entry">
      <EntryTitle item={item} title={item.name} artist={item.artist} />
      <p className="muted">
        {musicKinds[item.kind]} · {libraryStatuses[entry.status]}
        {entry.rating != null && ` · ${entry.rating}/5`}
        {entry.favorite && ' · Favorito'}
      </p>
      {error && <p role="alert">{error}</p>}
      {editing ? (
        <form className="personal-form" onSubmit={submit}>
          <div className="personal-fields">
            <label>Estado
              <select className="input-field" name="status" defaultValue={entry.status}>
                {Object.entries(libraryStatuses).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </label>
            <label>Calificación
              <select className="input-field" name="rating" defaultValue={entry.rating ?? ''}>
                <option value="">Sin calificar</option>
                {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}/5</option>)}
              </select>
            </label>
          </div>
          <label className="personal-checkbox">
            <input name="favorite" type="checkbox" defaultChecked={entry.favorite} /> Marcar como favorito
          </label>
          <label>Nota privada
            <textarea className="textarea-field" name="note" maxLength={2000} defaultValue={entry.note} />
          </label>
          <EditActions pending={pending} onCancel={() => setEditing(false)} />
        </form>
      ) : (
        <>
          {entry.note && <p className="personal-note">{entry.note}</p>}
          <div className="personal-actions">
            <button className="btn" type="button" disabled={pending} onClick={() => setEditing(true)}>Editar</button>
            {item.url?.startsWith('https://') && <a className="text-link" href={item.url} target="_blank" rel="noreferrer">Abrir en {item.provider === 'spotify' ? 'Spotify' : 'el catálogo'}</a>}
            <button className="btn personal-remove" type="button" disabled={pending} onClick={() => {
              if (window.confirm('¿Quitar esta entrada de tu biblioteca?')) {
                void write(() => removePersonalEntry(db, uid, 'library', entry.id));
              }
            }}>Quitar</button>
          </div>
        </>
      )}
    </article>
  );
}

const physicalStatuses = { owned: 'En colección', wanted: 'Wishlist' };

export function AlbumRecordForm({ uid, area, albums, entry, wanted, onDone }) {
  const [source, setSource] = useState(entry?.album ? 'previous' : '');
  const { pending, error, write } = useWrite();
  const physical = area === 'physicalCollection';

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const album = source === 'previous' ? entry.album : albums.find(item => item.id === source)?.item ?? null;
    const details = {
      album,
      title: form.get('title') ?? '',
      artist: form.get('artist') ?? '',
      note: form.get('note'),
    };
    if (physical) {
      void write(() => savePhysicalEntry(db, uid, {
        ...details, status: form.get('status'), format: form.get('format'),
        edition: form.get('edition'), condition: form.get('condition'),
      }, entry?.id), onDone);
    } else {
      void write(() => saveDiaryEntry(db, uid, {
        ...details, listenedOn: form.get('listenedOn'),
      }, entry?.id), onDone);
    }
  }

  return (
    <form className="personal-form" onSubmit={submit}>
      {(albums.length > 0 || entry?.album) && (
        <label>Álbum
          <select className="input-field" value={source} onChange={event => setSource(event.target.value)} disabled={pending}>
            <option value="">Escribir los datos</option>
            {entry?.album && <option value="previous">{entry.album.name} · Selección guardada</option>}
            {albums.map(({ id, item }) => <option key={id} value={id}>{item.name}{item.artist && ` · ${item.artist}`}</option>)}
          </select>
        </label>
      )}
      {!source && (
        <div className="personal-fields">
          <label>Título
            <input className="input-field" name="title" maxLength={500} defaultValue={entry?.title} required />
          </label>
          <label>Artista
            <input className="input-field" name="artist" maxLength={500} defaultValue={entry?.artist} />
          </label>
        </div>
      )}
      {physical ? (
        <div className="personal-fields">
          <label>Estado
            <select className="input-field" name="status" defaultValue={entry?.status ?? (wanted ? 'wanted' : 'owned')}>
              {Object.entries(physicalStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Formato
            <input className="input-field" name="format" defaultValue={entry?.format} placeholder="Vinilo" maxLength={80} />
          </label>
          <label>Edición
            <input className="input-field" name="edition" defaultValue={entry?.edition} maxLength={160} />
          </label>
          <label>Condición
            <input className="input-field" name="condition" defaultValue={entry?.condition} maxLength={80} />
          </label>
        </div>
      ) : (
        <label>Fecha de escucha
          <input className="input-field" name="listenedOn" type="date" defaultValue={entry?.listenedOn} required />
        </label>
      )}
      <label>Nota privada
        <textarea className="textarea-field" name="note" maxLength={2000} defaultValue={entry?.note} />
      </label>
      {error && <p role="alert">{error}</p>}
      <EditActions pending={pending} onCancel={onDone} />
    </form>
  );
}

export function AlbumRecord({ uid, area, albums, entry }) {
  const [editing, setEditing] = useState(false);
  const { pending, error, write } = useWrite();
  const meta = area === 'listeningDiary'
    ? formatDate(entry.listenedOn)
    : [entry.format, entry.edition, entry.condition].filter(Boolean).join(' · ');

  return (
    <article className="card personal-entry">
      <EntryTitle item={entry.album} title={entry.title} artist={entry.artist} />
      {meta && <p className="muted">{meta}</p>}
      {error && <p role="alert">{error}</p>}
      {editing ? <AlbumRecordForm uid={uid} area={area} albums={albums} entry={entry} onDone={() => setEditing(false)} /> : (
        <>
          {entry.note && <p className="personal-note">{entry.note}</p>}
          <div className="personal-actions">
            <button className="btn" type="button" onClick={() => setEditing(true)} disabled={pending}>Editar</button>
            <button className="btn personal-remove" type="button" disabled={pending} onClick={() => {
              if (window.confirm('¿Quitar este registro?')) void write(() => removePersonalEntry(db, uid, area, entry.id));
            }}>Quitar</button>
          </div>
        </>
      )}
    </article>
  );
}
