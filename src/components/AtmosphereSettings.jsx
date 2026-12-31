import { atmospheres } from '../design/atmospheres';
import { useTheme } from '../context/useTheme.js';

export function AtmosphereSettings() {
  const { atmosphere, chooseAtmosphere, syncStatus, canSync } = useTheme();
  const messages = {
    saving: 'Guardada en este dispositivo. Sincronización pendiente.',
    saved: 'Atmósfera guardada en tu perfil.',
    local: 'Atmósfera guardada en este dispositivo.',
  };

  return (
    <section className="card atmosphere-settings" aria-labelledby="atmosphere-heading">
      <h2 id="atmosphere-heading">Atmósfera</h2>
      <div className="atmosphere-options" role="group" aria-label="Elegir atmósfera">
        {Object.entries(atmospheres).map(([id, label]) => (
          <button key={id} type="button" className="atmosphere-option" data-swatch={id}
            aria-pressed={atmosphere === id} onClick={() => chooseAtmosphere(id)}>
            <span className="atmosphere-swatch" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <p className="muted" role="status">{messages[syncStatus] || (!canSync && 'Preferencia de este dispositivo.')}</p>
    </section>
  );
}
