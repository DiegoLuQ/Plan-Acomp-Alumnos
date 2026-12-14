# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Contexto

Plataforma multi-tenant para colegios chilenos que gestiona las **Pautas de Acompañamiento
Pedagógico** del Decreto 67/2018. Next.js 14 (App Router, Server Actions) + Prisma + MySQL 8.

**El código, los comentarios, los identificadores y los mensajes de error están en español.**
Mantener esa convención: `getContexto`, `exigir`, `puedeEditar`, `sugerirResultado`, etc.

La arquitectura completa está en [`plan.md`](./plan.md) (§3 modelo de datos, §4 seguridad,
§5 portal —retirado, ver invariante 3—, §6 promoción). El [`README.md`](./README.md) tiene la puesta en marcha y las
cuentas de demostración.

## Comandos

```bash
npm run dev              # desarrollo — http://localhost:3000
npm run build            # prisma generate && next build
npm run typecheck        # tsc --noEmit — la verificación real (el build ignora ESLint)
npm run lint             # next lint

npm run db:migrate       # crear y aplicar migración (prisma migrate dev)
npm run db:push          # empujar el schema sin migración (solo en desarrollo)
npm run db:seed          # catálogo global: progresión de niveles, dimensiones, estrategias
npm run db:demo          # datos de demostración del Colegio Macaya
npm run db:colegio -- …  # alta de un establecimiento nuevo + su primer ADMIN
npm run db:studio        # explorador visual
npm run db:reset         # ⚠️ borra y recrea la base
```

No hay suite de tests. **`npm run typecheck` es la verificación principal antes de dar por
terminado un cambio** — `next.config.mjs` desactiva ESLint durante el build, así que un error
de lint no se detecta solo.

Tras tocar `prisma/schema.prisma`: `npm run db:migrate` (genera el cliente de paso). Si solo
cambian los tipos generados, basta `npm run db:generate`.

## Las cuatro invariantes del sistema

Son decisiones estructurales, no convenciones. Romper cualquiera de ellas es un bug de
seguridad o de cumplimiento normativo, no un detalle de estilo.

### 1. El aislamiento entre colegios es estructural

`src/lib/prisma-tenant.ts` es una Prisma Client Extension que inyecta `colegioId` en toda
consulta sobre los modelos del set `MODELOS_TENANT`.

- En Server Actions y Server Components del dashboard se obtiene el cliente con
  `getContexto()` (devuelve `{ sesion, db }`) o `getTenantDb()` de `src/lib/session.ts`.
- **`findUnique` lanza excepción en los modelos tenant** (Prisma no admite filtros extra en
  su `where`). Usar `findFirst`.
- `update` y `delete` por id pasan sin filtro: el cliente tenant no puede acotarlos. El
  patrón establecido es **leer primero con `db.<modelo>.findFirst(...)` para verificar
  pertenencia y recién entonces escribir con el `prisma` base** (o `assertPertenece()`).
  Por eso muchos `actions.ts` importan ambos clientes; no es un descuido.
- Al agregar un modelo con `colegioId` al schema, **hay que agregarlo a `MODELOS_TENANT`**.
- `prisma` crudo (`src/lib/prisma.ts`) solo para: modelos globales (`Dimension`,
  `EstrategiaBase`, `ResponsableCatalogo`, `ProgresionNivel`, `PeriodoEscolar`, `Colegio`),
  auditoría, y las escrituras ya verificadas descritas arriba.

### 2. El middleware autentica; no autoriza

`src/middleware.ts` corre en Edge Runtime: **no puede usar Prisma ni bcrypt**. Solo verifica
la firma del JWT (`jose`), redirige a `/login`, fuerza `/cambiar-password` cuando la clave es
provisoria y descarta los tokens con rol `APODERADO` (rol retirado). Todo lo que decida ahí tiene que caber en
el payload del token.

