# Voyager Musique

Voyager Musique se muestra como **musique.** y aloja a la comunidad Autismo Auditivo. La aplicación usa React, Vite, React Router, Firebase Auth, Firestore y una función de Vercel para buscar en Spotify. TypeScript se incorpora por módulos.

## Cambios de Foundation

- Navegación adaptable con Inicio, Explorar, Comunidad, Biblioteca y Perfil. Los enlaces anteriores siguen disponibles.
- Tres atmósferas seleccionables desde Perfil, con preferencia local por cuenta y sincronización en el entorno de emuladores.
- Búsqueda en Explorar y corrección de los iconos del manifiesto. Biblioteca anticipa el espacio personal de una fase posterior.

## Desarrollo local

Instala las dependencias con `npm ci`. Con Firebase CLI y Java disponibles, inicia los emuladores con el proyecto de demostración.

```sh
firebase emulators:start --only auth,firestore --project demo-musique --config firebase.emulator.json
```

En otra terminal, ejecuta `npm run dev`. El botón de acceso abre el proveedor Google simulado por Auth Emulator. Usa cuentas y datos ficticios. Para poblar la comunidad, puedes importar tus propios datos de prueba con `--import`. Las reglas del emulador permiten leer esos datos como miembro y escribir el progreso y la atmósfera del propietario. Las demás escrituras comunitarias quedan reservadas para las pruebas de la siguiente fase.

El frontend local y los builds de preview apuntan a los emuladores en `127.0.0.1`. La búsqueda necesita una respuesta simulada o un entorno de desarrollo de Spotify aislado con la función Vercel disponible en la misma URL. Vite por sí solo sirve el frontend.

## Validación

```sh
npm run lint
npm run typecheck
npm run build
npm run preview
```

Si el sandbox de Windows bloquea la carga de la configuración, usa `npm run build -- --configLoader native`. Para medir el JavaScript inicial, suma el script de entrada y cualquier `modulepreload` de `dist/index.html`. Usa el mismo Node, Vite y método de compresión al comparar.

## Entornos y preferencias

El build usa la configuración histórica de Firebase únicamente cuando Vercel indica `VERCEL_ENV=production`. Mantén activadas las variables de sistema de Vercel para el despliegue aprobado. Los previews remotos usan el cliente de emuladores y están pensados para pruebas con emuladores accesibles desde el navegador. El preview de Foundation se valida localmente.

La atmósfera se guarda por UID en el dispositivo. En emuladores también se sincroniza en `users/{uid}/preferences/appearance`. Habilitar `VITE_FIREBASE_THEME_SYNC=true` en producción queda condicionado a revisar y desplegar reglas de acceso por propietario en una fase autorizada. `firestore.emulator.rules` es un prototipo exclusivo para datos de prueba. La configuración y las reglas reales no se gestionan desde este archivo.

Consulta [PRODUCT_SPEC.md](PRODUCT_SPEC.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) y [ROADMAP.md](ROADMAP.md) para el alcance de producto y los pasos de la siguiente fase.
