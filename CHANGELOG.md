# Changelog

Todos los cambios importantes de Garpa Amigo se anotan acá.
Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · Versionado: [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

## [0.2.2] - 2026-12-07

### Cambiado
- El nombre de la app pasa a ser "Garpa Amigo", sin tilde, igual que el logo.

## [0.2.1] - 2026-12-07

### Agregado
- Logo de Garpa en la página de inicio (versión transparente).
- Íconos para instalar la app en el celular (con fondo verde claro), ícono adaptable para Android y favicon con el símbolo.
- Manifest de la PWA (nombre, colores, íconos).

### Cambiado
- Colores de la marca ajustados a los del logo: azul de títulos, celeste de detalles y dorado de acento.

## [0.2.0] - 2026-12-07

### Agregado
- Base de la app con Next.js 16, TypeScript y Tailwind, con la paleta celeste y los 12 colores de personas.
- Base de datos en Supabase (`supabase/migrations`): grupos, personas, gastos, pagos, links, historial, notificaciones y tablas preparadas para premium y pagos futuros.
- Seguridad: reglas RLS en todas las tablas, columnas protegidas (nadie se hace dueño, premium ni superadmin), grupos finalizados de solo lectura, límite de intentos al crear grupos, entrar por link y cargar gastos.
- 23 tests de seguridad que corren las migraciones reales en un Postgres embebido.
- Entrar sin registrarse: cuentas anónimas de Supabase.
- Links para compartir: link principal "puede cargar" y link "solo ver", con QR, regeneración y "¿Quién sos?".
- Colores de personas asignados al azar sin repetir.
- Analítica con PostHog sin cookies y sin datos personales (los tokens se borran de las URLs).
- Versión en el pie de página ("Hecho por Flor · v0.2.0") y meta tag de autora.
- `netlify.toml` con headers de seguridad (CSP, HSTS, X-Frame-Options, Referrer-Policy).
- CI en GitHub Actions (tipos, tests, `npm audit`, build) y Dependabot.
- Validación de entradas con zod, incluidas las fotos (tipo y tamaño).

## [0.1.0] - 2026-12-07

### Agregado
- Propuesta de modelo de datos y estructura de pantallas (`docs/01-modelo-de-datos-y-pantallas.md`).
- Módulo de cálculo `src/lib/calc`, sin dependencias de la interfaz:
  - Montos como enteros en centavos; formato argentino (`$ 25.000,50`, `US$ 100`) y lectura de lo que escribe la persona.
  - Fechas dd/mm/aaaa y "hoy" en hora de Buenos Aires.
  - Divisiones en partes iguales (entre todos o algunos), por montos exactos, por porcentajes y por partes, con redondeo exacto (la suma siempre da el total).
  - Gastos pagados por varias personas y pagos parciales entre personas.
  - Saldos por persona y totales por categoría, con pesos y dólares por separado.
  - Cálculo de la menor cantidad de transferencias posible, por moneda.
- 53 tests automáticos.
