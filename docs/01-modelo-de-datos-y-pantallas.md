# Etapa 1 — Modelo de datos y estructura de pantallas

> Propuesta para revisar antes de programar. Autora del producto: Flor.
> Nombre de la app: **"Garpa Amigo"**. Pensada para celular (en computadora funciona, pero no es la prioridad).

---

## 1. Decisiones de arquitectura que condicionan el modelo

### 1.1 Identidad sin registro → *Supabase Anonymous Sign-ins*
El diferencial "nadie tiene que registrarse" choca con "RLS en todas las tablas", porque RLS necesita saber **quién** pide los datos. La solución:

1. Todo visitante que crea un grupo o entra por un link recibe en silencio una **sesión anónima de Supabase** (`signInAnonymously()`): tiene un `auth.uid()` real pero sin email ni contraseña.
2. Al entrar por un link, una función del servidor (`join_group(token)`, `SECURITY DEFINER`) valida el token y crea una fila en `group_members` con el rol del link (`editor` o `viewer`).
3. **Todas las políticas RLS** preguntan lo mismo: "¿`auth.uid()` es miembro de este grupo y con qué rol?". No hay ningún acceso "por token" directo a las tablas.
4. Si después la persona quiere guardar sus grupos, hace login con link mágico y la cuenta anónima **se convierte** en permanente (`linkIdentity` / `updateUser({ email })`) sin perder nada.

Ventajas: RLS simple y testeable, revocar un link no rompe a quien ya entró (o sí, si regeneramos y expulsamos — ver 1.3), y el crecimiento viral se mide solo (la cuenta anónima recuerda por qué link llegó).

### 1.2 "Participante" ≠ "usuario"
- **Participante** (`participants`): una persona *dentro de las cuentas* del grupo. Puede no tener cuenta nunca ("Tío Carlos").
- **Usuario** (`auth.users` + `profiles`): alguien que *abre la app* (anónimo o registrado).
- El vínculo es el "Soy [nombre]": `group_members.participant_id`.

### 1.3 Links compartidos
- Token de 32 bytes aleatorios (`gen_random_bytes(32)`, base64url, 43 caracteres) → imposible de adivinar.
- Tres tipos de link por grupo: **editor** ("puede cargar gastos"), **viewer** ("solo ver") y **resumen** (solo lectura del resumen final).
- **Decidido:** el link **para cargar es el principal** (botón grande); el de "solo ver" es secundario, debajo. Ver textos en la pantalla "Compartir".
- **Permiso ≠ participante:** el permiso solo define qué puede hacer quien abre la app. Cualquier participante (tenga permiso de cargar, de solo ver, o nunca haya entrado) puede figurar como quien pagó, quien debe o quien cobra en gastos y pagos cargados por otro.
- "Regenerar link" = revocar el token viejo (`revoked_at`) y crear uno nuevo. Opción extra: "y sacar a todos los que entraron con el link viejo" (borra sus `group_members`).
- Los tokens solo los puede leer el dueño (RLS).

### 1.4 Plata
- **Todos los montos son `bigint` en centavos.** Nunca `float` ni `numeric` para montos.
- **Decidido: pesos y dólares van SEPARADOS, sin conversión.** Cada gasto y cada pago queda en su moneda. Los saldos, el "quién le debe a quién" y el resumen final se calculan **por moneda**: "Juan le debe $ 30.000 y US$ 50 a Ana". No hay cotizaciones ni API de dólar → nadie discute el tipo de cambio y los saldos nunca cambian solos.
- Un gasto tiene una sola moneda (quienes pagaron y a quienes les corresponde, todo en esa moneda). Si algo se pagó parte en pesos y parte en dólares, se cargan dos gastos.
- La moneda del grupo es solo **la que aparece por defecto** al cargar un gasto.
- Repartos con **método del mayor resto** (largest remainder): la suma de lo que debe cada uno da **exactamente** el total. Desempate determinístico por orden del participante.

### 1.5 Minimización de transferencias
- Se corre **una vez por moneda**.
- Exacto para grupos de hasta ~15 personas con saldo ≠ 0: buscar la mayor cantidad de subconjuntos con suma cero (DP sobre máscaras de bits) → cantidad de pagos = n − k, que es el mínimo posible.
- Heurística greedy (mayor deudor ↔ mayor acreedor) para grupos más grandes: garantiza como máximo n − 1 pagos.
- Todo en un módulo puro `src/lib/calc/` sin dependencias de UI ni de Supabase, con tests.

