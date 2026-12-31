import { useEffect, useRef, useState } from 'react';
import { searchMusic } from '../catalog/search';

export default function Explore() {
  const [kind, setKind] = useState('track');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [status, setStatus] = useState('idle');
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  async function handleSearch(event) {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 2) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    setResults(null);
    try {
      const items = await searchMusic(kind, term, controller.signal);
      if (controller.signal.aborted) return;
      setResults(items);
      setStatus('done');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    }
  }

  return (
    <main className="page-container">
      <header className="section-hero">
        <h1>Explorar</h1>
        <p>Busca canciones, álbumes y artistas en Spotify.</p>
      </header>
      <form className="card explore-form" onSubmit={handleSearch}>
        <label>Tipo
          <select className="input-field" value={kind} onChange={event => setKind(event.target.value)}>
            <option value="track">Canciones</option>
            <option value="album">Álbumes</option>
            <option value="artist">Artistas</option>
          </select>
        </label>
        <label>Búsqueda
          <input className="input-field" value={query} onChange={event => setQuery(event.target.value)}
            type="search" placeholder="Título o nombre" minLength={2} required />
        </label>
        <button className="foundation-button" type="submit">Buscar</button>
      </form>
      {status === 'loading' && <p className="muted" role="status">Buscando…</p>}
      {status === 'error' && <p className="muted" role="alert">No se pudo consultar Spotify. Inténtalo de nuevo.</p>}
      {results?.length === 0 && <p className="muted" role="status">No se encontraron resultados.</p>}
      {results?.length > 0 && (
        <ul className="search-results">
          {results.map((item, index) => (
            <li className="card search-result" key={item.id || item.url || `${item.name}-${index}`}>
              {item.image && <img src={item.image} width="56" height="56" loading="lazy" alt="" />}
              <div><strong>{item.name}</strong>{item.artist && <p className="muted">{item.artist}</p>}</div>
              {item.url?.startsWith('https://open.spotify.com/') && (
                <a className="text-link" href={item.url} target="_blank" rel="noreferrer">Abrir en Spotify</a>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
