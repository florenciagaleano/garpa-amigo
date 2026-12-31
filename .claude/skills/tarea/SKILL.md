---
name: tarea
description: Ciclo completo de una tarea en una app (garpa-amigo, anotador, futbol5) — planner si es nueva, builder, tester, reviewer si es sensible — y termina en un PR que aprueba Flor. Usar con "/tarea <app> <descripción>".
---

# /tarea <app> <descripción>

Los repos están como carpetas hermanas: `../taller` (brain) y `../<app>`.

1. **Clasificar.** ¿Es funcionalidad nueva, arreglo o cambio chico? ¿Toca algo sensible (migraciones, RLS, auth, variables de entorno, CSP/headers, manifest, service worker, anuncios, datos personales)?
2. **Planner** (solo si es funcionalidad nueva): subagente `planner`. Si devuelve tareas bloqueadas por pendientes, avisá a Flor y pará esas.
3. **Builder**: subagente `builder` por cada tarea, en su worktree. Si el planner marcó `[opus]`, pasá `model: opus`.
4. **Tester**: subagente `tester` sobre la rama. Si encuentra bugs, volvé al builder con el caso que falla (máximo 2 vueltas; después, avisá a Flor).
   Si cambia algo que se ve: `npm run pantallas` (si la app lo tiene) y **mirá** las capturas de un celu angosto, uno común y dos compus. Pantalla nueva = caso nuevo en `pantallas/`. Nunca aflojes un control para que pase.
5. **Reviewer**: obligatorio si es sensible o es funcionalidad nueva; opcional en cambios chicos. Si dice `NO APROBADO` o pide cambios obligatorios, volvé al builder (máximo 2 vueltas).
6. **PR**: `gh pr create` con título en español y cuerpo con: qué cambia, cómo se probó, veredicto del reviewer, capturas de celu y compu si cambió algo visible, y `Pendientes para Flor:` si hay. Netlify arma el deploy preview: pasale el link a Flor.
7. **Brain**: marcá la tarea como `en PR #N` en `../taller/brain/<app>/roadmap.md` y anotá en `aprendizajes.md` si algo salió mal y se corrigió.

No mergees por tu cuenta: solo si Flor te lo pide para ese PR, con el CI verde. Nunca publiques en Play.
