# Procedimiento de lanzamiento de Voyager Musique v2.0.0

El [PR #4](https://github.com/DiegoAmin/AutismoAuditivo_WebPage/pull/4) sigue en borrador. Los comandos de producción de esta guía están reservados para una ventana aprobada por Diego.

## Inventario y ensayo

Lectura proyectada de Firestore con un punto de lectura del 31 de diciembre de 2026, a las 21:42 UTC. El resumen excluye nombres, correos, UID, notas e identificadores de Spotify.

| Colección | Examinados | Cambios propuestos | Revisión manual detectada |
|---|---:|---:|---:|
| Perfiles | 17 | 17 | 0 |
| Reseñas | 12 | 9 | 0 |
| Bangers | 14 | 14 | 0 |
| Artistas | 265 | 265 | 0 |
| Configuración global | 1 | 1 | 0 |
| Sesiones, Biblioteca, Diario y Colección | 0 | 0 | 0 |
| **Total** | **309** | **306** | **0** |

Los conteos de cambio corresponden a documentos, no a campos. El plan conserva los identificadores de documentos, las etiquetas de la programación semanal, los textos y las interacciones. Retira los ID, enlaces e imágenes identificados como procedentes de Spotify. Las antiguas selecciones musicales conservan su lugar con un marcador sin vínculo. Los autores de Bangers pueden vincularlos desde MusicBrainz sin modificar sus textos ni interacciones. Mueve el correo con una copia privada y una retirada del campo público dentro de una sola operación atómica. Cualquier conflicto, selección sin origen verificable o etiqueta que pueda ser de la persona va a revisión. El inventario deja esos campos intactos y conserva sus localizadores únicamente en el archivo privado opcional.

En Auth se revisaron los claims de 25 cuentas. Las cuatro entradas de las reglas vigentes corresponden a cuentas activas con correo verificado. Los perfiles y alias permiten cotejar a Diego, Luis e Issaac. Queda una única cuenta para Majo por descarte. Diego debe cotejar ese UID con ella en privado antes de asignar claims. Ninguna de las 25 cuentas tiene `admin: true`. Los UID se guardan únicamente en el archivo privado de revisión.

El ensayo usa once documentos sintéticos para exportación y restauración en instancias distintas. Comprueba siete cambios, tres casos de revisión, rechazo de un plan obsoleto e idempotencia. La vuelta a reglas de solo lectura conservó una nota escrita después de migrar. Esto valida el procedimiento local. La exportación administrada de producción y la recuperación en un proyecto aislado de Google Cloud siguen pendientes.

```bash
npx --no-install firebase-tools emulators:exec --only firestore --project demo-musique-migration \
  --config firebase.migration.json --export-on-exit "$SYNTHETIC_BACKUP" 'node tests/rehearse-migration.mjs seed'
npx --no-install firebase-tools emulators:exec --only firestore --project demo-musique-migration \
  --config firebase.migration.json --import "$SYNTHETIC_BACKUP" 'node tests/rehearse-migration.mjs restore'
```

Usa Firebase CLI ya disponible, Node 22.18 o posterior y una ruta de respaldo nueva fuera del repositorio. También puedes ejecutar los mismos argumentos con la instalación global de Firebase CLI. [Exportación e importación del emulador](https://firebase.google.com/docs/emulator-suite/install_and_configure#export_and_import_emulator_data)

## Decisiones de Diego antes de abrir la ventana

1. Confirma el SHA que se integrará, el proyecto Firebase, los cuatro UID que conservarán administración y el proyecto y los dominios de Vercel. Autoriza por separado los cambios de reglas, datos, claims y publicación.
2. Define el bucket privado, el costo, la caducidad y el proyecto aislado que recibirá la prueba de restauración. Verifica qué deployment anterior es recuperable y funciona con las reglas nuevas.
3. Confirma con Spotify la coexistencia en la misma aplicación y el tratamiento de las etiquetas históricas. La búsqueda y la persistencia son independientes, pero la sección III.5 de la política tiene un alcance amplio. El formulario histórico de artistas podía copiar el nombre de un resultado de Spotify como etiqueta de programación. Esas etiquetas sirven de vínculo con reseñas y progreso, y se conservan para mantener la historia. Si Spotify exige sustituir alguna, valida su procedencia independiente o aprueba una corrección que preserve las relaciones. Habilita `VITE_SPOTIFY_DISCOVERY_ENABLED=true` únicamente cuando se confirme el uso. Confirma el uso no comercial de la API de MusicBrainz o la autorización comercial aplicable. [Política de Spotify](https://developer.spotify.com/policy) · [Términos de Spotify](https://developer.spotify.com/terms) · [API de MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API)
4. Aprueba el inventario actualizado. Cualquier caso nuevo de revisión manual detiene la aplicación. Completa la validación nativa de PWA en un entorno de pruebas autorizado.

Las consultas ejecutadas desde el entorno de desarrollo contra la API pública de MusicBrainz devolvieron HTTP 503. El contrato, el límite de concurrencia y el manejo de errores se verificaron localmente. Comprueba una consulta real desde el entorno aislado autorizado antes de promover.

## Secuencia de publicación autorizada

En una terminal con credenciales de Google de solo lectura, prepara el plan y la lista de UID. Mantén `PRIVATE_REVIEW` y `PRIVATE_ADMINS` fuera del repositorio y en almacenamiento privado.

```bash
node scripts/release/prepare.mjs --project "$PROD_PROJECT" --review-file "$PRIVATE_REVIEW"
node scripts/release/prepare.mjs --project "$PROD_PROJECT" --admins-only --review-file "$PRIVATE_ADMINS"
```

Tras la autorización y dentro de la ventana acordada, detén las escrituras del cliente con las reglas temporales. Suspende también los procesos de servidor con credenciales administrativas, que no están sujetos a esas reglas. La consulta amplia de perfiles permanece cerrada durante la ventana.

```bash
npx --no-install firebase-tools deploy --only firestore:rules --project "$PROD_PROJECT" --config firebase.migration.json
gcloud firestore export "$BACKUP_URI" --database='(default)' --project "$PROD_PROJECT"
gcloud firestore import "$BACKUP_URI" --database='(default)' --project "$ISOLATED_RESTORE_PROJECT"
```

El proyecto de restauración debe ser distinto de producción, con control de acceso y caducidad aprobados. Espera la confirmación de ambas operaciones y registra la referencia efectiva de exportación. Verifica conteos, identificadores y campos aportados por los usuarios. El respaldo administrado puede tener costo. La restauración aislada precede a cualquier cambio de datos. El respaldo previo contiene campos históricos de Spotify y correos. Restringe su acceso y conserva solo el tiempo acordado para recuperación, conforme a las condiciones aplicables. Incluye la copia aislada en la caducidad. [Exportar e importar Firestore](https://firebase.google.com/docs/firestore/manage-data/export-import)

Con las escrituras detenidas, repite solo el inventario de corte y usa su digest. La aplicación comprueba el digest y las versiones de los documentos. Copia el correo y retira el campo público en el mismo lote, sin eliminar documentos. Ante una precondición fallida, concilia los lotes ya aplicados y genera un plan nuevo.

```bash
node scripts/release/prepare.mjs --project "$PROD_PROJECT"
MUSIQUE_APPROVED_PROJECT="$PROD_PROJECT" \
  node scripts/release/prepare.mjs --project "$PROD_PROJECT" --apply --expect "$APPROVED_DIGEST" --backup "$BACKUP_URI"
node scripts/release/prepare.mjs --project "$PROD_PROJECT"
```

El último pase debe indicar cero cambios y cero casos de revisión antes de reabrir escrituras. En el entorno administrativo ya autorizado, usa Firebase Admin SDK para aplicar el claim solo a los UID aprobados. Recupera el usuario con `getUser(uid)` y ejecuta `setCustomUserClaims(uid, { ...user.customClaims, admin: true })`. Verifica con `--admins-only` y renueva los tokens administrativos antes de habilitar Comunidad. [Claims de Firebase](https://firebase.google.com/docs/auth/admin/custom-claims)

Confirma `VERCEL_ENV`, el ámbito de las credenciales y las banderas del [README](README.md#activación-en-vercel). Coordina la promoción con la publicación de reglas. Si hay dominio personalizado, desactiva temporalmente **Auto-assign Custom Production Domains** antes de integrar. Si los usuarios usan el dominio generado `.vercel.app`, un build staged puede cambiar lo que reciben antes de promoverlo. Valida en un proyecto aislado y trata el merge como el momento de publicación. [Promoción y dominios de Vercel](https://vercel.com/docs/deployments/promoting-a-deployment)

```bash
npx --no-install firebase-tools deploy --only firestore:rules --project "$PROD_PROJECT" --config firebase.json
gh pr ready 4
gh pr merge 4 --merge --match-head-commit "$APPROVED_SHA"
# Solo cuando el proyecto usa promoción manual y se aprobó ese deployment:
vercel promote "$VERCEL_DEPLOYMENT"
```

Verifica la revisión activa, el deployment servido y las lecturas de inicio e historial. Pide a los miembros recargar para usar el contrato de escritura de v2. Usa una cuenta de prueba autorizada y evita escribir en documentos de miembros.

## Rollback

Ante una regresión, vuelve temporalmente a las reglas de solo lectura. Conserva los permisos privados y cualquier registro creado después de la migración. Haz rollback de Vercel solo a un deployment elegible y compatible. Si el anterior requiere los permisos que se retiraron, conserva la pausa de escrituras hasta disponer de un build compatible.

```bash
npx --no-install firebase-tools deploy --only firestore:rules --project "$PROD_PROJECT" --config firebase.migration.json
vercel rollback "$COMPATIBLE_DEPLOYMENT"
```

No importes el respaldo sobre producción como primer paso. Recupera documentos puntuales desde la restauración aislada, concilia las escrituras posteriores y solicita autorización separada antes de aplicar esa recuperación. Conserva el aislamiento por UID y la restricción de edición por autor. [Rollback en Vercel](https://vercel.com/docs/instant-rollback)
