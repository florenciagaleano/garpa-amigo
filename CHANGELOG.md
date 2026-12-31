# Changelog

Todos los cambios importantes de Garpa Amigo se anotan acá.
Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) · Versionado: [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado
- **Portada nueva**, a todo el ancho en compu: ejemplo con tres casos (viaje, asado y casa), pasos con recortes reales de la app, guías, preguntas e instalación. Las dos guías usan el mismo encabezado. Las pantallas de la app no cambian.
- **Cartel para activar los avisos** dentro del grupo (antes solo estaban en la 🔔). Si lo cerrás, no vuelve. La portada aclara que se activan.
- **Compartir PDF**: botón aparte en el celular, para mandarlo directo por WhatsApp.
- **Excel con formato** (`.xlsx`): hoja de resumen y hoja de gastos con filtros, montos y fechas de verdad. El CSV sigue como opción.
- Las hojas (nuevo gasto, pagos, ajustes) suben con animación y **se cierran arrastrándolas hacia abajo**.
- **Google**: título y descripción con lo que busca la gente, mapa del sitio, `robots.txt` y dos guías (`/dividir-gastos-de-viaje` y `/dividir-la-cuenta`), con las cuentas hechas por el motor de la app. Los grupos siguen fuera de Google.
- **Pantalla de inicio** animada al abrir la app instalada (una vez por apertura; en el navegador no aparece). Para verla: `/?inicio&splash`.
- Preparación para **Google Play**: `/.well-known/assetlinks.json` vincula el sitio con la app de Android `com.garpaamigo.app` (paquete TWA hecho con PWABuilder), así se abre sin barra del navegador.
- `assetlinks.json` suma las huellas de firma de Google Play (la app instalada desde la tienda la firma Google), además de la clave de subida.
- El manifest suma `id` fijo y categorías (finanzas, utilidades).

### Corregido
- **Nombre del grupo**: en celulares angostos se veía una sola letra; ahora va entero, en su propio renglón.
- **Saldos**: el alias/CBU se cortaba en todos los celulares.
- Botones muy chicos para el dedo (volver, cerrar, registrar pago, cambiar, copiar link) y textos grises con poco contraste.
- **Descargar PDF** ahora descarga en el celular, en vez de abrir el menú de compartir.
- Algunas pantallas (nuevo grupo, nuevo gasto, personas y saldos) se deslizaban de costado en celulares con la letra agrandada o con nombres largos.
- En la pantalla del grupo, el botón "Cargar gasto" tapaba los links del pie de página.
- Los headers de seguridad (CSP, X-Frame-Options, etc.) pasan a `next.config.ts`: en Netlify, los de `netlify.toml` no llegaban a las páginas, solo a imágenes y archivos.
- Privacidad ya no dice que un grupo se puede borrar desde sus ajustes (esa opción todavía no existe): se pide por contacto.

## [0.7.0] - 2026-12-10

### Agregado
- **Landing** en la portada: qué es, un viaje de ejemplo ("Bariloche con amigos") con quién le paga a quién calculado por el mismo motor de la app (pesos y dólares por separado), cómo funciona en 3 pasos, qué tiene, preguntas frecuentes y "Crear grupo gratis".
- Si en ese dispositivo ya hay grupos, la portada lleva directo a "Tus grupos" (así la app instalada abre donde importa). Con `/?inicio` se ve igual la landing.
- **Instalar la app** en el celu y la compu: botón directo en Chrome y Edge (Android y compu) e instrucciones para iPhone, Android y Mac. Está en la landing y al pie de "Tus grupos"; si ya está instalada, no molesta.
- Páginas de **Privacidad** (Ley 25.326, con el texto de la Agencia de Acceso a la Información Pública) y **Términos**, con links al pie de todas las pantallas.
- Vista previa linda al compartir el link (título, descripción y logo).
- Test del viaje de ejemplo con las cuentas hechas a mano (144 tests en total).

### Para publicar
- Opcional: `NEXT_PUBLIC_CONTACT_EMAIL` en Netlify para mostrar un mail de contacto en Privacidad y Términos.

## [0.6.0] - 2026-12-10

### Agregado
- **Modo sin conexión**: la app se instala con un service worker y abre sin señal. Cada grupo guarda en el celular lo último que se vio y avisa desde cuándo ("📵 Sin conexión…"). Los gastos cargados sin señal quedan en "Por subir" y se suben solos al volver internet, sin duplicarse. Si una página nunca se abrió en ese celular, se muestra una pantalla de "Estás sin conexión".
- **Avisos push** (🔔 en cada grupo), opcionales y cada tipo se puede apagar:
  - "Ana cargó 'Cena': $ 45.000".
  - "Se finalizó el grupo: tenés que pagarle $ 12.500 a Ana" (o cuánto te tienen que pagar).
  - Recordatorio de pago si a los 3 días seguís debiendo (uno solo; tarea programada diaria en Netlify).
  - Nunca se repite el mismo aviso. En iPhone explica cómo instalar la app, porque ahí solo funcionan instalada.
  - La base decide a quién avisar y solo el servidor puede pedirlo (con la clave secreta).
- **Panel /admin** con métricas sacadas de la base: grupos por día (30 días), activos, finalizados, promedio de personas y de gastos por grupo, usuarios, premium y crecimiento viral (quienes entraron por un link y después crearon su grupo). Protegido por el rol superadmin en la base, no por la URL.
- Base de datos: `admin_metrics`, `save_push_subscription`, `set_notification_pref`, `claim_notifications`, `claim_debt_reminders` y `drop_push_subscription`, con 10 tests de seguridad nuevos (143 tests en total).

### Cambiado
- Fondo de la app en un beige cálido (`#f5eee2`) en vez de casi blanco.

### Para publicar
- Cargar en Netlify `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (están en `.env.local`) y `SUPABASE_SERVICE_ROLE_KEY`. Sin ellas la app anda igual, pero sin avisos.

## [0.5.0] - 2026-12-10

### Agregado
- **Finalizar el grupo** (quien lo creó, desde Saldos): muestra antes el resumen final y después deja el grupo de solo lectura. La base verifica que las transferencias salden todas las cuentas, en cada moneda, antes de cerrarlo.
- **Resumen final** con "Marcar pagada" en cada transferencia y el avance ("1 de 2 transferencias pagadas"). La pueden marcar quien cobra o quien puede cargar gastos; marcarla registra el pago y se puede deshacer.
- **Reabrir el grupo**: vuelve a dejar cargar gastos; las transferencias pendientes se recalculan al finalizar de nuevo y las pagadas quedan registradas.
- **PDF** con logo, participantes con su color, quién le paga a quién (con alias y estado), resumen por persona y por categoría, y el detalle de gastos. Pie con "Hecho con Garpa Amigo · por Flor" y la versión. En el celular se abre el menú de compartir para mandarlo directo por WhatsApp.
- **Excel (CSV)**: gastos con lo que le toca a cada uno, saldos y transferencias; con tildes y montos que Excel entiende ("1234,50").
- **Link de resumen de solo lectura** (`/r/...`): se ve sin entrar al grupo, sin alias salvo que el grupo lo permita, no se indexa ni se filtra como referencia.
- Las funciones que a futuro van a ser premium (PDF, Excel y links) pasan por un solo lugar (`src/lib/premium.ts`); hoy todo es gratis.
- Base de datos: `finalize_group`, `reopen_group`, `mark_final_transfer` y `group_summary`, con 6 tests de seguridad nuevos (125 tests en total).

### Cambiado
- Al entrar a un grupo finalizado se abre directo en Saldos, con un aviso arriba.

## [0.4.0] - 2026-12-10

### Agregado
- Ajustes del grupo (solo para quien lo creó, botón ⚙︎): nombre, emoji, tipo, fechas, moneda por defecto y si quienes solo ven pueden ver los alias.
- La app recuerda en cada celular la última moneda que usaste en cada grupo: si cargás varios gastos en dólares, no tenés que cambiarla cada vez.
- En Gastos: total gastado por moneda ("Gastaron $ 50.000 y US$ 200 en total") y filtro Todos / Pesos / Dólares cuando hay de las dos.
- Datos de ejemplo (`supabase/seed.sql`): un viaje a Bariloche con 5 personas en pesos y dólares, y una salida con 3 personas.
- Tests de los datos de ejemplo (saldos calculados a mano), de la moneda recordada y de que solo quien creó el grupo cambia sus ajustes (110 tests en total).

### Cambiado
- La etapa de "monedas y cotizaciones" queda solo en monedas: pesos y dólares siempre por separado, sin cotización ni conversión.

### Corregido
- Si alguien abría el link de un grupo por primera vez, sin sesión, podía ver "No tenés permiso" en vez de cargar bien.
- Se evita crear dos cuentas anónimas para la misma persona cuando varias partes de la pantalla piden la sesión a la vez.

## [0.3.0] - 2026-12-07

### Agregado
- Pantalla del grupo con tres pestañas: Gastos, Saldos y Personas. Arriba, tu saldo en pesos y en dólares.
- Cargar gasto en pocos toques: monto, qué fue y Guardar. Por defecto paga quien carga y se divide entre todos en partes iguales.
- División por montos, porcentajes o partes, varios pagadores y gastos en pesos o dólares (cada moneda por separado, sin conversión).
- Categoría sugerida según la descripción (por ejemplo "Super" → Súper).
- Editar, borrar y restaurar gastos, con historial de quién lo cargó y qué cambió.
- Saldos: quién le paga a quién con la menor cantidad de transferencias, cuánto puso cada uno y totales por categoría.
- Registrar pagos entre personas (también pagos parciales) y borrarlos.
- Personas: sumar, cambiar nombre, alias o CBU, email, "cuenta como" (por ejemplo una pareja cuenta como 2) y sacar del grupo sin perder sus gastos.
- Tiempo real: si otra persona carga o edita algo, la pantalla se actualiza sola.
- Lista "Mis grupos" y pantalla para crear un grupo.
- Base de datos: cálculo de saldos y totales en el servidor (`group_balances`, `group_totals`), respetando los permisos de cada persona.
- Tests nuevos para el formulario de gastos, los saldos y el historial (102 en total).

### Pendiente
- Fotos de tickets (queda para más adelante).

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