La autorización real vive en cada Server Action, con `exigir(sesion.rol, 'permiso')` de
`src/lib/permisos.ts` como primera línea después de `getContexto()`. La matriz de permisos es
fuente única de verdad para la UI y para el servidor; la UI nunca es la autorización.

El sidebar declara sus secciones en `components/layout/sidebar.tsx`: cada ítem nombra el
permiso que lo habilita y el componente filtra contra `permisosDe(sesion.rol)`. Agregar una
pantalla nueva es agregar el permiso al `Permiso` union, ponerlo en las filas de la matriz
que corresponda, declarar el ítem en el sidebar y **volver a exigirlo en la página** — lo
último es lo que de verdad protege. En páginas se usa `exigirEnPagina()` de
`src/lib/session.ts` (redirige a `/sin-acceso` en vez de un 500); en Server Actions,
`exigir()`, que lanza.

Permisos por objeto (no por rol) viven aparte: `puedeEditar()` en
`src/app/(dashboard)/pautas/permisos-pauta.ts` — solo creador, co-creadores o ADMIN. Esos
helpers están fuera de `actions.ts` porque un archivo `'use server'` solo puede exportar
funciones async.

### 3. La familia no tiene acceso a la plataforma

El portal de apoderados (consulta pública con RUT + PIN, `/mis-pupilos` y el rol
`APODERADO`) **se retiró** el 2026-11-16. Respaldo del código eliminado:
`../respaldo-portal-2026-11-16.tar.gz`. Hoy toda la plataforma es interna del establecimiento
y **no existe ningún endpoint sin autenticar**: no agregar uno sin una revisión de seguridad
equivalente a la que tenía `api/portal/consultar` (acotar por colegio, rate limiting,
mensaje idéntico ante fallo, latencia equivalente con `compararSenuelo()`).

- El rol `APODERADO` sigue en el enum de Prisma por las cuentas y registros históricos, pero
  no se asigna (`rolesAsignablesPor`), el login lo descarta (`membresiasHabilitadas`),
  `cambiarColegio` lo rechaza y el middleware borra cualquier token con ese rol.
- El modelo `Apoderado` (ficha de contacto) **se conserva**: lo usa la Carta de Compromiso.
- Las columnas `visibleApoderado` (pauta y bitácora), `consultaPublicaActiva`,
  `consultaRequierePin`, `consultaVigenciaDias` y los modelos `AccesoConsulta` /
  `IntentoConsulta` quedan en el schema sin uso; no se migró para no perder datos. Las
  escrituras que siguen poniendo `visibleApoderado: false` son inocuas.

### 4. El sistema sugiere la promoción; el equipo directivo decide

`src/lib/promocion.ts` aplica los Arts. 10 y 11 del Decreto 67 (asistencia ≥85%, promedio
≥4.0, 4.5 con una reprobada, 5.0 con dos o más). Todo caso en riesgo queda con
`requiereRevision: true` y **bloquea `aplicarProceso()`** hasta que un ADMIN lo resuelve, tal
como exige el análisis deliberativo del Art. 12. Nunca convertir la sugerencia en decisión
automática.

`aplicarProceso()` es transaccional por lotes de 100 e idempotente (`detalle.aplicado`,
`@@unique([estudianteId, periodoId])`). Al aplicarse: archiva las pautas del año de origen,
lo cierra y activa el año de destino.

## Identidad (`Persona`) y membresía (`Usuario`)

Son dos cosas distintas y confundirlas es la fuente de error más probable en este código:

- **`Persona`** es la identidad, única en toda la plataforma (`rut` y `email` con `@unique`
  global). Ahí viven el nombre y **todas las credenciales**: una persona tiene una sola
  contraseña aunque trabaje en varios colegios.
- **`Usuario`** es la membresía: `colegioId` + `personaId` + `rol` + `estado`. Conserva el
  nombre y el `id` históricos a propósito — **todas las FK del sistema apuntan aquí**
  (`creadorId`, `evaluadorId`, `profesorJefeId`, `generadoPorId`, `LogAuditoria.usuarioId`),
  y deben quedar atadas al colegio donde ocurrió el acto, no a la persona en abstracto.

