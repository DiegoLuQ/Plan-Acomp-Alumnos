# 📄 PLAN MAESTRO DE ARQUITECTURA Y DESARROLLO — v2

## Plataforma de Pautas de Acompañamiento Pedagógico (Decreto 67/2018)

> **Versión 2** — Corrige los defectos de modelado de la v1 e incorpora: portal público de
> consulta para apoderados y estudiantes (RUT + PIN), entidad y rol Apoderado, estados de
> ciclo de vida en usuarios/estudiantes/matrículas, y el proceso de promoción de año escolar
> (2026 → 2027).

---

## 1. Resumen Ejecutivo y Objetivos

Plataforma web para establecimientos educacionales chilenos que permite confeccionar,
cocrear y hacer seguimiento a las **Pautas de Acompañamiento Pedagógico**.

### Objetivos clave

* **Multi-tenant estricto:** la información del Colegio A es inaccesible para el Colegio B,
  garantizado en la capa de datos y no solo por convención.
* **Multi-año con historia real:** cada año escolar es un período independiente; el curso de
  un estudiante en 2026 no se pierde cuando pasa a 2027.
* **Cocreación:** un creador principal asigna co-creadores para trabajar la pauta en equipo,
  con control de concurrencia.
* **Estructura en 3 dimensiones:** selección dinámica de subdimensiones (Convivencia y Salud
  Mental, Fortalecimiento de Aprendizajes, Asistencia y Revinculación).
* **Seguimiento continuo:** bitácora para evaluar periódicamente el avance de cada estrategia.
* **Acceso para la familia:** apoderados y estudiantes consultan la pauta finalizada sin
  necesidad de cuenta, mediante RUT del alumno + PIN, con control explícito de qué se publica.
* **Cierre de año automatizado:** proceso asistido de promoción / repitencia / egreso que
  genera las matrículas del año siguiente.

---

## 2. Stack Tecnológico

| Área | Decisión |
|---|---|
| Framework | Next.js 14+ (App Router, React Server Components) |
| Mutaciones | **Server Actions** por defecto. Rutas `/api` **solo** para: login/logout, subida de Excel, portal público y webhooks |
| Base de datos | MySQL 8 + **Prisma ORM** |
| UI | Tailwind CSS + Shadcn/ui (Radix) + Lucide Icons |
| Autenticación | JWT en cookie `httpOnly` `Secure` `SameSite=Lax`, firmado con **`jose`** (compatible con Edge Runtime) |
| Hashing | `bcrypt` (contraseñas y PIN) — coste 12 |
| Formularios | `react-hook-form` + `zod` (mismos esquemas Zod compartidos cliente/servidor) |
| Impresión / PDF | Vista nativa con `@media print` (sin librería PDF) |
| Importación masiva | `xlsx` para Excel, `papaparse` para CSV |
| Correo | **Resend** (o SMTP institucional vía `nodemailer`) — necesario para reset de clave y envío de PIN |
| Almacenamiento de archivos | Logos institucionales en `/public/uploads` (despliegue on-premise) o S3-compatible si es cloud |
| Rate limiting | Tabla `IntentoConsulta` en BD + caché en memoria; Redis si el despliegue escala |
| Testing | Vitest (unitario) + Playwright (E2E) — **obligatorio** para las pruebas de aislamiento multi-tenant |

### Nota crítica sobre `middleware.ts`

El middleware de Next.js corre en **Edge Runtime: no puede usar Prisma ni bcrypt**. Su único
rol es verificar la firma y vigencia del JWT y redirigir. **El guard real de multi-tenancy vive
en la capa de datos** (sección 4.A). No confiar en el middleware para autorización de datos.

---

## 3. Modelo de Datos (`prisma/schema.prisma`)

