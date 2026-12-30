---
name: testers
description: Lleva el control de las pruebas cerradas de Google Play (12+ testers durante 14 días seguidos, por app). Muestra cuántos días faltan y quién falta instalar. Usar con "/testers" o "/testers <app>".
---

# /testers [app]

Archivo: `brain/play-console.md`, sección `## Pruebas cerradas`.

Para cada app en prueba cerrada mostrá:
- Fecha de inicio y día actual (N de 14). Hoy se calcula con la fecha real.
- Testers con opt-in confirmado vs. objetivo (mínimo 12; apuntamos a 15 por si alguien se cae).
- Quiénes faltan confirmar (por alias, nunca mails completos en el repo).

Reglas:
- Los datos de testers (mails) viven en Play Console y en la lista de Google Groups, **no** en el repo. En el brain solo alias.
- Si faltan testers o alguien desinstaló, decíselo a Flor con un mensaje listo para mandar por WhatsApp (lo manda ella).
- Cuando llegan a 14 días, recordá que hay que pedir el acceso a producción desde Play Console (lo hace Flor) y anotalo en pendientes.
