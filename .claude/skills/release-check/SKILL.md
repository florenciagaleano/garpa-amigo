---
name: release-check
description: Checklist antes de subir una versión de una app a Google Play (prueba cerrada o producción). Verifica tests, build, versión, assetlinks, manifest, privacidad y anuncios. Usar con "/release-check <app>". No publica nada.
---

# /release-check <app>

Corré cada punto y devolvé una tabla ✅/❌/⚠️ con el detalle. Cualquier ❌ bloquea la subida.

## Código (en `../<app>`, rama main actualizada)
- [ ] `npm ci && npm run typecheck && npm test && npm run build` pasan.
- [ ] `npm run pantallas` pasa (si la app lo tiene) y miraste las capturas de celu y compu.
- [ ] `npm audit --omit=dev --audit-level=high` sin hallazgos.
- [ ] No hay `.skip(` ni `.only(` en tests: `grep -rnE "\.(only|skip)\(" src supabase/tests pantallas`.
- [ ] `version` de package.json subió respecto de la última subida (ver `brain/play-console.md`) y CHANGELOG.md tiene la entrada.

## Web en producción (URL de la app)
- [ ] `curl -sI <url>/.well-known/assetlinks.json` → 200, `content-type: application/json`, sin redirecciones.
- [ ] El JSON tiene el package name correcto y **las dos** huellas SHA-256: Play App Signing y upload key.
- [ ] `<url>/manifest.webmanifest` tiene `id`, `name`, `start_url`, `display: standalone`, íconos 192/512 y maskable.
- [ ] `<url>/privacidad` y `<url>/terminos` responden 200 y coinciden con el formulario de seguridad de datos.
- [ ] Headers de seguridad presentes (CSP, X-Content-Type-Options, Referrer-Policy).

## Anuncios (si la app tiene)
- [ ] En producción se usan IDs reales; en desarrollo, IDs de prueba. Nunca IDs reales en el código del repo.
- [ ] La ficha dice "Contiene anuncios" y el formulario de datos declara el SDK de anuncios.

## Manual (lo hace Flor, dejalo listado)
- [ ] Instalar el .aab de prueba en un Android real: se abre **sin barra de URL** (si aparece, assetlinks falla).
- [ ] Lighthouse (PWA + Performance) sobre producción.
- [ ] Borrado de cuenta/datos: hay forma dentro de la app y link web (requisito de Play si hay cuentas).

Actualizá `brain/play-console.md` con el resultado y la fecha.
