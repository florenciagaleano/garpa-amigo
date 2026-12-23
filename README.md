<p align="center">
  <img src="docs/portada.png" alt="Garpa Amigo" width="720">
</p>

<h1 align="center">Garpa Amigo</h1>

<p align="center">Dividí los gastos sin pelearte.</p>

<p align="center">
  <a href="https://github.com/florenciagaleano/garpa-amigo/actions/workflows/ci.yml"><img src="https://github.com/florenciagaleano/garpa-amigo/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs" alt="Next.js 16">
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/Supabase-Postgres-3FCF8E?logo=supabase&logoColor=white" alt="Supabase">
</p>

<p align="center">
  <a href="https://garpa-amigo.netlify.app"><b>🌐 Probar Garpa Amigo</b></a><br>
  <sub>Se instala desde el navegador · Próximamente en Google Play</sub>
</p>

> **In English:** an expense-splitting web app for trips, nights out and shared homes. No sign-up, works offline, and keeps pesos and dollars separate. Built with Next.js, TypeScript and Supabase, with row-level security tested against the real migrations.

## Capturas

| Inicio | Quién le paga a quién | Qué tiene |
|:---:|:---:|:---:|
| <img src="docs/capturas/1-inicio.png" alt="Portada de Garpa Amigo" width="250"> | <img src="docs/capturas/2-ejemplo.png" alt="Viaje de ejemplo con gastos en pesos y dólares y las transferencias para saldarlo" width="250"> | <img src="docs/capturas/3-funciones.png" alt="Lista de funciones de la app" width="250"> |

## Qué hace

- **Quién le paga a quién**, con la menor cantidad de transferencias.
- **Pesos y dólares por separado**, sin conversiones inventadas.
- **Divisiones** en partes iguales, por montos, por porcentaje o por partes.
- **Un link para el grupo:** cada uno carga gastos o solo mira, sin crear una cuenta.
- **Funciona sin señal:** los gastos quedan pendientes y se suben cuando vuelve internet.
- **Cambios en tiempo real**, avisos opcionales y resumen final en PDF y Excel.

## Cómo está hecha

- **Mínimo de transferencias.** [`settle.ts`](src/lib/calc/settle.ts) busca la solución exacta con programación dinámica para hasta 15 personas con saldo. Con más, usa un método aproximado para que siga siendo rápido.
- **La plata, en centavos enteros.** Nunca se usan decimales, así los saldos siempre cierran en cero.
- **Permisos en la base de datos.** Cada tabla tiene reglas de Postgres (RLS) que definen quién ve y edita. Los [tests](supabase/tests/rls.test.ts) las prueban con las migraciones reales en un Postgres embebido, sin Docker.
- **Sin conexión.** Un service worker abre la app sin señal, y los gastos pendientes se suben después sin duplicarse.
- **Seguridad y privacidad.** Links con tokens aleatorios que se pueden regenerar, headers de seguridad y analítica sin cookies, datos personales ni montos.
- **Cada cambio pasa por CI:** tipos, tests, auditoría de dependencias y build.

**Stack:** Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, Realtime) · Netlify · PostHog · Vitest

## Correr en local

Necesitás Node.js 22, la misma versión que usa el CI, y un proyecto de Supabase.

```bash
git clone https://github.com/florenciagaleano/garpa-amigo.git
cd garpa-amigo
npm ci
cp .env.example .env.local   # y completá los valores
npm run dev                  # http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `npm test` | Corre los tests de cálculo y de seguridad de la base |
| `npm run typecheck` | Revisa los tipos |
| `npm run build` | Compila la app |

Los tests no necesitan Supabase.

## Documentación

- [Configuración y deploy](docs/configuracion.md): variables de entorno, Supabase, Netlify y PostHog.
- [Modelo de datos y pantallas](docs/01-modelo-de-datos-y-pantallas.md).
- [Cambios de cada versión](CHANGELOG.md).

## Mis otras apps

- [**Fulpago**](https://github.com/florenciagaleano/futbol5): armá los equipos para el partido y dividí la cancha.
- [**Anotador**](https://github.com/florenciagaleano/anotador): los puntos del Truco y la Generala. [Probalo en la web](https://anotador-truco-generala.netlify.app).

---

Hecho por [Flor Galeano](https://github.com/florenciagaleano). Todos los derechos reservados (ver [LICENSE](LICENSE)).
