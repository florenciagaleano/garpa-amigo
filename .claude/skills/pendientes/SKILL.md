---
name: pendientes
description: Muestra las decisiones que Flor tiene que tomar (brain/PENDIENTES.md), ordenadas por lo que más bloquea, y registra sus respuestas. Usar con "/pendientes" o cuando Flor responde un P-NN.
---

# /pendientes

Archivo: `brain/PENDIENTES.md` del repo `taller` (o `../taller/brain/PENDIENTES.md` desde una app).

**Para mostrar:** listá solo los abiertos, primero los que bloquean algo, en este formato corto:
`P-NN · <pregunta> — bloquea: <qué> — opciones: <a / b>`

**Cuando Flor responde:**
1. Mové el ítem a la sección `## Resueltos` con la fecha (AAAA-MM-DD) y la respuesta textual.
2. Si la respuesta es una decisión de peso (stack, plata, legal, nombres, anuncios), creá `brain/decisiones/NNNN-<tema>.md` con: contexto, decisión, por qué, consecuencias.
3. Desbloqueá las tareas del roadmap que decían `bloqueada: P-NN`.
4. Commit en `taller`: `docs(brain): resuelve P-NN`.

No inventes respuestas. Si una respuesta es ambigua, preguntá de nuevo en vez de interpretar.
