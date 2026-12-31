import { useSyncExternalStore } from 'react';
import { installSnapshot, requestInstall, subscribeInstall } from './install';

function installationSteps() {
  if (/iPad|iPhone|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'En Safari, abre Compartir, elige Añadir a pantalla de inicio y activa Abrir como app web si aparece.';
  }
  if (/Android/i.test(navigator.userAgent)) {
    return 'En el menú del navegador, elige Instalar aplicación o Añadir a pantalla de inicio.';
  }
  return 'Usa el icono de instalación de la barra de direcciones o la opción de instalación del menú del navegador.';
}

export default function InstallApp() {
  const { installed, prompt } = useSyncExternalStore(subscribeInstall, installSnapshot);
  if (installed || !import.meta.env.PROD) return null;
  return (
    <div className="pwa-install">
      {prompt ? (
        <button className="btn" type="button" onClick={() => { void requestInstall().catch(() => {}); }}>
          Instalar aplicación
        </button>
      ) : (
        <details>
          <summary>Cómo instalar musique.</summary>
          <p className="muted">{installationSteps()}</p>
        </details>
      )}
    </div>
  );
}
