# Cuentas de prueba — instancia local

> ⚠️ Solo para la instancia local (`http://localhost:3000`). No replicar en producción,
> igual que `datos.txt`.

Todas las cuentas activas de la base (20 membresías, 17 personas), actualizadas el
2026-12-14. Todas están activas y entran directo, sin el paso de cambio de
contraseña obligatorio.

Una persona tiene **una sola contraseña** aunque esté en varios colegios; al entrar elige el
establecimiento.

## Colegio Macaya (7)

| Rol | Nombre | Correo | Contraseña | RUT |
|---|---|---|---|---|
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin Macaya | `admin.macaya@colegiomacaya.cl` | `Colegio123` | 21.111.111-9 |
| Directivo | Directivo Macaya | `directivo.macaya@colegiomacaya.cl` | `Colegio123` | 24.444.444-K |
| Directivo (Multi-colegio) | Directivo Multi-Colegio | `directivo.multi@colegiomacaya.cl` | `Colegio123` | 36.666.666-4 |
| Asistente UTP | Asistente UTP Macaya | `utp.macaya@colegiomacaya.cl` | `Colegio123` | 29.111.111-4 |
| Especialista | Especialista Macaya | `especialista.macaya@colegiomacaya.cl` | `Colegio123` | 22.222.222-2 |
| Docente | Docente Macaya | `docente.macaya@colegiomacaya.cl` | `Colegio123` | 23.333.333-6 |

## Colegio Diego Portales (7)

| Rol | Nombre | Correo | Contraseña | RUT |
|---|---|---|---|---|
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin Diego Portales | `admin.portales@colegiodiegoportales.cl` | `Colegio123` | 31.111.111-6 |
| Directivo | Directivo Diego Portales | `directivo.portales@colegiodiegoportales.cl` | `Colegio123` | 32.222.222-K |
| Directivo (Multi-colegio) | Directivo Multi-Colegio | `directivo.multi@colegiomacaya.cl` | `Colegio123` | 36.666.666-4 |
| Asistente UTP | Asistente UTP Diego Portales | `utp.portales@colegiodiegoportales.cl` | `Colegio123` | 33.333.333-3 |
| Especialista | Especialista Diego Portales | `especialista.portales@colegiodiegoportales.cl` | `Colegio123` | 34.444.444-7 |
| Docente | Docente Diego Portales | `docente.portales@colegiodiegoportales.cl` | `Colegio123` | 35.555.555-0 |

## Colegio San Andrés (6)

| Rol | Nombre | Correo | Contraseña | RUT |
|---|---|---|---|---|
| Superadministrador | Administrador General | `admin@colegiomacaya.cl` | `Colegio123` | 11.111.111-1 |
| Administrador | Admin San Andrés | `admin.sanandres@colegiosanandres.cl` | `Colegio123` | 41.111.111-3 |
| Directivo | Directivo San Andrés | `directivo.sanandres@colegiosanandres.cl` | `Colegio123` | 42.222.222-7 |
| Asistente UTP | Asistente UTP San Andrés | `utp.sanandres@colegiosanandres.cl` | `Colegio123` | 43.333.333-0 |
| Especialista | Especialista San Andrés | `especialista.sanandres@colegiosanandres.cl` | `Colegio123` | 44.444.444-4 |
| Docente | Docente San Andrés | `docente.sanandres@colegiosanandres.cl` | `Colegio123` | 45.555.555-8 |

---

## Función de cada rol

### Superadministrador
Opera la plataforma completa, por encima de los colegios.
- Todo lo que hace un Administrador, en cualquier colegio.
- Crea establecimientos nuevos (`/plataforma/colegios`).
- Entra a cualquier colegio aunque no sea miembro (se le crea la membresía al entrar).
- Es el único que puede otorgar el rol Superadministrador.

### Administrador
Administra **su** colegio. Solo un Superadministrador puede ajustar sus permisos.
- Usuarios: crear, editar, desactivar y eliminar cuentas. Puede registrar a otro
  administrador también en otros colegios que él administre.
- Roles y permisos: ajusta qué puede hacer Especialista, Docente y Directivo.
- Establecimiento: datos del colegio y plantilla del Anexo 7.
- Estudiantes (crear, importar, eliminar), apoderados, cursos y años escolares.
- Promoción de año: genera el proceso y resuelve los casos en revisión. Es el único que
  puede aplicarlo.
- Catálogo de estrategias, auditoría.
- Pautas: crear, editar, finalizar y eliminar.

### Especialista
Profesionales de apoyo (PIE, psicología, convivencia, UTP) que diseñan y siguen pautas.
- Crear, editar y finalizar pautas (subir los PDF firmados).
- Registrar seguimiento en la bitácora de estrategias.
- Gestionar fichas de estudiantes y apoderados.

### Docente
Profesores que crean y siguen las pautas de sus estudiantes.
- Crear, editar y finalizar pautas.
- Registrar seguimiento en la bitácora.

### Directivo
Equipo directivo / UTP con rol de supervisión.
- Consultar la auditoría del sistema.
- Ver, en *Seguimiento*, todo el seguimiento de su colegio en modo lectura (como auditor).
- Puede pertenecer a varios colegios.
- No crea ni edita pautas por defecto. El Administrador puede ampliarle permisos en
  *Roles y permisos*.

### Asistente UTP
Apoyo a UTP para la gestión operativa de pautas del establecimiento.
- Ver todas las pautas y el seguimiento de su establecimiento (pertenece a un solo colegio).
- Subir y eliminar los documentos PDF firmados (`Pauta firmada`, `Carta de compromiso firmada` y `Cierre del plan`).
- Cambiar manualmente el estado general de cualquier pauta activa.
- Registrar avances en la bitácora de seguimiento de cualquier pauta activa.
- No edita el contenido pedagógico ni la carta de compromiso de pautas de otros docentes.

### Apoderado (retirado)
El portal de familias se retiró el 2026-11-16. El rol ya no se asigna ni tiene acceso; las
fichas de apoderado (contacto y pupilos) se conservan porque las usa la Carta de Compromiso.

---

## Reglas que aplican a todos los roles

- **Pautas:** cada usuario ve solo las pautas que creó o en las que es co-creador, también
  el Administrador y el Directivo. Eso incluye el listado `/pautas`, el inicio y el acceso
  directo por URL.
- **Editar una pauta:** solo su creador, sus co-creadores o un Administrador.
- **Varios colegios:** solo Administrador, Superadministrador y Directivo pueden pertenecer
  a más de un establecimiento, con una sola contraseña para todos. Los colegios se asignan
  al crear o al editar el usuario.
- **Permisos editables:** Especialista, Docente y Directivo se pueden ajustar por colegio en
  *Administración → Roles y permisos*. Lo descrito arriba son los permisos por defecto.
