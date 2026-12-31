export default function CatalogLink({ url }) {
  if (typeof url === 'string' && /^https:\/\/musicbrainz\.org\/(artist|release-group|recording)\/[a-f0-9-]{36}$/.test(url)) {
    return <a className="text-link" href={url} target="_blank" rel="noreferrer" onClick={event => event.stopPropagation()}>MusicBrainz</a>;
  }
  if (typeof url !== 'string' || !/^https:\/\/open\.spotify\.com\//i.test(url)) return null;
  return (
    <a className="spotify-attribution" href={url} target="_blank" rel="noreferrer" aria-label="Abrir en Spotify" onClick={event => event.stopPropagation()}>
      <img src="/spotify-logo.svg" width="72" alt="Spotify" />
    </a>
  );
}