```prisma
datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// ══════════════════════════════════════════════════════════
// ENUMS
// ══════════════════════════════════════════════════════════

enum Rol {
  ADMIN          // Control total del establecimiento
  ESPECIALISTA   // PIE, Convivencia, Psicología
  DOCENTE        // Profesor jefe / de asignatura
  DIRECTIVO      // Lectura de todo el colegio, sin edición
  APODERADO      // Lectura SOLO de sus pupilos vinculados
}

enum EstadoUsuario {
  ACTIVO         // Puede iniciar sesión
  INACTIVO       // Desvinculado del colegio; conserva su historial
  SUSPENDIDO     // Suspensión temporal aplicada por ADMIN
  BLOQUEADO      // Bloqueo automático por intentos fallidos de login
}

enum EstadoEstudiante {
  ACTIVO
  RETIRADO       // Se fue del establecimiento durante el año
  TRASLADADO     // Cambio a otro establecimiento
  EGRESADO       // Terminó IV° Medio
  SUSPENDIDO     // Medida disciplinaria vigente
}

enum EstadoMatricula {
  VIGENTE
  RETIRADA
  TRASLADADA
  CERRADA        // El período escolar terminó y se procesó la promoción
}

enum ResultadoAcademico {
  PENDIENTE
  PROMOVIDO
  PROMOVIDO_CON_CONDICIONES
  REPITE
  RETIRADO
  EGRESADO
}

enum EstadoPauta {
  BORRADOR
  EN_PROCESO
  FINALIZADA
  ARCHIVADA      // Período cerrado: solo lectura
}

enum EstadoEstrategia {
  PENDIENTE
  EN_PROCESO
  CUMPLIDA
  NO_CUMPLIDA
  DESCARTADA
}

enum EstadoProcesoPromocion {
  BORRADOR       // Propuesta generada, aún editable
  EN_REVISION    // Revisada por el equipo directivo
  APLICADO       // Matrículas del año siguiente ya creadas (irreversible)
  ANULADO
}

enum Temporalidad {
  SEMANAL
  QUINCENAL
  MENSUAL
  BIMENSUAL
  CADA_45_DIAS
  SEMESTRAL
  OTRO
}

// Progresión estándar del sistema escolar chileno.
// Los identificadores de enum no pueden comenzar con dígito.
enum NivelEducativo {
  PK  // Prekínder
  K   // Kínder
  B1  B2  B3  B4  B5  B6  B7  B8   // 1° a 8° Básico
  M1  M2  M3  M4                   // I° a IV° Medio
  EGRESO
}

// ══════════════════════════════════════════════════════════
// MULTI-TENANCY
// ══════════════════════════════════════════════════════════

model Colegio {
  id      String  @id @default(uuid())
  nombre  String
  rbd     String  @unique
  logoUrl String?
  activo  Boolean @default(true)

  // Configuración del portal público de consulta
  consultaPublicaActiva Boolean @default(true)
  consultaRequierePin   Boolean @default(true)  // El PIN es opcional por establecimiento
  consultaVigenciaDias  Int     @default(180)   // Vigencia por defecto de un PIN

  usuarios                  Usuario[]
  estudiantes               Estudiante[]
  apoderados                Apoderado[]
  periodos                  PeriodoEscolar[]
  cursos                    Curso[]
  matriculas                Matricula[]
  pautas                    PautaAcompanamiento[]
  estrategiasPersonalizadas EstrategiaBase[]
  responsables              ResponsableCatalogo[]
  accesosConsulta           AccesoConsulta[]
  procesosPromocion         ProcesoPromocion[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model PeriodoEscolar {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  anio         Int       // Ej: 2026
  activo       Boolean   @default(false)  // Año por defecto en el selector global
  cerrado      Boolean   @default(false)  // Cerrado = solo lectura, no admite nuevas pautas
  fechaInicio  DateTime?
  fechaTermino DateTime?

  cursos             Curso[]
  matriculas         Matricula[]
  pautas             PautaAcompanamiento[]
  promocionesOrigen  ProcesoPromocion[]   @relation("PeriodoOrigen")
  promocionesDestino ProcesoPromocion[]   @relation("PeriodoDestino")

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([colegioId, anio])
  @@index([colegioId, activo])
}

// ══════════════════════════════════════════════════════════
// USUARIOS Y APODERADOS
// ══════════════════════════════════════════════════════════

model Usuario {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  rut          String
  nombre       String
  email        String
  passwordHash String
  rol          Rol           @default(DOCENTE)
  estado       EstadoUsuario @default(ACTIVO)

  // Seguridad de acceso
  ultimoAcceso        DateTime?
  intentosFallidos    Int       @default(0)
  bloqueadoHasta      DateTime?
  debeCambiarPassword Boolean   @default(true)
  resetTokenHash      String?   // ⚠️ SIEMPRE hasheado, nunca el token en claro
  resetTokenExpires   DateTime?

  apoderado             Apoderado?              // 1:1 opcional cuando rol = APODERADO
  cursosJefatura        Curso[]                 @relation("ProfesorJefe")
  pautasCreadas         PautaAcompanamiento[]   @relation("CreadorPauta")
  pautasCoCreadas       PautaCoCreador[]
  seguimientos          SeguimientoEstrategia[]
  pinesGenerados        AccesoConsulta[]
  promocionesEjecutadas ProcesoPromocion[]

  deletedAt DateTime?
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@unique([colegioId, rut])
  @@unique([colegioId, email])
  @@index([colegioId, rol, estado])
  @@index([email])
}

model Apoderado {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  rut      String
  nombre   String
  email    String?
  telefono String?
  activo   Boolean @default(true)

  // Vínculo opcional a una cuenta con rol APODERADO.
  // Si es null, el apoderado solo accede por el portal público (RUT + PIN).
  usuarioId String?  @unique
  usuario   Usuario? @relation(fields: [usuarioId], references: [id], onDelete: SetNull)

  estudiantes ApoderadoEstudiante[]

  deletedAt DateTime?
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@unique([colegioId, rut])
  @@index([colegioId, email])
}

model ApoderadoEstudiante {
  apoderadoId  String
  apoderado    Apoderado  @relation(fields: [apoderadoId], references: [id], onDelete: Cascade)
  estudianteId String
  estudiante   Estudiante @relation(fields: [estudianteId], references: [id], onDelete: Cascade)

  parentesco String? // "Madre", "Padre", "Tutor legal", "Abuela"
  esTitular  Boolean @default(false)
  createdAt  DateTime @default(now())

  @@id([apoderadoId, estudianteId])
  @@index([estudianteId])
}

// ══════════════════════════════════════════════════════════
// ESTUDIANTES, CURSOS Y MATRÍCULAS
// ══════════════════════════════════════════════════════════

model Estudiante {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  rut             String            // Validado con dígito verificador, sin puntos, con guion
  nombres         String
  apellidos       String
  fechaNacimiento DateTime?
  estado          EstadoEstudiante  @default(ACTIVO)

  matriculas         Matricula[]
  apoderados         ApoderadoEstudiante[]
  pautas             PautaAcompanamiento[]
  accesosConsulta    AccesoConsulta[]
  detallesPromocion  ProcesoPromocionDetalle[]

  deletedAt DateTime?
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@unique([colegioId, rut])   // 🔑 Impide duplicados en la carga masiva desde Excel
  @@index([colegioId, estado])
  @@index([colegioId, apellidos])
}

model Curso {
  id         String         @id @default(uuid())
  colegioId  String
  colegio    Colegio        @relation(fields: [colegioId], references: [id], onDelete: Restrict)
  periodoId  String
  periodo    PeriodoEscolar @relation(fields: [periodoId], references: [id], onDelete: Restrict)

  nivel  NivelEducativo
  letra  String         // "A", "B", "C"
  nombre String         // Texto de presentación e impresión: "1°A", "III°B"
  activo Boolean        @default(true)

  profesorJefeId String?
  profesorJefe   Usuario? @relation("ProfesorJefe", fields: [profesorJefeId], references: [id], onDelete: SetNull)

  matriculas         Matricula[]
  promocionesDestino ProcesoPromocionDetalle[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([colegioId, periodoId, nivel, letra])
  @@index([colegioId, periodoId])
}

/// Vincula a un estudiante con un curso dentro de un año escolar concreto.
/// Es la pieza que hace posible el multi-año real y el proceso de promoción.
model Matricula {
  id        String  @id @default(uuid())
  colegioId String                       // Denormalizado para el filtro de tenant
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  estudianteId String
  estudiante   Estudiante     @relation(fields: [estudianteId], references: [id], onDelete: Restrict)
  periodoId    String
  periodo      PeriodoEscolar @relation(fields: [periodoId], references: [id], onDelete: Restrict)
  cursoId      String
  curso        Curso          @relation(fields: [cursoId], references: [id], onDelete: Restrict)

  cursoTexto  String  // Snapshot del nombre del curso al momento de matricular
  numeroLista Int?

  estado    EstadoMatricula    @default(VIGENTE)
  resultado ResultadoAcademico @default(PENDIENTE)

  // Cierre académico del año — alimenta la sugerencia de promoción
  promedioFinal        Float?
  porcentajeAsistencia Float?
  asignaturasReprobadas Int    @default(0)

  fechaIngreso DateTime  @default(now())
  fechaRetiro  DateTime?
  motivoRetiro String?

  pautas           PautaAcompanamiento[]
  detallePromocion ProcesoPromocionDetalle[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([estudianteId, periodoId])   // Un estudiante, una matrícula por año
  @@index([colegioId, periodoId, estado])
  @@index([cursoId])
}

// ══════════════════════════════════════════════════════════
// PAUTAS
// ══════════════════════════════════════════════════════════

model PautaAcompanamiento {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  periodoId String
  periodo   PeriodoEscolar @relation(fields: [periodoId], references: [id], onDelete: Restrict)

  estudianteId String
  estudiante   Estudiante @relation(fields: [estudianteId], references: [id], onDelete: Restrict)

  matriculaId String?
  matricula   Matricula? @relation(fields: [matriculaId], references: [id], onDelete: SetNull)

  /// 📌 Snapshot en texto del curso al momento de guardar la pauta.
  /// Aunque el estudiante cambie de curso, repita o egrese, la pauta impresa
  /// conserva para siempre el curso que tenía cuando se creó.
  cursoTexto String

  creadorId   String
  creador     Usuario          @relation("CreadorPauta", fields: [creadorId], references: [id], onDelete: Restrict)
  coCreadores PautaCoCreador[]

  estado  EstadoPauta @default(BORRADOR)
  version Int         @default(1)   // Bloqueo optimista (ver §4.D)

  // Diagnóstico / situación académica
  objetivoGeneral         String  @db.Text
  promedioFinal           Float?
  porcentajeAsistencia    Float?
  asignaturasReprobadas   Int     @default(0)
  riesgoRepitencia        Boolean @default(false)
  promovidoSinCondiciones Boolean @default(false)

  /// Control explícito de publicación al portal de apoderados.
  /// Nada se muestra a la familia hasta que el equipo lo autoriza.
  visibleApoderado  Boolean   @default(false)
  fechaFinalizacion DateTime?

  estrategiasSeleccionadas EstrategiaPauta[]

  deletedAt DateTime?  // Soft delete
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt

  @@index([colegioId, periodoId, estado])
  @@index([estudianteId, periodoId])
  @@index([creadorId])
  @@index([colegioId, deletedAt])
}

model PautaCoCreador {
  pautaId   String
  pauta     PautaAcompanamiento @relation(fields: [pautaId], references: [id], onDelete: Cascade)
  usuarioId String
  usuario   Usuario             @relation(fields: [usuarioId], references: [id], onDelete: Cascade)
  createdAt DateTime            @default(now())

  @@id([pautaId, usuarioId])
  @@index([usuarioId])
}

// ══════════════════════════════════════════════════════════
// DIMENSIONES, ESTRATEGIAS Y SEGUIMIENTO
// ══════════════════════════════════════════════════════════

model Dimension {
  id     String @id @default(uuid())
  codigo String @unique // "CONVIVENCIA" | "FORTALECIMIENTO" | "ASISTENCIA"
  nombre String
  color  String @default("blue")
  orden  Int    @default(0)

  catalogo    EstrategiaBase[]
  estrategias EstrategiaPauta[]
}

model EstrategiaBase {
  id          String    @id @default(uuid())
  dimensionId String
  dimension   Dimension @relation(fields: [dimensionId], references: [id], onDelete: Restrict)

  titulo String
  orden  Int     @default(0)
  activo Boolean @default(true)

  /// null = estrategia global del catálogo oficial.
  /// Con valor = estrategia personalizada, aislada por FK real al colegio.
  colegioId String?
  colegio   Colegio? @relation(fields: [colegioId], references: [id], onDelete: Cascade)

  usos EstrategiaPauta[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([dimensionId, activo])
  @@index([colegioId])
}

model EstrategiaPauta {
  id      String              @id @default(uuid())
  pautaId String
  pauta   PautaAcompanamiento @relation(fields: [pautaId], references: [id], onDelete: Cascade)

  dimensionId String
  dimension   Dimension @relation(fields: [dimensionId], references: [id], onDelete: Restrict)

  /// Trazabilidad al catálogo: permite reportería agregada
  /// ("¿qué estrategias se usan más?") sin perder el snapshot del título.
  estrategiaBaseId String?
  estrategiaBase   EstrategiaBase? @relation(fields: [estrategiaBaseId], references: [id], onDelete: SetNull)

  titulo          String  // Snapshot inmutable: editar el catálogo no reescribe pautas históricas
  esPersonalizada Boolean @default(false)

  responsables        EstrategiaResponsable[]
  responsablesOtros   String?                 // Texto libre complementario
  temporalidad        Temporalidad            @default(MENSUAL)
  temporalidadDetalle String?                 // Requerido cuando temporalidad = OTRO

  observacion String? @db.Text
  orden       Int     @default(0)
  activo      Boolean @default(true)

  seguimientos SeguimientoEstrategia[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([pautaId])
  @@index([estrategiaBaseId])
}

model ResponsableCatalogo {
  id     String  @id @default(uuid())
  nombre String  // "UTP", "Profesor Jefe", "Inspectoría", "PIE", "Convivencia"
  activo Boolean @default(true)

  colegioId String?  // null = catálogo global
  colegio   Colegio? @relation(fields: [colegioId], references: [id], onDelete: Cascade)

  estrategias EstrategiaResponsable[]

  @@unique([colegioId, nombre])
  @@index([colegioId, activo])
}

model EstrategiaResponsable {
  estrategiaPautaId String
  estrategiaPauta   EstrategiaPauta     @relation(fields: [estrategiaPautaId], references: [id], onDelete: Cascade)
  responsableId     String
  responsable       ResponsableCatalogo @relation(fields: [responsableId], references: [id], onDelete: Cascade)

  @@id([estrategiaPautaId, responsableId])
  @@index([responsableId])
}

model SeguimientoEstrategia {
  id                String          @id @default(uuid())
  estrategiaPautaId String
  estrategiaPauta   EstrategiaPauta @relation(fields: [estrategiaPautaId], references: [id], onDelete: Cascade)

  evaluadorId String
  evaluador   Usuario @relation(fields: [evaluadorId], references: [id], onDelete: Restrict)

  fecha       DateTime         @default(now())
  estado      EstadoEstrategia @default(PENDIENTE)
  observacion String           @db.Text

  /// Por defecto la bitácora es interna. El equipo decide entrada por entrada
  /// qué se comparte con la familia en el portal.
  visibleApoderado Boolean @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([estrategiaPautaId, fecha])
  @@index([evaluadorId])
}

// ══════════════════════════════════════════════════════════
// PORTAL PÚBLICO DE CONSULTA (APODERADOS Y ESTUDIANTES)
// ══════════════════════════════════════════════════════════

/// PIN de consulta asociado a un estudiante. Se entrega al apoderado por
/// correo o en papel. Nunca se almacena en claro ni se puede recuperar:
/// si se pierde, se genera uno nuevo y el anterior queda revocado.
model AccesoConsulta {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  estudianteId String
  estudiante   Estudiante @relation(fields: [estudianteId], references: [id], onDelete: Cascade)

  pinHash String // bcrypt cost 12

  generadoPorId String?
  generadoPor   Usuario? @relation(fields: [generadoPorId], references: [id], onDelete: SetNull)
  enviadoA      String?  // Correo o teléfono destino, para trazabilidad
  enviadoEn     DateTime?

  expiraEn    DateTime
  revocado    Boolean   @default(false)
  usosTotales Int       @default(0)
  ultimoUso   DateTime?

  createdAt DateTime @default(now())

  @@index([colegioId, estudianteId, revocado])
  @@index([expiraEn])
}

/// Registro de intentos del portal público. Base del rate limiting y de la
/// detección de enumeración de RUT. Se purga a los 90 días.
model IntentoConsulta {
  id            String   @id @default(uuid())
  rutConsultado String
  ip            String
  userAgent     String?  @db.Text
  exito         Boolean
  motivoFallo   String?  // "RUT_NO_ENCONTRADO" | "PIN_INVALIDO" | "PIN_EXPIRADO" | "BLOQUEADO"
  createdAt     DateTime @default(now())

  @@index([rutConsultado, createdAt])
  @@index([ip, createdAt])
}

// ══════════════════════════════════════════════════════════
// PROMOCIÓN DE AÑO ESCOLAR
// ══════════════════════════════════════════════════════════

/// Tabla de progresión estándar del sistema escolar chileno.
/// Se puebla una sola vez en el seed y es global (no por colegio).
model ProgresionNivel {
  nivelOrigen  NivelEducativo @id
  nivelDestino NivelEducativo
}

/// Lote de promoción de un período a otro. Se genera como propuesta,
/// se revisa caso a caso y luego se aplica de forma idempotente.
model ProcesoPromocion {
  id        String  @id @default(uuid())
  colegioId String
  colegio   Colegio @relation(fields: [colegioId], references: [id], onDelete: Restrict)

  periodoOrigenId  String
  periodoOrigen    PeriodoEscolar @relation("PeriodoOrigen",  fields: [periodoOrigenId],  references: [id], onDelete: Restrict)
  periodoDestinoId String
  periodoDestino   PeriodoEscolar @relation("PeriodoDestino", fields: [periodoDestinoId], references: [id], onDelete: Restrict)

  estado EstadoProcesoPromocion @default(BORRADOR)

  ejecutadoPorId String
  ejecutadoPor   Usuario @relation(fields: [ejecutadoPorId], references: [id], onDelete: Restrict)

  generadoEn DateTime  @default(now())
  aplicadoEn DateTime?

  totalEstudiantes Int @default(0)
  totalPromovidos  Int @default(0)
  totalRepitentes  Int @default(0)
  totalEgresados   Int @default(0)

  detalles ProcesoPromocionDetalle[]

  @@unique([colegioId, periodoOrigenId, periodoDestinoId])
  @@index([colegioId, estado])
}

model ProcesoPromocionDetalle {
  id        String           @id @default(uuid())
  procesoId String
  proceso   ProcesoPromocion @relation(fields: [procesoId], references: [id], onDelete: Cascade)

  estudianteId String
  estudiante   Estudiante @relation(fields: [estudianteId], references: [id], onDelete: Cascade)

  matriculaOrigenId String
  matriculaOrigen   Matricula @relation(fields: [matriculaOrigenId], references: [id], onDelete: Cascade)

  cursoOrigenTexto     String
  nivelDestinoSugerido NivelEducativo?
  cursoDestinoId       String?
  cursoDestino         Curso?          @relation(fields: [cursoDestinoId], references: [id], onDelete: SetNull)

  resultado        ResultadoAcademico @default(PENDIENTE)
  motivoSugerencia String?            @db.Text  // "Asistencia 78% (<85%) + 3 asignaturas reprobadas"
  requiereRevision Boolean            @default(false)
  aplicado         Boolean            @default(false)
  observacion      String?            @db.Text

  @@unique([procesoId, estudianteId])
  @@index([procesoId, resultado])
  @@index([procesoId, requiereRevision])
}

// ══════════════════════════════════════════════════════════
// AUDITORÍA
// ══════════════════════════════════════════════════════════

/// Sin claves foráneas de forma deliberada: los logs deben sobrevivir a la
/// eliminación de cualquier entidad referida.
model LogAuditoria {
  id        String  @id @default(uuid())
  colegioId String
  usuarioId String?
  actorTipo String  @default("USUARIO") // USUARIO | APODERADO_PUBLICO | SISTEMA

  accion    String // "CREAR_PAUTA", "FINALIZAR_PAUTA", "APLICAR_PROMOCION", "CONSULTA_PORTAL"...
  entidad   String // "PautaAcompanamiento"
  entidadId String
  detalles  Json?  // Diff de campos { campo: { antes, despues } }

  ip        String?
  userAgent String?  @db.Text
  createdAt DateTime @default(now())

  @@index([colegioId, createdAt])
  @@index([entidad, entidadId])
  @@index([usuarioId, createdAt])
}
```

