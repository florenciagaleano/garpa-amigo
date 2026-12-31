---
name: pendientes
description: Muestra las decisiones que Flor tiene que tomar (brain/pendientes/<app>.md), ordenadas por lo que más bloquea, y registra sus respuestas. Usar con "/pendientes" o cuando Flor responde un <ID>.
---

# /pendientes

Archivo: `brain/pendientes/<app>.md` (o `general.md` si no es de una app) del repo `taller` (o `../taller/brain/pendientes/<app>.md` desde una app).

**Para mostrar:** listá solo los abiertos, primero los que bloquean algo, en este formato corto:
`<ID> · <pregunta> — bloquea: <qué> — opciones: <a / b>`

**Cuando Flor responde:**
1. Mové el ítem a la sección `## Resueltos` con la fecha (AAAA-MM-DD) y la respuesta textual.
2. Si la respuesta es una decisión de peso (stack, plata, legal, nombres, anuncios), creá `brain/decisiones/NNNN-<tema>.md` con: contexto, decisión, por qué, consecuencias.
3. Desbloqueá las tareas del roadmap que decían `bloqueada: <ID>`.
4. Commit en `taller`: `docs(brain): resuelve <ID>`.

No inventes respuestas. Si una respuesta es ambigua, preguntá de nuevo en vez de interpretar.