Consecuencia práctica: `usuario.nombre` **no existe**. Se lee `usuario.persona.nombre`, y los
`orderBy` van por `{ persona: { nombre: 'asc' } }`. Solo `Usuario` está en `MODELOS_TENANT`;
`Persona` no tiene `colegioId` y por lo tanto **no lleva filtro automático** — toda consulta
sobre ella es responsabilidad manual.

En la sesión conviven ambos: `sesion.usuarioId` es la membresía activa (lo que va en las FK)
y `sesion.personaId` la identidad (lo que permite cambiar de colegio).

**Multi-colegio.** `crearUsuario` detecta si el correo o el RUT ya existen y, en vez de
duplicar, agrega una membresía conservando la contraseña. `admiteVariosColegios()` restringe
eso a ADMIN, SUPERADMIN y DIRECTIVO: un docente o especialista pertenece a un solo
establecimiento.

`cambiarColegio()` ya no pide contraseña — con identidad única la sesión se autenticó una
sola vez y el cambio solo re-firma el JWT con la membresía de destino.

## SUPERADMIN

Único rol que opera por encima de un establecimiento. Puede crear colegios
(`/plataforma/colegios`) y entrar a cualquiera; al hacerlo **se le crea la membresía si no la
tiene**, porque sin una fila `Usuario` en ese colegio no podría registrar nada.

🔒 `rolesAsignablesPor()` impide que un ADMIN otorgue SUPERADMIN. Sin esa regla, el
administrador de cualquier colegio se fabricaría acceso a todos los demás.

Primer superadmin: `npm run db:colegio -- … --superadmin` (después ya no hace falta el
script).

**Invariante que no se toca: un solo colegio activo por request.** La extensión de Prisma se
construye con un `colegioId` fijo (`session.ts`) y todo el aislamiento descansa en eso —
incluso para el SUPERADMIN, que cambia de contexto pero nunca ve dos colegios a la vez. Si
alguna vez se necesita un reporte consolidado, debe ser una ruta de lectura explícita y
auditada aparte, jamás aflojando la extensión. Hoy son `/seguimiento`, `/pautas` y `/`, con
el selector `?colegio=` de `(dashboard)/colegio-consulta.ts`: se elige un colegio (uno a la
vez) entre `colegiosConsultablesPor` —los que administra un ADMIN/SUPERADMIN, o donde un
DIRECTIVO también es directivo—, la consulta filtra `colegioId` a mano con el cliente base,
todo es solo lectura y se audita como `CONSULTAR_SEGUIMIENTO` / `CONSULTAR_PAUTAS`.

**Alcance de pautas por rol.** Cada usuario ve solo las pautas que creó o co-crea
(`soloParticipante`), salvo el DIRECTIVO, que ve todas las de su colegio en modo lectura
(`alcancePautas` / `veTodasLasPautas` en `permisos-pauta.ts`). Va por rol y no por permiso:
es obligatorio y no se quita desde `/admin/roles`. Las pantallas de escritura (editar,
compromiso, bitácora de la pauta) siguen exigiendo ser participante.

Las únicas escrituras que cruzan el límite de tenant son `crearColegio` y
`guardarEstablecimiento`; ambas usan el cliente base porque `Colegio` es la raíz del
aislamiento y no puede filtrarse por sí mismo. En la segunda, el `colegioId` sale **siempre**
de la sesión y nunca del formulario.

Excepción acotada: `crearUsuario` y `editarUsuario` pueden agregar o quitar (soft delete) la
membresía de un rol multi-colegio en **otros** colegios (`agregarMembresiaEnColegio` /
`quitarMembresiaEnColegio` en `admin/usuarios/alta.ts`). La edición solo toca membresías si
el formulario envía `gestionaColegios`. 🔒 Los ids del
formulario se cruzan contra `colegiosAdministrablesPor(sesion)` —colegios donde quien opera
es ADMIN vigente, o todos si es SUPERADMIN— y se rechaza cualquiera fuera de esa lista. No
amplía lo que esa persona ya podía hacer cambiándose de colegio. Cada alta se audita en el
colegio de destino.