---

## 4. Seguridad y Multi-Tenancy

### A. Aislamiento por colegio — automático, no manual

El error más caro posible es un `findMany` sin `colegioId`. La v1 dependía de que el
desarrollador nunca lo olvidara. La v2 lo hace estructural mediante una **Prisma Client
Extension** que inyecta el tenant en toda operación.

```ts
// src/lib/prisma-tenant.ts
import { PrismaClient } from '@prisma/client';

/** Modelos que llevan colegioId y por tanto deben filtrarse siempre. */
const MODELOS_TENANT = new Set([
  'Usuario', 'Apoderado', 'Estudiante', 'Curso', 'Matricula',
  'PautaAcompanamiento', 'AccesoConsulta', 'ProcesoPromocion',
]);

export function prismaParaTenant(base: PrismaClient, colegioId: string) {
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !MODELOS_TENANT.has(model)) return query(args);

          if (operation === 'create') {
            (args as any).data = { ...(args as any).data, colegioId };
          } else if (operation === 'createMany') {
            const d = (args as any).data;
            (args as any).data = (Array.isArray(d) ? d : [d]).map((x) => ({ ...x, colegioId }));
          } else if ('where' in (args as any)) {
            (args as any).where = { ...(args as any).where, colegioId };
          }
          return query(args);
        },
      },
    },
  });
}
```

