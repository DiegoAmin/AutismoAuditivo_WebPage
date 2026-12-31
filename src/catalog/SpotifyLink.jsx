export default function SpotifyLink({ url }) {
  if (typeof url !== 'string' || !/^https:\/\/open\.spotify\.com\//i.test(url)) return null;
  return (
    <a className="spotify-attribution" href={url} target="_blank" rel="noreferrer" aria-label="Abrir en Spotify" onClick={event => event.stopPropagation()}>
      <img src="/spotify-logo.svg" width="72" alt="Spotify" />
    </a>
  );
}
