import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { communitySessionsEnabled, db } from '../firebase/config.js';

const sessionDate = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long',
  timeZone: 'America/Mexico_City',
});

export default function SessionHistory() {
  const [sessions, setSessions] = useState(null);
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!communitySessionsEnabled) return;
    const fail = () => setError('No se pudo cargar el historial de sesiones.');
    const stopSessions = onSnapshot(query(collection(db, 'weeklySessions'), orderBy('startedAt', 'desc')), snapshot => {
      setSessions(snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id })));
    }, fail);
    const stopCurrent = onSnapshot(doc(db, 'globals', 'general'), snapshot => {
      setSelection(snapshot.data() ?? null);
    }, fail);
    return () => { stopSessions(); stopCurrent(); };
  }, []);

  return (
    <main className="page-container">
      <header className="section-hero">
        <h1>Sesiones semanales</h1>
        <p>Las selecciones de Autismo Auditivo y sus reseñas.</p>
      </header>
      {communitySessionsEnabled && (
        <>
          {error && <p role="alert">{error}</p>}
          {!error && !sessions && <p role="status">Cargando sesiones…</p>}
          {sessions?.length === 0 && <p>Aún no hay sesiones registradas.</p>}
          <div className="section-grid">
            {sessions?.map(session => (
              <Link key={session.id} className="card section-link" to={`/reviews?session=${session.id}`}>
                <h2>{session.name}</h2>
                {session.startedAt && <p>{sessionDate.format(session.startedAt.toDate())}</p>}
                {session.id === selection?.sessionId && <p>Sesión actual</p>}
                <span aria-hidden="true">↗</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <section style={{ marginTop: '1.5rem' }}>
        <h2>Archivo anterior</h2>
        <p>Semana desconocida para las selecciones sin una sesión registrada.</p>
        <div className="section-grid">
          {selection?.legacySelection?.name && (
            <Link className="card section-link" to={`/reviews?${new URLSearchParams({ legacy: '1', artist: selection.legacySelection.name })}`}>
              <h3>{selection.legacySelection.name}</h3>
              <p>Última selección del archivo anterior</p>
            </Link>
          )}
          <Link className="card section-link" to="/reviews?legacy=1"><h3>Reseñas anteriores</h3></Link>
          <Link className="card section-link" to="/lists"><h3>Historial de artistas</h3></Link>
        </div>
      </section>
    </main>
  );
}
