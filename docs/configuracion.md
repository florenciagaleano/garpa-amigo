# Configuración y deploy

Cómo dejar Garpa Amigo andando con tu propio Supabase y Netlify. Para lo básico, mirá el [README](../README.md).

## Variables de entorno

| Variable | Dónde se usa | De dónde sale |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | navegador y servidor | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | navegador y servidor | Supabase → Project Settings → API Keys (publishable) |
| `SUPABASE_SERVICE_ROLE_KEY` | **solo servidor** | Supabase → Project Settings → API Keys (secret). Nunca con `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_POSTHOG_KEY` | navegador (opcional) | PostHog → Project settings |
| `NEXT_PUBLIC_POSTHOG_HOST` | navegador (opcional) | `https://us.i.posthog.com` |

## Configurar Supabase (una sola vez)

1. Crear un proyecto en [supabase.com](https://supabase.com) (región São Paulo, la más cercana).
2. **SQL Editor** → pegar y ejecutar cada archivo de `supabase/migrations/` en orden.
3. **Authentication → Sign In / Providers**: activar **"Allow anonymous sign-ins"** y **Email** (link mágico).
4. **Authentication → Rate Limits**: dejar los límites por defecto (protegen el login y las cuentas anónimas).
5. **Authentication → URL Configuration**: Site URL = la dirección de Netlify.
6. Para entrar al panel `/admin` (etapa 7): en SQL Editor, `update profiles set is_superadmin = true where id = '<tu id>';`

### Datos de ejemplo (solo para probar)

`supabase/seed.sql` crea dos grupos de demo: **Bariloche 2027** (5 personas, gastos en pesos y en dólares, un pago ya hecho)
y **Birras del viernes** (3 personas, una división por porcentajes). Con la CLI de Supabase en local se cargan solos con
`supabase db reset`. **No lo corras en el proyecto real**: crea un usuario de demo. Los tests (`npm test`) verifican que
estos datos den los saldos esperados.

## Deploy en Netlify

1. Subir el repositorio a GitHub.
2. Netlify → **Add new site → Import from Git** → elegir el repositorio. Netlify lee `netlify.toml` (build).
3. **Site configuration → Environment variables**: cargar las variables de la tabla de arriba.
4. Cada push a `main` publica la app; cada pull request genera un *deploy preview*.

## PostHog (analítica, opcional)

- Se usa sin cookies (memoria), sin grabación de sesiones y sin datos personales ni montos: solo ids internos.
- En PostHog → Project settings, activar **"Discard client IP data"**.

## Versionado

- SemVer, empezando en 0.1.0. La versión sale de `package.json` y se ve en el pie ("Hecho por Flor · vX.Y.Z").
- `CHANGELOG.md` con formato Keep a Changelog; commits con Conventional Commits; un tag `vX.Y.Z` por versión.
