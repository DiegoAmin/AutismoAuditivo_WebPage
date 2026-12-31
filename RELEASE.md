# Procedimiento de lanzamiento de Voyager Musique v2.0.0

La ejecución requiere autorización del mantenedor para producción. El [PR #4](https://github.com/DiegoAmin/AutismoAuditivo_WebPage/pull/4) reúne la propuesta, las reglas candidatas y los cambios de compatibilidad.

## Respaldo

1. Registra el commit candidato, el deployment activo de Vercel y la revisión activa de reglas de Firestore. Conserva un listado de los UID autorizados para administración y sus claims vigentes en un lugar privado.
2. Haz una exportación administrada de Firestore a un bucket privado del proyecto aprobado. Registra la referencia y el fin de la operación. Confirma facturación y costo antes de iniciarla. Verifica la restauración en un proyecto aislado autorizado. El acceso y la caducidad del respaldo deben cubrir también los datos antiguos de proveedores. [Guía oficial de exportación e importación](https://firebase.google.com/docs/firestore/manage-data/export-import)
3. Prepara un ensayo sin escrituras para inventariar documentos de perfil con correo y copias antiguas de Spotify. Con autorización separada, limpia únicamente los campos identificados. Conserva UID, documentos, recomendaciones, reseñas, reacciones, comentarios, notas, calificaciones y registros manuales. Pasa a referencia los elementos con ID verificable. Los registros de origen incierto requieren revisión antes de eliminar información. La exportación JSON de Biblioteca contiene campos aportados por la persona.

## Despliegue

1. Ensaya con cuentas sintéticas la autenticación, los permisos por autor, las colecciones privadas y la recuperación. Usa `firestore.rules` como candidato y concilia los UID autorizados con el mantenedor. En el entorno autorizado, asigna `admin: true` mediante el Admin SDK conservando los demás claims, y comprueba el claim tras renovar cada sesión administrativa. [Claims de Firebase](https://firebase.google.com/docs/auth/admin/custom-claims)
2. En la ventana aprobada, publica las reglas con `firebase deploy --only firestore:rules --project <proyecto-aprobado>`. Coordina el cambio de frontend en la misma ventana. Las versiones anteriores conservan acceso de lectura según permisos, pero deben recargarse para usar las operaciones de interacción de v2.
3. Confirma `VERCEL_ENV`, la rama de producción y las variables del [README](README.md#activación-en-vercel). Integra con merge commit y coordina la publicación o promoción del deployment de ese SHA. Habilita cada bandera en el build correspondiente solo después de verificar sus condiciones. Comprueba acceso, historial y navegación desde una cuenta de prueba autorizada. [Promoción en Vercel](https://vercel.com/docs/deployments/promoting-a-deployment)

## Rollback

1. Ante una regresión, selecciona en Vercel el último deployment probado que funcione con las reglas vigentes. Si el frontend anterior requiere los permisos amplios retirados, usa un build compatible con las funciones nuevas desactivadas o reserva las escrituras durante la recuperación. Los cambios de variables requieren un build nuevo. [Rollback en Vercel](https://vercel.com/docs/instant-rollback)
2. Mantén el aislamiento por UID y las restricciones por autor. Restaura únicamente una revisión de reglas evaluada en el ensayo. Verifica acceso, lecturas heredadas y permisos con cuentas sintéticas.
3. Conserva los documentos escritos durante la ventana. Restaura primero en un entorno aislado y concilia diferencias si hace falta recuperar datos puntuales. Una importación sobre producción requiere autorización separada.
