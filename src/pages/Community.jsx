import { Link } from 'react-router-dom';
import { communityNavigation } from '../navigation';

export default function Community() {
  return (
    <main className="page-container">
      <header className="section-hero">
        <p className="section-kicker">Autismo Auditivo</p>
        <h1>Comunidad</h1>
        <p>El espacio para descubrir, escuchar y compartir música en grupo.</p>
      </header>
      <div className="section-grid">
        {communityNavigation.map(item => (
          <Link key={item.to} className="card section-link" to={item.to}>
            <h2>{item.label}</h2>
            <p>{item.description}</p>
            <span aria-hidden="true">↗</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
