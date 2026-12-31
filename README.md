# Voyager Musique

Voyager Musique se muestra como **musique.** y aloja a la comunidad Autismo Auditivo. La aplicación usa React, Vite, React Router, Firebase Auth, Firestore y funciones de Vercel para Spotify y MusicBrainz. TypeScript se incorpora por módulos.

**v2.0.0 está en preparación.** Consulta el [changelog](CHANGELOG.md), la [propuesta de integración](https://github.com/DiegoAmin/AutismoAuditivo_WebPage/pull/4) y los [criterios de lanzamiento](ROADMAP.md#release-readiness).

## Cambios de Foundation

- Navegación adaptable con Inicio, Explorar, Comunidad, Biblioteca y Perfil. Los enlaces anteriores siguen disponibles.
- Tres atmósferas seleccionables desde Perfil, con preferencia local por cuenta y sincronización en el entorno de emuladores.
- Búsqueda en Explorar y corrección de los iconos del manifiesto.

## Cambios de Comunidad

- Al coronar un artista en la Ruleta se abre una sesión con progreso y reseñas propios. El historial enlaza a cada foro y conserva un acceso separado a las reseñas anteriores con semana desconocida.
- Las respuestas y reacciones de Foro, y las reacciones de Bangers, se actualizan desde la versión vigente de la publicación. Editar una reseña conserva sus interacciones.
- El catálogo identifica cada resultado por proveedor y tipo, con ID de origen cuando está disponible. Spotify ofrece descubrimiento. El flujo de MusicBrainz permite guardar selecciones en Firestore. `/api/spotify` conserva sus parámetros y formatos de respuesta.

## Cambios de Personal

- Desde Explorar o Bangers puedes guardar canciones y álbumes en Biblioteca. Edita el estado, la calificación, la nota privada o la marca de favorito. Wishlist reúne la música y los ejemplares que quieres conseguir.
- El Diario musical registra escuchas con una fecha explícita. La Colección física admite ejemplares manuales o vinculados a un álbum guardado, con formato, edición, condición y nota opcionales.
- El botón **Exportar JSON** descarga música guardada, diario y colección, incluidas las entradas de Wishlist y Favoritos. Las búsquedas distinguen los fallos de Spotify de una búsqueda completada sin coincidencias.

## Cambios de PWA

- Instalación en modo independiente con iconos para Chromium y Safari. En Android y escritorio usa el aviso de instalación o el menú del navegador. En Safari de iPhone o iPad usa **Compartir → Añadir a pantalla de inicio**, y activa **Abrir como app web** si aparece. [Guía de Apple](https://support.apple.com/en-gb/guide/iphone/iphea86e5236/27/ios/27) · [Guía de instalación para PWA](https://web.dev/learn/pwa/installation)
- Tras una primera visita, el service worker puede mostrar una pantalla sin conexión con la última atmósfera del dispositivo y un botón para reintentar la misma ruta. Una pestaña abierta también indica cuándo pierde la conexión.
- La caché de la PWA contiene la pantalla offline, los tokens visuales y el logotipo público. Las navegaciones y solicitudes de datos se hacen por red. La pantalla offline no carga Biblioteca, sesiones, datos autenticados ni sincroniza cambios.
- Cuando hay una versión nueva, guarda tus cambios antes de pulsar **Actualizar y recargar**. Las demás pestañas pueden seguir abiertas y recargarse cuando corresponda.
- Puedes guardar artistas desde Explorar. Biblioteca usa la misma identidad de catálogo para artistas, canciones y álbumes. Diario y Colección siguen usando álbumes.

## Desarrollo local

Instala las dependencias con `npm ci`. Con Firebase CLI y Java disponibles, inicia los emuladores con el proyecto de demostración.

```sh
firebase emulators:start --only auth,firestore --project demo-musique --config firebase.emulator.json
```

En otra terminal, ejecuta `npm run dev`. El botón de acceso abre el proveedor Google simulado por Auth Emulator. Usa cuentas y datos ficticios. Puedes importar datos de prueba con `--import`. Las reglas del emulador limitan las escrituras comunitarias según la autoría o el rol y reservan los datos personales al UID propietario.

El frontend local y los builds de preview apuntan a los emuladores en `127.0.0.1`. Vite por sí solo sirve el frontend. Para buscar con los emuladores, usa Vercel CLI en desarrollo local o respuestas simuladas. La función de MusicBrainz necesita Firestore local en el mismo equipo y un token de Auth Emulator.

## Validación

```sh
npm run lint
npm run typecheck
npm run build
npm run preview
```

Si el sandbox de Windows bloquea la carga de la configuración, usa `npm run build -- --configLoader native`. Para medir el JavaScript inicial, suma el script de entrada y cualquier `modulepreload` de `dist/index.html`. Usa el mismo Node, Vite y método de compresión al comparar.

El service worker se genera en `npm run build` y se registra en `npm run preview` o en un sitio servido por HTTPS. Usa `127.0.0.1` para probarlo en el equipo de desarrollo. Abre primero la aplicación con conexión, luego activa **Offline** en las herramientas del navegador y recarga una ruta interna. Al volver a conectar, **Reintentar** abre esa misma ruta. En **Cache Storage**, la caché `musique-offline-*` debe contener únicamente `offline.html`, `atmosphere-tokens.css` y `AA_logo.svg`.

## Entornos y preferencias

El build usa la configuración histórica de Firebase únicamente cuando Vercel indica `VERCEL_ENV=production`. Mantén activadas las variables de sistema de Vercel para el despliegue aprobado. Un preview remoto apunta al `127.0.0.1` del dispositivo que lo abre. Un enlace de Vercel por sí solo no ofrece Auth, Firestore ni datos de prueba, y el navegador puede restringir el acceso desde HTTPS a servicios locales. Para probar los flujos usa `npm run preview` y los emuladores en el mismo equipo. Un preview remoto utilizable por el equipo requiere un entorno de pruebas aislado accesible desde el navegador.

La atmósfera se guarda por UID en el dispositivo. En emuladores también se sincroniza en `users/{uid}/preferences/appearance`. Habilitar `VITE_FIREBASE_THEME_SYNC=true` en producción queda condicionado a revisar y desplegar reglas de acceso por propietario en una fase autorizada. `firestore.rules` es el candidato común para emuladores y una publicación autorizada. Su presencia en Git no cambia las reglas activas.

Las nuevas sesiones se habilitan automáticamente en emuladores. En producción, `VITE_COMMUNITY_SESSIONS=true` requiere revisar y compatibilizar las reglas de acceso reales, preparar la recuperación y asignar el *custom claim* `admin: true` a los administradores mediante un entorno autorizado. Las reglas de prueba usan ese claim y datos sintéticos. La sesión y `globals/general` se escriben juntas. Al registrar la primera sesión se conserva la selección anterior con semana desconocida. Las sesiones nuevas guardan el progreso por UID en `weeklySessions/{id}/progress` y las reseñas mantienen su colección con un `sessionId`. Los documentos anteriores conservan sus identificadores.

La prueba enfocada se ejecuta con `node --test tests/community.test.mjs` (Node 22.18 o posterior) contra una instancia desechable del emulador de Firestore. Usa el proyecto `demo-musique-community-test`, el puerto `8180` y `firestore.rules`.

Personal se habilita en emuladores. Para activar `VITE_PERSONAL=true` en producción, verifica primero las reglas reales para `users/{uid}/library`, `listeningDiary` y `physicalCollection`, el campo opcional `catalogIdentity` de Bangers y ejecutar la migración autorizada. El himno, los tops y las selecciones guardables utilizan MusicBrainz para nuevas escrituras.

La biblioteca deduplica por proveedor, tipo y MBID. Se puede guardar desde Explorar en el catálogo MusicBrainz y desde Bangers vinculados a ese catálogo. El JSON v3 incluye contenido aportado por el usuario y datos principales de MusicBrainz (nombre, crédito, tipo y MBID). Spotify responde sin caché y conserva atribución y enlace en la vista de descubrimiento. Sus resultados permanecen en esa vista sin enviarse a MusicBrainz ni exportarse. Las escuchas distintas pueden compartir álbum y fecha. [Licencia CC0 de datos principales](https://musicbrainz.org/doc/About/Data_License)

MusicBrainz busca artistas, grupos de lanzamientos y grabaciones. La función identifica a Voyager Musique en el agente de usuario y usa una reserva compartida en Firestore para espaciar consultas. Devuelve un estado de espera si la reserva está ocupada. Firebase valida el token. MusicBrainz recibe la consulta y el agente de usuario. Las respuestas privadas de la API quedan fuera de la caché de la PWA. Respeta las condiciones para uso no comercial o gestiona el plan correspondiente. [API y límites de MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting)

Para validar Personal, inicia un emulador de Firestore desechable con `firestore.rules`, el proyecto `demo-musique-personal-test` y el puerto `8280`. Ejecuta `node --test tests/personal.test.mjs` con Node 22.18 o posterior.

## Activación en Vercel

El proyecto consultado usa Vite y Node.js 24. `vercel.json` fija la salida en `dist`, pide revalidar `sw.js` y deshabilita los despliegues automáticos de la rama de integración `feat/musique-pwa`. Antes de publicar, confirma en Vercel la rama de producción y que **System Environment Variables** esté habilitado para proporcionar `VERCEL_ENV`. Las variables de activación `VITE_*` se leen durante el build. [Variables de sistema](https://vercel.com/docs/environment-variables/system-environment-variables) · [Variables por entorno](https://vercel.com/docs/environment-variables) · [Despliegues por rama](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

| Variables | Configuración prevista |
|---|---|
| `VITE_API_KEY`, `VITE_AUTH_DOMAIN`, `VITE_PROJECT_ID`, `VITE_STORAGE_BUCKET`, `VITE_MESSAGING_SENDER_ID`, `VITE_APP_ID` | Configuración web del proyecto Firebase aprobado. Estas variables son visibles en el cliente cuando se incorporan al build. |
| `VITE_SPOTIFY_DISCOVERY_ENABLED` | `true` en Production tras confirmar con Spotify el uso junto a MusicBrainz. Activa Spotify como buscador inicial y habilita `/api/spotify`. |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Credenciales sensibles de servidor para `/api/spotify`. Verifica el aislamiento de los entornos antes de habilitar previews con Spotify. |
| `VITE_FIREBASE_THEME_SYNC` | Mantener ausente o en `false` hasta validar las reglas privadas de preferencias. |
| `VITE_COMMUNITY_SESSIONS` | Mantener ausente o en `false` hasta validar reglas, compatibilidad con clientes anteriores y claims de administración. |
| `VITE_PERSONAL` | Mantener ausente o en `false` hasta validar la privacidad por UID y resolver la retención de metadatos. |

El inventario de Vercel mostró las seis claves de Firebase y las dos de Spotify con alcance Production y Preview. No se consultaron los valores. Las banderas de activación anteriores a MusicBrainz no figuraron en el listado visible. Configura los valores de producción y cualquier entorno aislado solo en la ventana de lanzamiento aprobada. Los flags por sí solos no resuelven las reglas de escritura vigentes ni la persistencia de metadatos en flujos heredados.

El [procedimiento de release](RELEASE.md) define el respaldo, la activación y el rollback.

Consulta [PRODUCT_SPEC.md](PRODUCT_SPEC.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) y [ROADMAP.md](ROADMAP.md) para el alcance de producto y los pasos de la siguiente fase.
