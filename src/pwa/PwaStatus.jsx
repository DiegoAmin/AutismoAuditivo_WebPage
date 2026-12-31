import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import './pwa.css';

function subscribeConnection(listener) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export default function PwaStatus() {
  const online = useSyncExternalStore(subscribeConnection, () => navigator.onLine);
  const [update, setUpdate] = useState(null);
  const [applying, setApplying] = useState(false);
  const [activationError, setActivationError] = useState(false);
  const applyTimer = useRef(null);
  const requestedReload = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    const container = navigator.serviceWorker;
    let controlled = !!container.controller;
    let disposed = false;
    let registration;
    let installing;
    let checkedAt = Date.now();

    function controllerChanged() {
      if (requestedReload.current) {
        clearTimeout(applyTimer.current);
        window.location.reload();
        return;
      }
      if (controlled) setUpdate({ worker: null });
      controlled = !!container.controller;
    }

    function installed() {
      if (installing?.state === 'installed' && container.controller) setUpdate({ worker: installing });
    }

    function followUpdate() {
      installing?.removeEventListener('statechange', installed);
      installing = registration.installing;
      installing?.addEventListener('statechange', installed);
      installed();
      if (registration.waiting) setUpdate({ worker: registration.waiting });
    }

    function checkOnReturn() {
      if (!registration || document.visibilityState !== 'visible' || !navigator.onLine
        || Date.now() - checkedAt < 30 * 60 * 1000) return;
      checkedAt = Date.now();
      void registration.update().catch(() => {});
    }

    container.addEventListener('controllerchange', controllerChanged);
    document.addEventListener('visibilitychange', checkOnReturn);
    container.register('/sw.js', { updateViaCache: 'none' }).then(result => {
      if (disposed) return;
      registration = result;
      registration.addEventListener('updatefound', followUpdate);
      followUpdate();
    }).catch(error => console.warn('No se pudo preparar el modo sin conexión.', error));

    return () => {
      disposed = true;
      clearTimeout(applyTimer.current);
      requestedReload.current = false;
      installing?.removeEventListener('statechange', installed);
      registration?.removeEventListener('updatefound', followUpdate);
      document.removeEventListener('visibilitychange', checkOnReturn);
      container.removeEventListener('controllerchange', controllerChanged);
    };
  }, []);

  function applyUpdate() {
    if (!update.worker || update.worker.state === 'activated') {
      window.location.reload();
      return;
    }
    requestedReload.current = true;
    setApplying(true);
    setActivationError(false);
    applyTimer.current = setTimeout(() => {
      requestedReload.current = false;
      setApplying(false);
      setActivationError(true);
    }, 10000);
    update.worker.postMessage({ type: 'ACTIVATE_UPDATE' });
  }

  return (
    <>
      {!online && <p className="pwa-notice" role="status">Sin conexión. Algunas funciones necesitan Internet.</p>}
      {update && (
        <section className="pwa-notice pwa-update" aria-label="Actualización de musique">
          <div role="status">
            <strong>Actualización disponible</strong>
            <p className="muted">Guarda tus cambios antes de recargar.</p>
            {activationError && <p>No se pudo activar la actualización. Inténtalo de nuevo.</p>}
          </div>
          <button className="foundation-button" type="button" disabled={applying || !online} onClick={applyUpdate}>
            {applying ? 'Actualizando…' : 'Actualizar y recargar'}
          </button>
        </section>
      )}
    </>
  );
}
