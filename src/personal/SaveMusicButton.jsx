import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { db, personalEnabled } from '../firebase/config.js';
import { musicBrainzSelection } from '../catalog/musicbrainz';
import { saveMusic } from './store';

export default function SaveMusicButton({ item }) {
  const { user } = useAuth();
  const [result, setResult] = useState(null);
  if (!personalEnabled || !user || !musicBrainzSelection(item)) return null;
  const status = result?.uid === user.uid ? result.status : 'idle';

  async function save() {
    setResult({ uid: user.uid, status: 'saving' });
    try {
      const created = await saveMusic(db, user.uid, item);
      setResult({ uid: user.uid, status: created ? 'saved' : 'existing' });
    } catch {
      setResult({ uid: user.uid, status: 'error' });
    }
  }

  return (
    <div>
      {status === 'saved' || status === 'existing' ? (
        <p role="status"><Link className="text-link" to="/library">
          {status === 'saved' ? 'Guardado en Biblioteca' : 'Ya está en Biblioteca'}
        </Link></p>
      ) : (
        <button className="btn" type="button" onClick={save} disabled={status === 'saving'}>
          {status === 'saving' ? 'Guardando…' : 'Guardar en Biblioteca'}
        </button>
      )}
      {status === 'error' && <p role="alert">No se pudo guardar. Inténtalo de nuevo.</p>}
    </div>
  );
}