## Otros patrones establecidos

**Períodos escolares.** El año activo **no** viaja en el JWT (obligaría a reemitir el token);
va en la cookie `periodo_activo`, pero `getPeriodoActivo()` **siempre lo valida contra los
períodos del colegio de la sesión** — sin eso sería un vector para leer otro tenant. La
matrícula, los cursos y la importación se filtran por el período activo. **Las pautas no:**
el año es solo un dato de la pauta (como su fecha y su curso), y los listados (`/`, `/pautas`,
`/seguimiento`) muestran todos los años por defecto, con filtro `?anio=` (`filtroAnio()` en
`(dashboard)/colegio-consulta.ts`, validado contra los períodos del colegio). Un período
`cerrado` rechaza escrituras.

**Concurrencia en pautas.** Bloqueo optimista: `guardarPauta()` hace `updateMany` con
`where: { id, version: versionRecibida }`; si afecta 0 filas lanza `ConflictoDeVersionError`
y se devuelve `{ conflicto: true }` al cliente. Cualquier escritura sobre una pauta debe
incrementar `version`.

**Ciclo de estados de la pauta.** `BORRADOR → EN_PROCESO → ELABORADA → FINALIZADA → ARCHIVADA`.
No hay botón "Finalizar": guardar la carta de compromiso (`guardarCompromisosPauta`) la deja
`ELABORADA`. Los PDF firmados van en **tres casilleros** (`DocumentoPauta.tipo`:
`PAUTA_FIRMADA`, `CARTA_FIRMADA`, `CIERRE_PLAN`; `@@unique([pautaId, tipo])`), y la pauta queda
`FINALIZADA` solo con los tres subidos **y** todas sus estrategias cerradas. El cierre del plan no
se acepta con estrategias abiertas, y con él subido la bitácora no admite reabrir una
estrategia. Eliminar cualquier documento de una pauta finalizada la devuelve a `ELABORADA`.
`DocumentoPauta` guarda el PDF en la base (`MEDIUMBLOB`, tenant), de hasta `MAX_MB_DOCUMENTO`
(3 MB), validando la firma `%PDF-`. Nunca seleccionar `contenido` en listados.

**Estrategia cerrada y avance.** El estado de una estrategia es el de su última anotación en la
bitácora (sin anotaciones = Pendiente). Está cerrada si es Cumplida, No cumplida o Descartada
(`estrategiaCerrada`). El avance de la pauta es `(estrategias cerradas + documentos) /
(estrategias + 3)` (`calcularAvance` en `permisos-pauta.ts`); se muestra en el detalle de la
pauta y en `/seguimiento`.

**Soft delete.** `deletedAt` en `Usuario`, `Apoderado`, `Estudiante` y `PautaAcompanamiento`.
Toda lectura filtra `deletedAt: null`.

**Correo de responsables.** `ResponsableCatalogo` tiene filas oficiales (`colegioId` null)
compartidas por todos los colegios, así que el correo **no** va ahí: va en
`ResponsableContacto` (tenant, uno por responsable y colegio), y lo configuran solo ADMIN y
SUPERADMIN en Administración → Estrategias → Responsables. El responsable con
`esProfesorJefe` no lleva correo: se toma del profesor jefe del curso del estudiante.
`correosDeResponsables()` de `src/lib/responsables.ts` resuelve ambos casos.

**Snapshot de curso.** `PautaAcompanamiento.cursoTexto` congela el curso al momento de crear
la pauta: el documento impreso conserva ese curso aunque el estudiante promueva o repita.

**Auditoría.** `registrarAuditoria()` de `src/lib/audit.ts` nunca lanza (un fallo al auditar
no debe tumbar la operación). Toda acción que modifica datos sensibles la invoca; agregar la
acción nueva al union `AccionAuditoria`. `LogAuditoria` no tiene FKs a propósito: los logs
sobreviven al borrado de lo que referencian.

