import { useEffect, useRef, useState } from 'react';
import { spotifyDiscoveryEnabled } from '../firebase/config';
import { useAuth } from '../context/useAuth';
import { searchMusic } from '../catalog/search';
import CatalogFeedback from '../catalog/CatalogFeedback.jsx';
import SaveMusicButton from '../personal/SaveMusicButton.jsx';
import SpotifyLink from '../catalog/SpotifyLink.jsx';

export default function Explore() {
  const { user } = useAuth();
  const [provider, setProvider] = useState(spotifyDiscoveryEnabled ? 'spotify' : 'musicbrainz');
  const [kind, setKind] = useState('track');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [status, setStatus] = useState('idle');
  const request = useRef(null);

  useEffect(() => () => request.current?.abort(), []);

  function resetSearch() {
    request.current?.abort();
    setStatus('idle');
    setResults(null);
  }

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
      const token = provider === 'musicbrainz' ? await user?.getIdToken() : undefined;
      const items = await searchMusic(kind, term, controller.signal, provider, token);
      if (controller.signal.aborted) return;
      setResults(items);
      setStatus(items.length ? 'ready' : 'empty');
    } catch (error) {
      if (!controller.signal.aborted) setStatus(error.message === 'busy' ? 'busy' : 'error');
    }
  }

  return (
    <main className="page-container">
      <header className="section-hero">
        <h1>Explorar</h1>
        <p>{spotifyDiscoveryEnabled ? 'Descubre música en Spotify. Busca en MusicBrainz para guardar en Biblioteca.' : 'Busca música en MusicBrainz y guarda tus selecciones en Biblioteca.'}</p>
      </header>
      <form className="card explore-form" onSubmit={handleSearch}>
        {spotifyDiscoveryEnabled && <label>Catálogo
          <select className="input-field" value={provider} onChange={event => {
            setProvider(event.target.value);
            setQuery('');
            resetSearch();
          }}>
            <option value="spotify">Spotify</option>
            <option value="musicbrainz">MusicBrainz</option>
          </select>
        </label>}
        <label>Tipo
          <select className="input-field" value={kind} onChange={event => { setKind(event.target.value); resetSearch(); }}>
            <option value="track">Canciones</option>
            <option value="album">Álbumes</option>
            <option value="artist">Artistas</option>
          </select>
        </label>
        <label>Búsqueda
          <input className="input-field" value={query} onChange={event => { setQuery(event.target.value); resetSearch(); }}
            type="search" placeholder="Título o nombre" minLength={2} maxLength={provider === 'spotify' ? 250 : 120} required />
        </label>
        <button className="foundation-button" type="submit">Buscar</button>
      </form>
      <CatalogFeedback status={status} provider={provider === 'spotify' ? 'Spotify' : 'MusicBrainz'} />
      {results?.length > 0 && (
        <ul className="search-results">
          {results.map((item, index) => (
            <li className="card search-result" key={`${item.provider}:${item.kind}:${item.id || item.url || index}`}>
              {item.image && <img src={item.image} width="56" height="56" loading="lazy" alt="" />}
              <div><strong>{item.name}</strong>{item.artist && <p className="muted">{item.artist}</p>}</div>
              <SpotifyLink url={item.url} />
              <SaveMusicButton item={item} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