**Reglas de uso obligatorias**

1. Ningún Server Action ni ruta API importa `prisma` directamente: siempre a través de
   `await getTenantDb()`, que resuelve la sesión y devuelve el cliente ya acotado.
2. **`findUnique` está prohibido en los modelos tenant** — Prisma exige un selector único en
   su `where` y rechaza el `colegioId` extra. Usar `findFirst`. Se refuerza con una regla
   ESLint `no-restricted-syntax` que falla el build.
3. Las excepciones legítimas (login, portal público, tareas del sistema) usan el cliente
   crudo desde `src/lib/prisma-admin.ts`, un archivo con lista de importadores permitidos.

### B. Roles y permisos

| Rol | Alcance |
|---|---|
| **ADMIN** | Todo el establecimiento: usuarios, estudiantes, cursos, períodos, promoción, PIN, logs |
| **ESPECIALISTA** | Crea/edita pautas, registra seguimiento, asigna co-creadores, genera PIN |
| **DOCENTE** | Igual que ESPECIALISTA, pero limitado a estudiantes de los cursos donde tiene jefatura o participación |
| **DIRECTIVO** | Lectura de **todas** las pautas del colegio + dashboard de métricas. Sin edición |
| **APODERADO** | Lectura **solo** de los estudiantes vinculados en `ApoderadoEstudiante`, y solo de pautas con `visibleApoderado = true` |

> La v1 juntaba directivos y apoderados en un único rol `VISUALIZADOR`, lo que es peligroso:
> tienen alcances opuestos. Aquí están separados, y el alcance del apoderado se deriva de una
> relación real, no de un campo de texto.

### C. Estados y su efecto sobre el acceso

| Estado | Efecto |
|---|---|
| `Usuario.ACTIVO` | Login permitido |
| `Usuario.INACTIVO` | Login denegado. Su historial y autoría se conservan intactos |
| `Usuario.SUSPENDIDO` | Login denegado hasta que el ADMIN lo reactive |
| `Usuario.BLOQUEADO` | Automático tras 5 intentos fallidos; se libera solo tras `bloqueadoHasta` |
| `Estudiante.ACTIVO` | Admite nuevas pautas y matrículas |
| `Estudiante.RETIRADO` / `TRASLADADO` | No admite nuevas pautas; el historial permanece consultable |
| `Estudiante.EGRESADO` | Excluido del proceso de promoción; historial de solo lectura |
| `Matricula.VIGENTE` | Es la matrícula considerada al crear pautas del período |
| `Matricula.CERRADA` | El período fue procesado; no admite cambios |

### D. Concurrencia (bloqueo optimista)

