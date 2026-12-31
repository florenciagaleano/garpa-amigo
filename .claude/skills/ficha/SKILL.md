---
name: ficha
description: Genera o actualiza los textos de la ficha de Google Play de una app (título, descripción corta y larga, palabras clave, lista de capturas) en español rioplatense, y el borrador del formulario de seguridad de datos. Usar con "/ficha <app>". No publica nada.
---

# /ficha <app>

Escribí en `brain/<app>/tienda.md`. Leé primero ese archivo, el código de la app y `/privacidad`.

## Textos (límites de Google Play)
- **Título** ≤ 30 caracteres. Nombre + palabra clave principal (ej: "Garpa Amigo: dividir gastos").
- **Descripción corta** ≤ 80 caracteres. Qué hace y para quién.
- **Descripción larga** ≤ 4000 caracteres. Primer párrafo con las palabras clave; después viñetas con funciones; cierre con privacidad.
- Español rioplatense, natural. Nada de "la mejor app", emojis en exceso, ni promesas que la app no cumple (política de metadatos de Play).

## Palabras clave
Lista de 10–15 búsquedas reales en Argentina (ej: "dividir gastos", "anotador truco"). Marcá cuáles van en título y descripción corta.

## Capturas
Lista de 4–6 pantallas a capturar, en orden, con el texto que va encima de cada una.

## Seguridad de datos (borrador)
Tabla: qué dato se recolecta, para qué, si se comparte, si es opcional, si se puede borrar. Sacalo del código real (Supabase, PostHog, push, anuncios), no de supuestos. Marcá con ⚠️ lo que Flor tiene que confirmar y agregalo a pendientes.