**Contraseñas.** Todo el hashing vive en `src/lib/pin.ts` (bcrypt costo 12; el nombre del
archivo es histórico, de cuando también hasheaba los PIN del portal). La política de bloqueo (5 intentos → 15 min) está en `auth.ts` como
`MAX_INTENTOS_PASSWORD` / `MINUTOS_BLOQUEO_PASSWORD`; la comparten el login y el cambio de
establecimiento, no la dupliques.

**El login verifica la contraseña antes de revelar nada.** Un correo sin cuenta consume un
hash señuelo para que la latencia no lo delate, y la lista de establecimientos solo se
devuelve una vez que la clave calzó. Cualquier cambio ahí debe conservar ambas cosas.

**`useFormState` y `redirect()`.** Cuando un Server Action termina en `redirect()` no retorna
nada y el estado del formulario queda `undefined`. Leer `estado.error` ahí revienta el render.
Todos los formularios usan `estado?.error`; mantenerlo así aunque el action de hoy no
redirija.

**Contraseña provisoria.** `Persona.debeCambiarPassword` viaja en el JWT porque el middleware
corre en Edge y no puede consultar la base. Mientras esté en `true`, el middleware manda todo
a `/cambiar-password` — que vive fuera de `(dashboard)` para ser alcanzable sin el layout del
panel. Al cambiarla hay que **re-emitir el token**: si no, el flag viejo sigue
rebotando a la misma pantalla. Lo mismo aplica a `cambiarColegio`, que firma el flag de la
cuenta de destino.

**Correo.** `enviarCorreo()` sin `RESEND_API_KEY` imprime en consola en vez de enviar — el
desarrollo funciona sin credenciales y no se envía correo real por accidente.

**RUT.** Siempre normalizar con `normalizarRut()` y validar dígito verificador con
`validarRut()` (`src/lib/rut.ts`) antes de consultar o guardar.

**Niveles.** `NivelEducativo` es un enum con prefijos (`B1`…`M4`, `PK`, `K`, `EGRESO`) porque
los identificadores de enum no pueden empezar con dígito. Los rótulos y el nombre del curso
salen de `src/lib/niveles.ts` (`NOMBRE_NIVEL`, `nombreCurso()`); no construirlos a mano.

## Convenciones de código

- Rutas por grupos: `(auth)` login, `(dashboard)` app interna, `/cambiar-password` fuera del
  panel. `api/pautas/*` sirve los PDF, siempre con sesión.
- Cada ruta que escribe tiene su `actions.ts` local con `'use server'`. La carga de datos
  compartida entre páginas va en un `datos.ts` (ej. `pautas/datos.ts`).
- Entrada de Server Actions validada con **Zod** siempre. Los actions de formulario siguen la
  firma `(_prev: EstadoAccion, formData: FormData)` para `useActionState`; los que reciben
  objetos complejos toman un JSON string (`crearPauta(datosJson)`).
- Errores esperados se devuelven como `{ error: '...' }`; solo se lanza para condiciones que
  no deberían ocurrir (permiso ausente, registro fuera del tenant).
- Componentes base en `src/components/ui/index.tsx` — **un solo archivo**, con props en
  español (`variante`, `tamano`). Extenderlo ahí, no crear archivos sueltos por componente.
- Alias de importación `@/*` → `./src/*`. Tailwind, sin CSS suelto.

## Antes de instalar en un establecimiento real

`JWT_SECRET` propio (el de `.env.example` es de desarrollo y `auth.ts` tiene un fallback
inseguro si falta), credenciales de correo, HTTPS obligatorio (las cookies usan `Secure` en
producción), y crear el primer colegio + su ADMIN a mano — no existe registro público de
colegios por diseño. `datos.txt` contiene credenciales de la instancia local de prueba y no
debe replicarse en producción.
