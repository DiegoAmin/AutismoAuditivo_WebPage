export default function CatalogFeedback({ status, provider = 'MusicBrainz', retry }) {
  if (status === 'busy' || status === 'error') return (
    <p className="muted" role="alert">
      {status === 'busy' ? 'MusicBrainz está ocupado. Espera unos segundos.' : `No se pudo consultar ${provider}.`}
      {retry && <> <button type="button" className="text-link" onClick={retry}>Reintentar</button></>}
    </p>
  );
  if (status === 'empty') return <p className="muted" role="status">No se encontraron resultados.</p>;
  if (status === 'loading') return <p className="muted" role="status">Buscando…</p>;
  return null;
}