**Prisma no implementa `version` automáticamente.** El patrón obligatorio es:

```ts
const r = await db.pautaAcompanamiento.updateMany({
  where: { id: pautaId, version: versionRecibida, deletedAt: null },
  data: { ...cambios, version: { increment: 1 } },
});

if (r.count === 0) {
  // Otro co-creador guardó primero. Se devuelve el estado actual al cliente
  // y se muestra un diálogo de conflicto en lugar de pisar los cambios.
  throw new ConflictoDeVersionError();
}
```

### E. Soft delete coherente

La v1 prometía que nada se borra físicamente, pero los `onDelete: Cascade` desde `Colegio` y
`Estudiante` borraban pautas y bitácoras de verdad. En v2:

* Todas las relaciones hacia datos históricos usan **`onDelete: Restrict`**.
* `Cascade` se reserva para tablas puente que no tienen valor propio (`PautaCoCreador`,
  `ApoderadoEstudiante`, `EstrategiaResponsable`, `EstrategiaPauta`, `SeguimientoEstrategia`).
* `deletedAt` en `Usuario`, `Apoderado`, `Estudiante` y `PautaAcompanamiento`.
* La eliminación real de un colegio es un script de purga explícito, fuera de la aplicación.

### F. Protección de datos personales (Ley 21.719)

El sistema almacena datos de **salud mental, derivaciones psicosociales y situación académica
de menores de edad**: categoría de datos sensibles bajo la Ley 21.719.

* Cifrado en tránsito obligatorio (HTTPS, HSTS).
* `observacion` de `SeguimientoEstrategia` y `objetivoGeneral` de la pauta: cifrado a nivel de
  columna en reposo si el despliegue no garantiza cifrado de disco.
* Publicación al portal **desactivada por defecto** (`visibleApoderado = false`): el equipo
  decide explícitamente qué comparte.
* Política de retención: pautas 5 años tras el egreso; `LogAuditoria` 2 años;
  `IntentoConsulta` 90 días. Job de purga programado.
* Registro de consentimiento del apoderado antes de activar su acceso al portal.
* Respaldo diario de la BD, cifrado y con restauración probada.

---

## 5. Portal de Consulta para Apoderados y Estudiantes

Dos vías de acceso, independientes entre sí:

```
┌──────────────────────────────┐     ┌──────────────────────────────┐
│  VÍA 1 — Portal público      │     │  VÍA 2 — Cuenta APODERADO    │
│  (sin cuenta)                │     │  (opcional)                  │
│                              │     │                              │
│  RUT del alumno + PIN        │     │  Email + contraseña          │
│  → 1 estudiante, 1 sesión    │     │  → todos sus pupilos         │
│  → sesión de 30 min          │     │  → sesión estándar           │
└──────────────────────────────┘     └──────────────────────────────┘
                 │                                   │
                 └─────────────┬─────────────────────┘
                               ▼
              Pautas con visibleApoderado = true
              + bitácora marcada como visible
              + botón de impresión
```

### A. Flujo del portal público

1. El apoderado entra a `/portal` e ingresa el **RUT del estudiante**.
2. Si `Colegio.consultaRequierePin = true`, se le solicita el **PIN**. Si el colegio
   configuró `false`, se omite este paso (el PIN es opcional por establecimiento).
3. El sistema valida y emite un JWT de vida corta (**30 minutos**) acotado a
   `{ estudianteId, colegioId, tipo: 'CONSULTA_PUBLICA' }`.
4. Se muestran únicamente las pautas del estudiante que estén `FINALIZADA` **y** con
   `visibleApoderado = true`, del año seleccionable entre los períodos disponibles.
5. Cada consulta exitosa queda registrada en `LogAuditoria` con `actorTipo = APODERADO_PUBLICO`.

### B. Validación con defensas

```ts
// src/app/api/portal/consultar/route.ts  (extracto de la lógica)
const MAX_INTENTOS_RUT = 5;   // por hora
const MAX_INTENTOS_IP  = 20;  // por hora
const MENSAJE_GENERICO = 'RUT o PIN incorrecto.';

export async function POST(req: Request) {
  const { rut, pin } = esquemaConsulta.parse(await req.json()); // Zod + validación de DV
  const ip = obtenerIp(req);
  const desde = new Date(Date.now() - 60 * 60 * 1000);

  // 1. Rate limiting por RUT y por IP
  const [porRut, porIp] = await Promise.all([
    prisma.intentoConsulta.count({ where: { rutConsultado: rut, exito: false, createdAt: { gte: desde } } }),
    prisma.intentoConsulta.count({ where: { ip,             exito: false, createdAt: { gte: desde } } }),
  ]);
  if (porRut >= MAX_INTENTOS_RUT || porIp >= MAX_INTENTOS_IP) {
    await registrarIntento({ rut, ip, exito: false, motivoFallo: 'BLOQUEADO' });
    return json({ error: 'Demasiados intentos. Intente nuevamente en una hora.' }, 429);
  }

  const estudiante = await prisma.estudiante.findFirst({
    where: { rut, deletedAt: null, colegio: { consultaPublicaActiva: true } },
    include: { colegio: true },
  });

  // 2. Nunca revelar si el RUT existe: mismo mensaje y misma latencia aproximada
  if (!estudiante) {
    await bcrypt.compare(pin ?? '', HASH_SENUELO); // iguala el tiempo de respuesta
    await registrarIntento({ rut, ip, exito: false, motivoFallo: 'RUT_NO_ENCONTRADO' });
    return json({ error: MENSAJE_GENERICO }, 401);
  }

  // 3. PIN, solo si el colegio lo exige
  if (estudiante.colegio.consultaRequierePin) {
    const acceso = await prisma.accesoConsulta.findFirst({
      where: { estudianteId: estudiante.id, revocado: false, expiraEn: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!acceso || !pin || !(await bcrypt.compare(pin, acceso.pinHash))) {
      await registrarIntento({ rut, ip, exito: false, motivoFallo: 'PIN_INVALIDO' });
      return json({ error: MENSAJE_GENERICO }, 401);
    }
    await prisma.accesoConsulta.update({
      where: { id: acceso.id },
      data: { usosTotales: { increment: 1 }, ultimoUso: new Date() },
    });
  }

  await registrarIntento({ rut, ip, exito: true });
  await registrarAuditoria({
    colegioId: estudiante.colegioId, actorTipo: 'APODERADO_PUBLICO',
    accion: 'CONSULTA_PORTAL', entidad: 'Estudiante', entidadId: estudiante.id, ip,
  });

  return json({ token: await firmarTokenConsulta(estudiante) }); // 30 min
}
```

### C. Gestión de PIN (rol ADMIN / ESPECIALISTA)

* Generación individual o **masiva por curso**, con envío al correo del apoderado titular.
* PIN de 6 dígitos, generado con `crypto.randomInt`, mostrado **una sola vez** al operador.
* Vigencia configurable (`Colegio.consultaVigenciaDias`, por defecto 180 días).
* Generar un PIN nuevo revoca automáticamente el anterior.
* Nunca es recuperable: si se pierde, se regenera.

---

## 6. Proceso de Promoción de Año Escolar (2026 → 2027)

### A. Progresión de niveles

