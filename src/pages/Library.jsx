import { Link } from 'react-router-dom';

export default function Library() {
  return (
    <main className="page-container">
      <header className="section-hero">
        <h1>Biblioteca</h1>
        <p>Tu espacio para guardar música y llevar un registro de lo que escuchas.</p>
      </header>
      <section className="card">
        <h2>La biblioteca personal aún no está disponible</h2>
        <p className="muted">Mientras tanto, puedes consultar tus favoritos desde el perfil.</p>
        <Link className="text-link" to="/profile">Ver mis favoritos</Link>
      </section>
    </main>
  );
}