### 1.6 Sin conexión
- Los ids de gastos/pagos se generan **en el celular** (UUID v4). La cola offline (IndexedDB) reenvía con `upsert` → si se manda dos veces, no se duplica.
- Conflictos: control de versión por fila (`version`). Si alguien editó el mismo gasto mientras yo estaba sin señal, gana la última escritura y queda todo en el historial.

---

## 2. Modelo de datos (Postgres / Supabase)

### Diagrama

```mermaid
erDiagram
  profiles ||--o{ group_members : "es miembro"
  groups ||--o{ group_members : tiene
  groups ||--o{ participants : tiene
  groups ||--o{ share_links : tiene
  groups ||--o{ expenses : tiene
  groups ||--o{ settlements : tiene
  groups ||--o{ final_transfers : tiene
  participants ||--o| participant_contacts : "datos sensibles"
  participants ||--o{ group_members : "Soy..."
  expenses ||--|{ expense_payers : "pagaron"
  expenses ||--|{ expense_splits : "le corresponde"
  participants ||--o{ expense_payers : ""
  participants ||--o{ expense_splits : ""
  groups ||--o{ audit_log : historial
  profiles ||--o{ push_subscriptions : ""
  profiles ||--o{ notification_prefs : ""
  profiles ||--o{ notification_log : ""
```

### Tipos (enums)
| Enum | Valores |
|---|---|
| `group_type` | `viaje`, `salida`, `casa`, `proyecto`, `otro` |
| `group_status` | `activo`, `finalizado` |
| `currency_code` | `ARS`, `USD` *(se agregan más sin migrar datos)* |
| `member_role` | `owner`, `editor`, `viewer` |
| `link_kind` | `editor`, `viewer`, `resumen` |
| `split_type` | `iguales`, `montos`, `porcentajes`, `partes` |
| `expense_category` | `comida`, `transporte`, `alojamiento`, `bebida`, `entradas`, `super`, `otro` |

### Tablas

**`profiles`** — 1 a 1 con `auth.users` (anónimos incluidos)
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `display_name` | text null | |
| `is_anonymous` | bool | espejo de Supabase, para métricas |
| `is_superadmin` | bool default false | solo se cambia por SQL; protege `/admin` |
| `is_premium` / `premium_until` | bool / timestamptz null | suscripción mensual futura |
| `acquired_via_group_id` | uuid null | grupo por cuyo link llegó (métrica viral) |
| `acquired_via` | text | `directo`, `link_compartido`, `demo` |
| `created_at` | timestamptz | |

**`groups`**
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | aleatorio, nunca consecutivo |
| `name` | text (1–60) | |
| `type` | `group_type` | |
| `emoji` | text | default según tipo (✈️ 🍻 🏠 🧩 💸) |
| `default_currency` | `currency_code` | moneda que aparece por defecto al cargar |
| `start_date` / `end_date` | date null | |
| `status` | `group_status` | `finalizado` ⇒ solo lectura (RLS lo impone) |
| `finalized_at` / `finalized_by` | | |
| `share_contacts_with_viewers` | bool default false | ¿los "solo ver" ven alias/CBU? |
| `is_premium` / `premium_kind` / `premium_until` | | "Pase de viaje" por grupo |
| `is_demo` | bool | el viaje de ejemplo |
| `owner_id` | uuid → profiles | |
| `parent_group_id` / `recurrence` | uuid null / text null | **preparado** para grupos recurrentes (ej. gastos de la casa de cada mes) |
| `template_id` | uuid null | **preparado** para plantillas |
| `created_at` / `updated_at` / `deleted_at` | | borrado lógico 30 días antes del borrado real |

**`group_members`** — quién (usuario) puede abrir el grupo y con qué permiso
| Columna | Tipo | Notas |
|---|---|---|
| `group_id` + `user_id` | PK compuesta | |
| `role` | `member_role` | |
| `participant_id` | uuid null | el "Soy [nombre]" |
| `joined_via_link_id` | uuid null | |
| `last_seen_at` | timestamptz | para "grupos activos" |
| `created_at` | | |

**`participants`** — las personas de las cuentas
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `group_id` | uuid | |
| `name` | text (1–40) | único dentro del grupo |
| `default_shares` | int default 1000 | "partes" en milésimas: pareja = 2000 |
| `color` | text | clave de la paleta de personas (`coral`, `azul`…). Se asigna al azar entre los no usados del grupo; si hay más de 12 personas se repite el menos usado. **A futuro (premium):** elegible por la persona. |
| `sort_order` | int | desempates de redondeo y orden en pantalla |
| `archived_at` | timestamptz null | no se borra si tiene movimientos, se archiva |
| `created_at` | | |

