# Plataforma de Pautas de Acompañamiento Pedagógico

Sistema web para establecimientos educacionales chilenos que permite confeccionar, cocrear y
hacer seguimiento a las **Pautas de Acompañamiento Pedagógico** del Decreto 67/2018.

La arquitectura completa está documentada en [`plan.md`](./plan.md).

---

## Puesta en marcha

### Requisitos

- Node.js 20 o superior
- MySQL 8 (local, Docker o servidor)

### 1. Base de datos

Con Docker:

```bash
docker run --name acompanamiento_mysql \
  -e MYSQL_ROOT_PASSWORD=acompanamiento2026 \
  -e MYSQL_DATABASE=acompanamiento \
  -p 3307:3306 -d mysql:8.0
```

Si usa otro MySQL, ajuste `DATABASE_URL` en `.env`.

### 2. Instalación

```bash
npm install
cp .env.example .env      # y complete los valores
npx prisma migrate deploy # crea el esquema
npm run db:seed           # catálogo oficial de dimensiones y estrategias
```

### 3. Datos de demostración (opcional)

```bash
npm run db:demo
```

Crea el Colegio Macaya con 2 años escolares, 16 cursos, 144 estudiantes con apoderados y 36
pautas. Cuentas de prueba (contraseña `demo1234`):

| Rol | Correo |
|---|---|
| Administrador | `admin@colegiomacaya.cl` |
| Especialista (UTP) | `utp@colegiomacaya.cl` |
| Especialista (Convivencia) | `convivencia@colegiomacaya.cl` |
| Docente | `docente@colegiomacaya.cl` |
| Directivo | `director@colegiomacaya.cl` |

### 4. Ejecutar

```bash
npm run dev     # desarrollo — http://localhost:3000
npm run build && npm start   # producción
```

---

## Puesta en producción

Antes de instalar en un establecimiento real:

1. **Genere un `JWT_SECRET` propio.** El valor de `.env.example` es solo para desarrollo:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```
2. **Configure el correo** (`RESEND_API_KEY` o SMTP institucional). Sin credenciales, los
   correos se imprimen en la consola del servidor en vez de enviarse.
3. **Sirva por HTTPS.** Las cookies de sesión usan `Secure` en producción y no viajarán por
   HTTP.
4. **Cree el primer establecimiento y su administrador** — el sistema no trae un registro
   público de colegios por diseño. Use `prisma/demo.ts` como referencia o Prisma Studio
   (`npm run db:studio`).
5. **Programe respaldos** de la base de datos y verifique la restauración.

---

## Estructura

```text
prisma/
├── schema.prisma        # Modelo de datos (ver plan.md §3)
├── seed.ts              # Catálogo oficial — idempotente
└── demo.ts              # Datos de demostración — idempotente
src/
├── app/
│   ├── (auth)/          # Login
│   ├── (dashboard)/     # Aplicación interna del establecimiento
│   ├── cambiar-password/ # Cambio de contraseña (fuera del panel)
│   └── api/pautas/      # Descarga de PDF (con sesión)
├── components/
│   ├── layout/          # Sidebar, topbar, encabezados
│   ├── pautas/          # Diseñador, selector de dimensiones, tarjetas
│   └── ui/              # Componentes base
├── lib/
│   ├── prisma.ts        # Cliente base — uso restringido
│   ├── prisma-tenant.ts # Aislamiento multi-tenant automático
│   ├── session.ts       # Sesión, tenant y año escolar activo
│   ├── auth.ts          # JWT con jose (compatible con Edge)
│   ├── permisos.ts      # Matriz de permisos por rol
│   ├── promocion.ts     # Motor de sugerencias del Decreto 67
│   ├── rut.ts           # Validación de RUT con dígito verificador
│   ├── pin.ts           # Hashing de contraseñas
│   └── audit.ts         # Registro de auditoría
└── middleware.ts        # Verificación de JWT (Edge Runtime)
```

---

## Decisiones de seguridad

Cuatro puntos que conviene conocer antes de modificar el código:

**El aislamiento entre colegios es estructural, no una convención.**
`src/lib/prisma-tenant.ts` inyecta el `colegioId` en toda consulta mediante una Prisma Client
Extension. Nunca importe `prisma` directamente en un Server Action: use `getContexto()`.
`findUnique` está prohibido en los modelos multi-tenant (Prisma no admite filtros adicionales
en su `where`); use `findFirst`.

**El middleware no autoriza, solo autentica.**
Corre en Edge Runtime y no puede usar Prisma. Verifica la firma del JWT y redirige; la
autorización real vive en cada Server Action mediante `exigir(rol, permiso)`.

**La plataforma es solo para el equipo del establecimiento.**
El portal de apoderados se retiró (2026-11-16): no hay rutas públicas ni acceso para
familias. La pauta y la carta firmadas se entregan a la familia impresas.

**El sistema sugiere la promoción; el equipo directivo decide.**
El motor aplica los criterios de los Arts. 10 y 11 del Decreto 67, pero todo caso en riesgo
queda marcado como `requiereRevision` y bloquea la aplicación del proceso hasta que un
administrador lo resuelve, conforme al análisis deliberativo que exige el Art. 12.

---

## Comandos

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción |
| `npm run typecheck` | Verificación de tipos |
| `npm run db:migrate` | Crear y aplicar una migración |
| `npm run db:seed` | Poblar el catálogo oficial |
| `npm run db:demo` | Cargar datos de demostración |
| `npm run db:studio` | Explorador visual de la base de datos |
| `npm run db:reset` | ⚠️ Borrar y recrear la base de datos |
