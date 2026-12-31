export default function CatalogFeedback({ status }) {
  if (status === 'error') return <p className="muted" role="alert">No se pudo consultar Spotify. Inténtalo de nuevo.</p>;
  if (status === 'empty') return <p className="muted" role="status">No se encontraron resultados.</p>;
  if (status === 'loading') return <p className="muted" role="status">Buscando…</p>;
  return null;
}