`PK → K → 1° a 8° Básico → I° a IV° Medio → EGRESO`. Por defecto la **letra se conserva**
(1°A → 2°A); el ADMIN puede reasignar cualquier caso durante la revisión.

### B. Criterios de sugerencia

Basados en los criterios generales del Decreto 67/2018 (Arts. 10 y 11), **parametrizables por
establecimiento**:

| Condición | Sugerencia |
|---|---|
| Asistencia < 85% | `REPITE` — marcado para revisión (Art. 11 permite autorización del director) |
| Promedio final < 4.0 | `REPITE` — revisión |
| 1 asignatura reprobada y promedio general < 4.5 | `REPITE` — revisión |
| 2+ asignaturas reprobadas y promedio general < 5.0 | `REPITE` — revisión |
| `riesgoRepitencia = true` en alguna pauta del año | Marcado para revisión (sin cambiar la sugerencia) |
| Matrícula `RETIRADA` / `TRASLADADA` | `RETIRADO` — no se crea matrícula nueva |
| Nivel de origen `M4` (IV° Medio) | `EGRESADO` — no se crea matrícula nueva |
| Resto | `PROMOVIDO` |

> ⚠️ **El sistema sugiere; nunca decide.** El Decreto 67 (Art. 12) exige un análisis
> deliberativo del director junto al equipo docente para los casos en riesgo. La propuesta
> automática es un insumo, y cada caso marcado `requiereRevision` bloquea la aplicación del
> proceso hasta que un ADMIN lo resuelve explícitamente.

### C. Flujo del cierre de año

```
1. ADMIN crea el PeriodoEscolar 2027 y los Cursos del año (o los clona desde 2026).
        ▼
2. Carga el cierre académico de 2026 en las matrículas
   (promedio final, % asistencia, asignaturas reprobadas) — manual o vía Excel.
        ▼
3. "Generar proceso de promoción 2026 → 2027"
   → Crea ProcesoPromocion en BORRADOR
   → Un ProcesoPromocionDetalle por cada matrícula VIGENTE, con sugerencia y motivo.
        ▼
4. Pantalla de revisión: tabla filtrable por curso y por resultado.
   Casos con requiereRevision destacados en rojo. Edición individual y masiva
   ("promover todo 3°A excepto los marcados"). Estado → EN_REVISION.
        ▼
5. "Aplicar promoción" — dentro de UNA transacción:
   • Crea la Matricula 2027 para PROMOVIDO / PROMOVIDO_CON_CONDICIONES / REPITE
   • REPITE   → mismo nivel, curso destino elegido por el ADMIN
   • EGRESADO → Estudiante.estado = EGRESADO, sin matrícula nueva
   • RETIRADO → Estudiante.estado = RETIRADO / TRASLADADO
   • Cierra las matrículas de 2026 (estado = CERRADA)
   • Archiva las pautas de 2026 (estado = ARCHIVADA)
   • Marca PeriodoEscolar 2026 como cerrado y activa 2027
   • Registra un LogAuditoria por estudiante
   • Proceso → APLICADO
        ▼
6. Opcional: "arrastrar estrategias" — genera pautas BORRADOR en 2027 para los
   estudiantes que repiten o que tenían estrategias EN_PROCESO al cierre.
```

### D. Garantías de la operación

* **Idempotente:** `@@unique([procesoId, estudianteId])` y el flag `aplicado` impiden crear
  matrículas duplicadas si el proceso se reintenta.
* **Transaccional:** `prisma.$transaction` con timeout ampliado; procesamiento por lotes de
  200 estudiantes para no agotar el pool de conexiones.
* **Irreversible por diseño:** un proceso `APLICADO` no se deshace desde la interfaz. Para
  corregir se editan matrículas individuales, quedando registro en auditoría.
* **Verificación previa:** no se puede aplicar si quedan casos en `PENDIENTE`, si hay
  `requiereRevision` sin resolver, o si algún destino no tiene curso asignado.

---

## 7. Flujo de Trabajo y UI/UX

```
[Sidebar: Crear Pauta]
       │
       ▼
[Paso 1: Estudiante (busca por RUT/nombre) + Co-creadores + Diagnóstico]
       │        └─► El curso se toma de la matrícula vigente y se congela en cursoTexto
       ▼
[Paso 2: 3 Botones Interactivos de Dimensiones]
 ├── 🧠 Convivencia y Salud Mental ─────► Despliega subdimensiones
 ├── 📚 Fortalecimiento Aprendizajes ──► Despliega subdimensiones
 └── 🏫 Asistencia y Revinculación ────► Despliega subdimensiones
       │
       ▼
[Paso 3: Responsables (chips) y Temporalidad por estrategia]
       │
       ▼
[Paso 4: Guardar Borrador / Finalizar]
       │
       ├──────────────┬────────────────────┬─────────────────────┐
       ▼              ▼                    ▼                     ▼
[Impresión]   [Bitácora]     [Publicar al portal]     [Generar PIN]
```

### Detalle de la pantalla "Crear Pauta"

1. **Datos iniciales:** buscador con autocompletado por nombre/RUT limitado a estudiantes
   `ACTIVO` con matrícula `VIGENTE` en el período seleccionado. El curso se muestra como
   solo lectura y se guarda como texto en la pauta. Multi-select de co-creadores.
2. **Dimensiones:** tres botones que despliegan un acordeón con checkboxes del catálogo base
   (globales + personalizadas del colegio).
3. **Configuración:** al marcar una estrategia se activan inline los chips de **Responsables**
   (UTP, Profesor Jefe, Inspectoría, PIE, Convivencia) y el selector de **Temporalidad**.
   Botón "Estrategia personalizada" para lo no contemplado en el catálogo.
4. **Auto-guardado:** cada 30 s en estado `BORRADOR`, con indicador visible de "guardado hace
   Ns" y verificación de `version` en cada envío.
5. **Finalizar:** valida objetivo general y al menos una estrategia; fija `fechaFinalizacion`
   y habilita el botón de publicación al portal (que es un acto deliberado y auditado).

---

## 8. Estructura del Proyecto

