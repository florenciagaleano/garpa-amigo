# Garpa Amigo

Divisor de gastos para grupos (viajes, salidas, casa compartida), en pesos y dólares por separado. PWA publicada en https://garpa-amigo.netlify.app y empaquetada para Google Play como TWA (PWABuilder).

## Antes de empezar
Leé el estado de las apps (sitios publicados, Netlify, Google Play, firma y qué falta). Puede que lo que vas a proponer ya exista:
```bash
gh api repos/florenciagaleano/taller/contents/brain/apps.md -H "Accept: application/vnd.github.raw"
```
Si cambiás algo de eso, actualizá `brain/apps.md` en `taller`.

**Second brain (`../taller`):** al empezar, `git -C ../taller pull --ff-only`. Al terminar, anotá en `../taller/brain/` lo decidido y lo pendiente, y hacé commit, `git pull --rebase` y push en `taller` (ahí sí se puede pushear a `main`; en este repo, nunca). Si `../taller` no existe, clonalo como carpeta hermana.

## ⚠️ Lo más importante
- **Cada push a `main` se publica en producción** (Netlify). Trabajá siempre en una rama y abrí un PR. La guardia (`.claude/hooks/guard.mjs`) lo bloquea igual.
- Mergear, migraciones a la base real, variables de Netlify, Play Console y firma de la app: **solo Flor**.
- Si te falta una decisión de producto, plata, textos legales o nombres: anotala en `../taller/brain/pendientes/garpa-amigo.md`. No la inventes.

## Stack
Next.js 16 (App Router; el middleware se llama `src/proxy.ts`) · TypeScript · Tailwind v4 · Supabase (Postgres + RLS, cuentas anónimas, realtime) · Netlify (+ función programada `netlify/functions/recordatorios.mts`) · PostHog sin cookies · Web Push (VAPID) · zod.

## Comandos
```bash
npm run typecheck
npm test          # vitest: lógica (src/**/__tests__) + RLS y seed con PGlite (supabase/tests)
npm run build
```
Los tres tienen que pasar antes de pushear. El CI corre además `npm audit` y los tests de la guardia.

## Mapa
- `src/lib/calc/` — reparto, saldos y redondeo de plata. **Lógica crítica: todo cambio con tests.**
- `src/lib/groups/` — formularios de gastos, reportes, PDF/Excel.
- `src/lib/offline/`, `public/sw.js` — modo sin conexión.
- `src/lib/push/` — avisos push.
- `src/lib/supabase/server.ts` — cliente con `service_role`: **solo servidor**, nunca importarlo desde un componente cliente.
- `src/app/manifest.ts` — manifest de la PWA. **No cambiar `id`** (rompe la instalación y el TWA).
- `supabase/migrations/` — se aplican a mano en el SQL Editor (Flor). Migraciones nuevas: archivo nuevo, nunca editar uno viejo.
- `supabase/tests/rls.test.ts` — toda tabla o política nueva necesita su test acá.
- `next.config.ts` — headers de seguridad y CSP (en Netlify, los de `netlify.toml` no llegan a las páginas).

## Reglas
- Plata: enteros en centavos, nunca floats. Ver `src/lib/calc/money.ts`.
- Validá con zod toda entrada en server actions y rutas API.
- Nada server-only con prefijo `NEXT_PUBLIC_`.
- Textos de la app en español rioplatense ("vos", "garpá").
- No uses `.skip` ni `.only` en tests (el CI los rechaza).
- Commits: `feat: ...`, `fix: ...`, `chore: ...`, en español.

## Agentes y skills
Vienen del repo `taller` (carpeta hermana `../taller`); no los edites acá, se sincronizan con `npm run sync -- ../garpa-amigo` desde `taller`.
Agentes: planner, builder, tester, reviewer. Skills: /tarea, /pendientes, /release-check, /ficha, /testers.