**`participant_contacts`** — separado a propósito para que RLS lo proteja aparte
| `participant_id` PK | `alias_cbu` text null | `email` text null | `updated_at` |
|---|---|---|---|

RLS: lo ven `owner`/`editor`; `viewer` solo si `groups.share_contacts_with_viewers = true`; el link de **resumen** nunca, salvo ese mismo permiso del creador.

**`share_links`**
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `group_id` | uuid | |
| `kind` | `link_kind` | |
| `token` | text único (43 car.) | índice único; solo lo lee el owner |
| `created_by` | uuid | |
| `revoked_at` / `expires_at` | timestamptz null | |
| `uses_count` | int | |

**`expenses`**
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | generado en el celular (offline) |
| `group_id` | uuid | |
| `description` | text (1–80) | |
| `category` | `expense_category` null | |
| `spent_on` | date | hoy (hora de Buenos Aires) por defecto |
| `currency` | `currency_code` | |
| `amount_cents` | bigint > 0 | en la moneda del gasto |
| `split_type` | `split_type` | |
| `receipt_path` | text null | Supabase Storage, bucket privado |
| `notes` | text null | |
| `created_by_user` / `created_by_participant` | uuid | |
| `version` | int | control de conflictos |
| `created_at` / `updated_at` / `deleted_at` | | borrado lógico → se puede restaurar desde el historial |

**`expense_payers`** — permite que paguen varias personas
| `expense_id` + `participant_id` PK | `amount_cents` bigint (moneda del gasto) |
|---|---|
Restricción (trigger/función): la suma = `expenses.amount_cents`.

**`expense_splits`** — a quién le corresponde
| Columna | Tipo | Notas |
|---|---|---|
| `expense_id` + `participant_id` | PK | solo los que participan (el vino: solo los que toman) |
| `input_value` | bigint | según `split_type`: iguales → 1 · montos → centavos · porcentajes → centésimas de % (100% = 10000) · partes → milésimas |
| `owed_cents` | bigint | resultado ya repartido (moneda del gasto), suma exacta = total |

`owed_cents` se guarda para listados y métricas, pero la fuente de verdad es el módulo de cálculo (se recalcula y se valida en el servidor al guardar).

**`settlements`** — "Juan le pagó a Ana $X"
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | generado en el celular |
| `group_id`, `from_participant`, `to_participant` | uuid | |
| `currency`, `amount_cents` | | cada pago en su moneda |
| `paid_on` | date | |
| `method` | text default `transferencia` | **preparado** para `efectivo`, `online` |
| `external_ref` | text null | **preparado** para Mercado Pago u otro |
| `final_transfer_id` | uuid null | si salda una transferencia del resumen final |
| `created_by_user`, `version`, `created_at`, `deleted_at` | | |

**`final_transfers`** — la "foto" del resumen al finalizar
| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid PK | |
| `group_id`, `from_participant`, `to_participant` | uuid | |
| `currency`, `amount_cents` | | una transferencia por moneda |
| `status` | text | `pendiente` / `pagada` |
| `paid_at`, `marked_by` | | marcar "pagada" crea el `settlement` correspondiente |

Al reabrir el grupo, las pendientes se descartan; al volver a finalizar se recalculan.

**`audit_log`** — historial "quién cambió qué" (lo llena un trigger, nadie escribe a mano)
| `id` bigserial | `group_id` | `entity` (`expense`, `settlement`, `participant`, `group`) | `entity_id` | `action` (`crear`, `editar`, `borrar`, `restaurar`, `finalizar`, `reabrir`) | `actor_user` | `actor_participant` | `before` jsonb | `after` jsonb | `created_at` |
|---|---|---|---|---|---|---|---|---|---|

**Notificaciones**
- `push_subscriptions`: `user_id`, `endpoint` (único), `p256dh`, `auth`, `user_agent`, `created_at`.
- `notification_prefs`: `user_id`, `group_id` null (null = global), `channel` (`push`/`email`), `event` (`gasto_nuevo`, `grupo_finalizado`, `recordatorio_deuda`), `enabled`.
- `notification_log`: `user_id`, `dedup_key` **único** (ej. `finalizado:{group}:{user}`), `channel`, `sent_at` → garantiza no repetir avisos.

**`rate_limits`** — `key` (ej. `crear_grupo:{ip_hash}`), `window_start`, `count`. Usada por una función `check_rate_limit()` desde las funciones del servidor (login, crear grupo, cargar gasto, unirse por link).

**`entitlements`** *(vacía en v1, preparada para cobrar)* — `id`, `user_id` null, `group_id` null, `product` (`pase_viaje`, `mensual`), `source` (`manual`, `mercadopago`…), `starts_at`, `ends_at`. Los flags `is_premium` de `profiles`/`groups` se derivan de acá cuando haya pagos.