```text
src/
├── app/
│   ├── (auth)/
│   │   ├── login/                          # Resuelve colegio si el email existe en varios
│   │   ├── forgot-password/
│   │   └── reset-password/
│   ├── (portal)/                           # 🆕 Público, sin sesión de usuario
│   │   └── portal/
│   │       ├── page.tsx                    # Formulario RUT + PIN
│   │       └── [token]/
│   │           ├── page.tsx                # Listado de pautas visibles
│   │           └── [pautaId]/page.tsx      # Detalle + impresión
│   ├── (dashboard)/
│   │   ├── layout.tsx                      # Sidebar + selector global de año
│   │   ├── page.tsx                        # Dashboard de métricas
│   │   ├── pautas/
│   │   │   ├── page.tsx
│   │   │   ├── crear/page.tsx
│   │   │   └── [id]/
│   │   │       ├── page.tsx
│   │   │       ├── editar/page.tsx
│   │   │       ├── seguimiento/page.tsx
│   │   │       └── imprimir/page.tsx
│   │   ├── estudiantes/
│   │   │   ├── page.tsx
│   │   │   ├── importar/page.tsx           # Carga masiva Excel/CSV
│   │   │   └── [id]/page.tsx               # Ficha: matrículas, apoderados, historial, PIN
│   │   ├── mis-pupilos/                    # 🆕 Vista del rol APODERADO
│   │   └── admin/
│   │       ├── usuarios/page.tsx
│   │       ├── apoderados/page.tsx         # 🆕
│   │       ├── cursos/page.tsx             # 🆕
│   │       ├── periodos/page.tsx           # 🆕
│   │       ├── promocion/                  # 🆕 Cierre de año
│   │       │   ├── page.tsx
│   │       │   └── [procesoId]/page.tsx    # Revisión caso a caso
│   │       ├── pines/page.tsx              # 🆕 Generación masiva de PIN
│   │       └── auditoria/page.tsx
│   └── api/
│       ├── auth/
│       ├── portal/consultar/               # 🆕 Endpoint público con rate limiting
│       └── estudiantes/importar/
├── components/
│   ├── layout/
│   ├── pautas/
│   │   ├── FormDatosIniciales.tsx
│   │   ├── SelectorDimensiones.tsx
│   │   ├── CardEstrategia.tsx
│   │   ├── BitacoraSeguimiento.tsx
│   │   └── VistaImpresionPauta.tsx
│   ├── promocion/
│   │   ├── TablaRevisionPromocion.tsx      # 🆕
│   │   └── ResumenPromocion.tsx            # 🆕
│   ├── portal/                             # 🆕
│   └── ui/
├── lib/
│   ├── prisma.ts                           # Cliente base (uso restringido)
│   ├── prisma-tenant.ts                    # 🆕 Extension de aislamiento
│   ├── session.ts                          # getSession / getTenantDb / año activo
│   ├── auth.ts                             # JWT con jose
│   ├── rut.ts                              # 🆕 Validación de dígito verificador
│   ├── pin.ts                              # 🆕 Generación y verificación de PIN
│   ├── promocion.ts                        # 🆕 Motor de sugerencias y aplicación
│   ├── audit.ts
│   └── permisos.ts                         # 🆕 Matriz de permisos por rol
├── schemas/                                # Esquemas Zod compartidos
└── middleware.ts                           # Solo verificación de JWT (Edge)
```

### Selección del año activo

El año no vive en el JWT (obligaría a reemitir el token al cambiarlo). Se guarda en una cookie
`periodo_activo` legible por el servidor, **validada contra los períodos del colegio del
usuario en cada request** — de lo contrario sería un vector para leer datos de otro colegio.

---

## 9. Datos Semilla (`prisma/seed.ts`)

```typescript
import { PrismaClient, NivelEducativo } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  // ───── Progresión de niveles (global) ─────
  const progresion: [NivelEducativo, NivelEducativo][] = [
    ['PK','K'], ['K','B1'], ['B1','B2'], ['B2','B3'], ['B3','B4'], ['B4','B5'],
    ['B5','B6'], ['B6','B7'], ['B7','B8'], ['B8','M1'], ['M1','M2'],
    ['M2','M3'], ['M3','M4'], ['M4','EGRESO'],
  ];
  for (const [nivelOrigen, nivelDestino] of progresion) {
    await prisma.progresionNivel.upsert({
      where: { nivelOrigen }, update: { nivelDestino }, create: { nivelOrigen, nivelDestino },
    });
  }

  // ───── Catálogo global de responsables ─────
  // Nota: no se usa upsert porque MySQL trata cada NULL como distinto, por lo que
  // la clave compuesta (colegioId, nombre) no identifica filas globales.
  for (const nombre of ['UTP','Profesor Jefe','Inspectoría','PIE','Convivencia Educativa','Dirección','Psicología']) {
    const existente = await prisma.responsableCatalogo.findFirst({ where: { nombre, colegioId: null } });
    if (!existente) await prisma.responsableCatalogo.create({ data: { nombre } });
  }

  // ───── Dimensiones y estrategias base ─────
  const catalogo = [
    {
      codigo: 'CONVIVENCIA', color: 'blue', orden: 1,
      nombre: 'I. DIMENSIÓN CONVIVENCIA Y SALUD MENTAL',
      estrategias: [
        'Derivación a Convivencia Educativa.',
        'Seguimiento desde Convivencia Educativa.',
        'Triangulación sistemática con programas externos.',
        'Ajuste de jornada escolar.',
        'Asistencia en actividades de la vida diaria: muda e higiene personal.',
        'Asistencia en actividades de la vida diaria: alimentación.',
        'Asistencia en actividades de la vida diaria: movilidad y desplazamiento.',
      ],
    },
    {
      codigo: 'FORTALECIMIENTO', color: 'amber', orden: 2,
      nombre: 'II. DIMENSIÓN FORTALECIMIENTO DE LOS APRENDIZAJES',
      estrategias: [
        'Carta de compromiso por rendimiento.',
        'Carta de compromiso por ausentismo crónico PIE.',
        'Hábitos de estudios.',
        'Participación en plan de nivelación de lectoescritura.',
        'Actividades de refuerzo al hogar en Lenguaje.',
        'Actividades de refuerzo al hogar en Matemática.',
        'Actividades de refuerzo al hogar en Ciencias Naturales.',
        'Actividades de refuerzo al hogar en Historia.',
        'Actividades de refuerzo al hogar en Inglés.',
        'Sugerencia de apoyo externo: Psicólogo.',
        'Sugerencia de apoyo externo: Fonoaudiólogo.',
        'Sugerencia de apoyo externo: Terapeuta Ocupacional.',
        'Calendarización diferenciada de evaluaciones por motivos de licencia médica.',
        'Aula de recursos.',
      ],
    },
    {
      codigo: 'ASISTENCIA', color: 'indigo', orden: 3,
      nombre: 'III. DIMENSIÓN ASISTENCIA Y REVINCULACIÓN',
      estrategias: [
        'Carta de compromiso por ausentismo crónico.',
        'Carta de compromiso por disciplina.',
        'Carta de condicionalidad simple.',
        'Carta de condicionalidad extrema.',
        'Carta de compromiso por atrasos.',
        'Monitoreo de asistencia a clases.',
        'Monitoreo de atrasos al inicio de la jornada.',
        'Protocolo de toma de medicamentos en contexto escolar.',
      ],
    },
  ];

  for (const d of catalogo) {
    const dim = await prisma.dimension.upsert({
      where:  { codigo: d.codigo },
      update: { nombre: d.nombre, color: d.color, orden: d.orden },
      create: { codigo: d.codigo, nombre: d.nombre, color: d.color, orden: d.orden },
    });

    // Idempotente: re-ejecutar el seed no duplica el catálogo (a diferencia de la v1).
    for (const [i, titulo] of d.estrategias.entries()) {
      const existente = await prisma.estrategiaBase.findFirst({
        where: { dimensionId: dim.id, titulo, colegioId: null },
      });
      if (existente) {
        await prisma.estrategiaBase.update({ where: { id: existente.id }, data: { orden: i } });
      } else {
        await prisma.estrategiaBase.create({ data: { dimensionId: dim.id, titulo, orden: i } });
      }
    }
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => await prisma.$disconnect());
```

---

## 10. Roadmap

Estimación para **un desarrollador a tiempo completo**. La v1 planteaba 10 días para un
alcance menor; con los módulos de portal y promoción, el rango realista es de 5 semanas.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 1 — Infraestructura y modelo de datos            (Días 1-3)         │
│ • Next.js 14, Tailwind, Shadcn/ui, ESLint con reglas de tenant.          │
│ • schema.prisma completo, primera migración y seed idempotente.          │
│ • lib/prisma-tenant.ts + tests unitarios de la extension.                │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 2 — Autenticación, roles y estados               (Días 4-7)         │
│ • JWT con jose, middleware Edge, matriz de permisos por rol.             │
│ • Estados de usuario: bloqueo por intentos, suspensión, reactivación.    │
│ • Reset de contraseña por correo (token hasheado + Resend).              │
│ • CRUD de usuarios y de apoderados con vínculo a estudiantes.            │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 3 — Períodos, cursos, estudiantes y matrículas   (Días 8-12)        │
│ • CRUD de períodos y cursos; selector global de año.                     │
│ • Carga masiva Excel/CSV con upsert por (colegioId, rut) y previsualiza- │
│   ción de errores antes de confirmar. Validación de RUT con DV.          │
│ • Ficha del estudiante: matrículas, apoderados, historial de pautas.     │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 4 — Diseñador de pautas                          (Días 13-19)       │
│ • Buscador de estudiantes, co-creadores, snapshot de cursoTexto.         │
│ • 3 botones de dimensiones + acordeón de estrategias.                    │
│ • Responsables (chips), temporalidad, estrategias personalizadas.        │
│ • Auto-guardado 30s + bloqueo optimista con diálogo de conflicto.        │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 5 — Impresión, bitácora y auditoría              (Días 20-23)       │
│ • Maquetación @media print fiel al formato institucional.                │
│ • Bitácora de seguimiento con control de visibilidad por entrada.        │
│ • Helper de auditoría con diff de campos + pantalla de consulta de logs. │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 6 — Portal de apoderados y PIN                   (Días 24-28)       │
│ • Endpoint público con rate limiting y respuestas indistinguibles.       │
│ • Generación individual y masiva de PIN + envío por correo.              │
│ • Vistas del portal (listado, detalle, impresión) y sesión de 30 min.    │
│ • Vista "Mis pupilos" para cuentas con rol APODERADO.                    │
└──────────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────────┐
│ FASE 7 — Promoción de año y endurecimiento            (Días 29-35)       │
│ • Motor de sugerencias (Decreto 67) y generación del proceso.            │
│ • Pantalla de revisión caso a caso + aplicación transaccional.           │
│ • Dashboard de métricas.                                                 │
│ • Suite E2E de aislamiento multi-tenant (Playwright) — bloqueante.       │
│ • Pruebas de carga del portal público y del cierre de año.               │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 11. Correcciones aplicadas respecto de la v1

| # | Problema en v1 | Corrección en v2 |
|---|---|---|
| 1 | `Estudiante` sin clave única → la carga masiva duplicaba alumnos | `@@unique([colegioId, rut])` + upsert en la importación |
| 2 | Apoderado como texto suelto; imposible darle acceso acotado | Entidades `Apoderado` y `ApoderadoEstudiante` + rol `APODERADO` + portal público |
| 3 | `curso` como texto en `Estudiante` → se perdía el histórico | `Curso` + `Matricula` por período, y `cursoTexto` congelado en la pauta |
| 4 | `onDelete: Cascade` destruía el soft delete | `Restrict` en datos históricos; `Cascade` solo en tablas puente |
| 5 | `EstrategiaBase.colegioId` sin FK ni índice | Relación real a `Colegio` con `onDelete: Cascade` e índice |
| 6 | Cero índices en todo el esquema | Índices en todas las rutas de consulta y en `LogAuditoria` |
| 7 | Sin trazabilidad entre `EstrategiaPauta` y el catálogo | `estrategiaBaseId` opcional, conservando el snapshot del título |
| 8 | `VISUALIZADOR` mezclaba directivos y apoderados | Roles `DIRECTIVO` y `APODERADO` separados, con alcances distintos |
| 9 | Guard de multi-tenancy asignado al middleware (Edge, sin Prisma) | Aislamiento en la capa de datos vía Prisma Extension + regla ESLint |
| 10 | Aislamiento manual en cada query | `prismaParaTenant` inyecta `colegioId` automáticamente |
| 11 | `resetToken` en claro | `resetTokenHash` |
| 12 | Sin proveedor de correo pese a requerir reset de clave | Resend / SMTP en el stack |
| 13 | Sin estados de ciclo de vida | `EstadoUsuario`, `EstadoEstudiante`, `EstadoMatricula`, `ResultadoAcademico` |
| 14 | Sin lógica de cambio de año | Módulo `ProcesoPromocion` completo |
| 15 | `responsables` como texto libre, sin reportería | Catálogo `ResponsableCatalogo` + tabla puente |
| 16 | Seed no idempotente (duplicaba en cada corrida) | Seed con upsert y verificación previa |
| 17 | `version` declarado pero sin patrón de uso | Patrón `updateMany` + `count === 0` documentado |
| 18 | Sin `updatedAt` en varias tablas | Presente en todas las entidades mutables |
| 19 | Sin rate limiting ni validación de RUT | `IntentoConsulta`, bloqueo por intentos, `lib/rut.ts` con DV |
| 20 | Sin tratamiento de datos sensibles de menores | Sección 4.F: retención, cifrado, consentimiento, publicación opt-in |
| 21 | Dashboard de métricas en la estructura pero en ningún hito | Incluido en la Fase 7 |
| 22 | Roadmap de 10 días para el alcance completo | 35 días con el alcance ampliado |

---

## 12. Supuestos y decisiones abiertas

Decisiones tomadas para poder avanzar. Confirmar antes de la primera migración:

1. **Un docente puede trabajar en dos colegios.** Por eso `rut` y `email` son únicos *por
   colegio* (`@@unique([colegioId, email])`) y no globales. Consecuencia: si un email existe
   en varios colegios, el login pide elegir establecimiento. Si nunca ocurrirá, se simplifica
   volviendo a `email @unique` global.
2. **Una matrícula por estudiante y año** (`@@unique([estudianteId, periodoId])`). Un
   estudiante que se retira y reingresa el mismo año reutiliza su matrícula cambiando el estado.
3. **Varias pautas por estudiante y año están permitidas** (una por situación de
   acompañamiento). Si la regla del colegio es una sola pauta anual, se valida en la capa de
   aplicación — MySQL no admite índices únicos parciales que ignoren los soft-deleted.
4. **El PIN es por estudiante, no por apoderado.** Todos los apoderados de un mismo alumno
   comparten el PIN vigente. Si se requiere trazabilidad individual, hay que emitir un PIN por
   vínculo `ApoderadoEstudiante`.
5. **El portal muestra solo pautas `FINALIZADA` con `visibleApoderado = true`.** Los borradores
   y la bitácora interna nunca son visibles salvo marcado explícito.
6. **Los criterios de repitencia son parametrizables**, pero se entregan con los valores del
   Decreto 67. La decisión final siempre es humana.
7. **Despliegue on-premise asumido** (servidor del colegio, MySQL local). Si se va a Vercel,
   se requiere pooling de conexiones (PlanetScale o Prisma Accelerate) y almacenamiento
   externo para los logos.