### Índices principales
- `expenses (group_id, spent_on desc, created_at desc) where deleted_at is null` → lista paginada (cursor, no offset).
- `expense_payers (participant_id)`, `expense_splits (participant_id)`.
- `settlements (group_id, paid_on)`, `final_transfers (group_id, status)`.
- `share_links (token)` único, `group_members (user_id)`, `participants (group_id)`.
- `audit_log (group_id, created_at desc)`, `groups (created_at)` y `groups (status)` para `/admin`.

### Reglas RLS (resumen; cada una con su test)
| Tabla | Leer | Escribir |
|---|---|---|
| `groups` | miembros | `owner` (nombre, monedas, finalizar, reabrir) |
| `participants`, `expenses`, `expense_*`, `settlements` | miembros | `owner`/`editor` **y** grupo `activo` |
| `participant_contacts` | owner/editor; viewer con permiso | owner/editor; cada uno el suyo |
| `final_transfers` | miembros | marcar pagada: owner/editor, o el que cobra |
| `share_links` | solo `owner` | solo `owner` (vía RPC) |
| `group_members` | miembros ven a miembros | solo vía `join_group()` / owner |
| `audit_log` | miembros | nadie (trigger) |
| `profiles` | uno mismo; superadmin todo | uno mismo, sin tocar `is_superadmin`/`is_premium` |
| `rate_limits`, `notification_log`, `entitlements` | nadie desde el navegador | solo service role |

Storage: bucket privado `receipts/{group_id}/{expense_id}.{ext}`, mismas reglas que `expenses`; se sirven con URL firmada de corta duración. Validación: JPG/PNG/WebP/HEIC, máx. 5 MB, y se comprime en el celular antes de subir.

---

## 3. Módulo de cálculo (`src/lib/calc/`, sin dependencias)

```
money.ts        formato $ 25.000,50 / US$ 100, parseo de "25.000,50", aritmética en centavos
split.ts        iguales | montos | porcentajes | partes → owed_cents (mayor resto)
balances.ts     por persona y por moneda: pagó, le correspondía, saldo; total por categoría
settle.ts       minimizar transferencias por moneda (exacto ≤15, greedy después)
types.ts        tipos de dominio compartidos con zod (validación cliente + servidor)
```

---

## 4. Estructura de pantallas (mobile-first)

### Públicas
| Ruta | Qué hay |
|---|---|
| `/` | Landing (etapa 8). Si el usuario ya tiene grupos → redirige a `/grupos`. |
| `/demo` | Crea una copia del viaje de ejemplo (Bariloche) y la abre, sin registrarse. |
| `/precios` | Gratis vs. premium (solo texto). |
| `/privacidad`, `/terminos` | Ley 25.326. |
| `/ingresar` | Email → link mágico. "Guardá tus grupos en cualquier celular." |
| `/u/[token]` | **Entrada por link**: nombre y emoji del grupo, "¿Quién sos?" con botones por participante (+ "No estoy en la lista" si es editor). Invitación sutil "Creá tu propio grupo gratis". |
| `/r/[token]` | Resumen final de solo lectura (sin alias salvo permiso). |

### App
| Ruta | Qué hay |
|---|---|
| `/grupos` | Lista de mis grupos (activos arriba, finalizados abajo), botón grande "Nuevo grupo". |
| `/grupos/nuevo` | **Una sola pantalla**: emoji + nombre + tipo (chips) + participantes como chips ("Vos" ya incluido, escribís nombres y Enter). Moneda y fechas en "Más opciones" (colapsado). Botón "Crear" → va directo a cargar el primer gasto. |
| `/g/[id]` | Encabezado con emoji, nombre y **tu saldo por moneda** ("Te deben $ 12.300 · Debés US$ 40"). Pestañas: **Gastos · Saldos · Personas**. Botón flotante **＋** siempre visible. |
| ↳ Gastos | Lista agrupada por día, scroll infinito, filtro por persona/categoría. Indicador "sin conexión · 2 cambios por subir". |
| ↳ Saldos | Total del grupo y por categoría (pesos y dólares por separado); tarjeta por persona (pagó / le correspondía / saldo); **"Quién le paga a quién"** con alias y botón "Copiar alias"; botón "Registrar pago". |
| ↳ Personas | Participantes, alias/CBU, partes por defecto, quién ya eligió "Soy…". |
| `/g/[id]/gasto/nuevo` (hoja inferior) | **Monto** grande con teclado numérico abierto + moneda al lado → descripción (con sugerencia de categoría) → "Pagó: Vos" (tocás para cambiar o "varios") → "Entre: todos" (tocás para elegir algunos o cambiar a montos / % / partes) → **Guardar**. Fecha "hoy" editable. Foto del ticket. Caso típico: 3 toques + monto + descripción < 10 s. |
| `/g/[id]/gasto/[gid]` | Detalle: quién pagó, cómo se dividió, foto, **historial de cambios**, editar/borrar. |
| `/g/[id]/pago/nuevo` | "¿Quién pagó? → ¿A quién? → ¿Cuánto?" con sugerencia de la deuda pendiente. |
| `/g/[id]/compartir` | Se muestra también justo después de crear el grupo (con "Saltear"). Textos: **"¿Querés que tus amigos también puedan cargar gastos? Mandales este link."** → botón grande Compartir / Copiar / QR. Debajo, más chico: **"¿Preferís que solo puedan ver lo que cargás? Copiá este otro link."** Al pie, en gris: *"Si vas a cargar todo vos, podés saltear este paso."* Regenerar link en "Más opciones". |
| `/g/[id]/ajustes` | Nombre, emoji, fechas, moneda por defecto, permitir alias a "solo ver", notificaciones del grupo, exportar/borrar grupo, **Finalizar**. |
| `/g/[id]/resumen` | Resumen final: transferencias con "Marcar pagada", progreso "3 de 5 saldadas", descargar **PDF** / **Excel/CSV**, compartir link de resumen, "Reabrir grupo". |
| `/cuenta` | Nombre, login/guardar grupos, notificaciones (con instrucciones para iPhone: Compartir → "Agregar a inicio"), instalar app, exportar/borrar mis datos, versión "v0.1.0", "Hecho por Flor". |
| `/admin` | Solo `is_superadmin` (verificado en el servidor): grupos por día, activos, finalizados, promedio de participantes y gastos, usuarios registrados vs. anónimos, premium, conversión viral (llegaron por link → crearon grupo). |

### Componentes transversales
- Pie "Hecho por Flor · vX.Y.Z" (versión leída de `package.json`).
- `<AdSlot id="..." />`: espacio reservado de altura fija (no mueve el contenido), oculto para premium; solo en `/grupos`, pestaña Saldos y resumen; nunca en el formulario de gasto.
- `<PremiumGate feature="...">`: muestra el candado y lleva a `/precios`.
- Banner de instalación de la PWA y de estado sin conexión.

---

## 5. Puntos para que decidas

1. **Nombre de la app** (para manifest, dominio, PDF y SEO). "Vaquita" es solo nombre de trabajo.
2. **Cuentas anónimas de Supabase** como base de "sin registrarse" (recomendado, sección 1.1).
3. ~~Premium~~ **Decidido: sin premium por ahora.** Todo gratis y liberado, sin candados, sin página de precios y sin anuncios. Solo quedan en la base las columnas `is_premium` (sin uso) para no tener que migrar si algún día se cobra.
   **A futuro**, el premium va a incluir: descargar el PDF y los links para compartir el grupo. (Se programa todo de forma que después se pueda poner el candado en esas dos funciones sin rehacer nada.)
4. **Quién edita gastos**: propuesta = cualquier editor puede editar/borrar cualquier gasto (queda en el historial), como es normal entre amigos.

---

## 6. Paleta de colores (propuesta)

- **Marca** (ajustada al logo de Flor): celeste `#0369A1` (botones), celeste del logo `#84C2E4` (detalles), azul del logo `#284466` (títulos), dorado del logo `#E9AC38` (acento), fondo `#FAFAF7`.
- **Logo:** `public/brand/logo.png` (transparente, para la app) y el de fondo verde `#F4FFE5` para el ícono del celular. Favicon = solo el símbolo, sin la palabra.
- **Saldos:** verde = te deben, rojo = debés. Se usan **solo** para plata, ningún color de persona es verde o rojo puro para no confundir.
- **Personas (12):** coral `#D9480F`, naranja `#C2410C`, mostaza `#A16207`, oliva `#4D7C0F`, verde agua `#0F766E`, petróleo `#0E7490`, azul `#1D4ED8`, índigo `#4338CA`, violeta `#7E22CE`, fucsia `#A21CAF`, rosa `#BE185D`, pizarra `#475569`. Todos con buen contraste para la inicial en blanco. Se guarda la clave (no el código) para poder ajustar tonos o modo oscuro sin tocar datos.
- Cada persona aparece siempre con su círculo de color e inicial: en gastos, saldos, transferencias y PDF.
