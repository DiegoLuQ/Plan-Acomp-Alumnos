import type { Rol } from '@prisma/client';

/**
 * Matriz de permisos por rol. Fuente única de verdad para la UI (qué se muestra)
 * y para los Server Actions (qué se autoriza). La UI nunca es la autorización:
 * cada acción revalida con estos helpers en el servidor.
 */

export type Permiso =
  | 'pauta.crear'
  | 'pauta.editar'
  | 'pauta.eliminar'
  | 'pauta.finalizar'
  | 'pauta.cambiarEstado'
  | 'pauta.verTodas'
  | 'seguimiento.registrar'
  | 'estudiante.gestionar'
  | 'estudiante.importar'
  /** Eliminar estudiantes (y con ellos sus pautas). Solo equipo directivo. */
  | 'estudiante.eliminar'
  | 'apoderado.gestionar'
  | 'usuario.gestionar'
  | 'curso.gestionar'
  | 'periodo.gestionar'
  | 'promocion.ejecutar'
  | 'auditoria.ver'
  /** Administrar el catálogo de estrategias del propio establecimiento. */
  | 'catalogo.gestionar'
  /** Definir qué puede hacer cada rol en este establecimiento. Solo administración. */
  | 'roles.gestionar'
  /** Configurar el propio establecimiento (nombre, RBD, plantilla del Anexo 7). */
  | 'colegio.configurar'
  /** Crear establecimientos nuevos. Solo plataforma. */
  | 'colegio.crear'
  /** Entrar a cualquier establecimiento sin ser miembro. Solo plataforma. */
  | 'plataforma.gestionar';

/** Permisos acotados al establecimiento en el que se está trabajando. */
const DE_ESTABLECIMIENTO: Permiso[] = [
  'pauta.crear',
  'pauta.editar',
  'pauta.eliminar',
  'pauta.finalizar',
  'pauta.cambiarEstado',
  'pauta.verTodas',
  'seguimiento.registrar',
  'estudiante.gestionar',
  'estudiante.importar',
  'estudiante.eliminar',
  'apoderado.gestionar',
  'usuario.gestionar',
  'curso.gestionar',
  'periodo.gestionar',
  'promocion.ejecutar',
  'auditoria.ver',
  'catalogo.gestionar',
  'roles.gestionar',
  'colegio.configurar',
];

const MATRIZ: Record<Rol, Permiso[]> = {
  // Único rol por encima de los establecimientos: todo lo del colegio activo,
  // más la creación de colegios y el ingreso a cualquiera de ellos.
  SUPERADMIN: [...DE_ESTABLECIMIENTO, 'colegio.crear', 'plataforma.gestionar'],
  ADMIN: DE_ESTABLECIMIENTO,
  ESPECIALISTA: [
    'pauta.crear',
    'pauta.editar',
    'pauta.finalizar',
    'pauta.verTodas',
    'seguimiento.registrar',
    'estudiante.gestionar',
    'apoderado.gestionar',
  ],
  DOCENTE: ['pauta.crear', 'pauta.editar', 'pauta.finalizar', 'seguimiento.registrar'],
  DIRECTIVO: ['pauta.verTodas', 'auditoria.ver'],
  ASISTENTE_UTP: ['pauta.verTodas', 'pauta.finalizar', 'pauta.cambiarEstado', 'seguimiento.registrar'],
  // Sin acceso a la plataforma: se retiró el portal de familias. Se conserva en
  // el enum de Prisma por las cuentas y los registros históricos.
  APODERADO: [],
};

/** Todos los permisos existentes. Útil para calcular los de una sesión. */
export const TODOS_LOS_PERMISOS: Permiso[] = [
  ...DE_ESTABLECIMIENTO,
  'colegio.crear',
  'plataforma.gestionar',
];

/**
 * A quién se le pregunta un permiso: un rol suelto (se usa la matriz por
 * defecto) o la sesión, que trae los permisos efectivos de su rol EN SU
 * COLEGIO, ya con la personalización de /admin/roles aplicada.
 */
export type SujetoPermisos = Rol | { rol: Rol; permisos: readonly Permiso[] };

export function puede(sujeto: SujetoPermisos, permiso: Permiso): boolean {
  if (typeof sujeto === 'string') return MATRIZ[sujeto]?.includes(permiso) ?? false;
  return sujeto.permisos.includes(permiso);
}

/** Permisos por defecto de un rol (sin personalización del colegio). */
export function permisosDe(rol: Rol): Permiso[] {
  return MATRIZ[rol] ?? [];
}

/** Lanza si no tiene el permiso. Para usar al inicio de cada Server Action. */
export function exigir(sujeto: SujetoPermisos, permiso: Permiso): void {
  if (!puede(sujeto, permiso)) {
    throw new Error(`No tiene permisos para realizar esta acción (${permiso}).`);
  }
}

// ─────────────────────── Personalización por colegio ───────────────────────

/**
 * Roles cuyos permisos puede ajustar el administrador de un colegio.
 * APODERADO no entra al panel.
 */
export const ROLES_CONFIGURABLES: Rol[] = ['ESPECIALISTA', 'DOCENTE', 'DIRECTIVO', 'ASISTENTE_UTP'];

/**
 * El SUPERADMIN además ajusta los del ADMIN, por colegio.
 *
 * 🔒 El ADMIN no edita su propio rol: se quitaría el acceso a sí mismo o se
 * daría lo que le quitaron. El SUPERADMIN nunca es configurable: si perdiera
 * `roles.gestionar` o `plataforma.gestionar` nadie podría devolvérselos.
 */
const ROLES_PERSONALIZABLES: Rol[] = ['ADMIN', ...ROLES_CONFIGURABLES];

/** Roles cuyos permisos puede editar quien tiene el rol `actor`. */
export function rolesEditablesPor(actor: Rol): Rol[] {
  return esSuperadmin(actor) ? ROLES_PERSONALIZABLES : ROLES_CONFIGURABLES;
}

/**
 * 🔒 Permisos que nunca se delegan a un rol configurable. Con `usuario.gestionar`
 * un docente podría crearse una cuenta de administrador; con `roles.gestionar`
 * podría darse a sí mismo cualquier otro permiso.
 */
export const PERMISOS_NO_DELEGABLES: Permiso[] = [
  'usuario.gestionar',
  'roles.gestionar',
  'colegio.configurar',
  'colegio.crear',
  'plataforma.gestionar',
];

/**
 * ¿Se puede otorgar `permiso` al rol `rol`? Al ADMIN (lo configura solo el
 * SUPERADMIN) se le puede dar o quitar cualquier permiso del establecimiento,
 * incluidos usuarios, roles y configuración; nunca los de plataforma.
 */
export function esPermisoDelegable(permiso: Permiso, rol?: Rol): boolean {
  if (!DE_ESTABLECIMIENTO.includes(permiso)) return false;
  if (rol === 'ADMIN') return true;
  return !PERMISOS_NO_DELEGABLES.includes(permiso);
}

/** ¿Los permisos de este rol pueden personalizarse por colegio (por quien sea)? */
export function esRolConfigurable(rol: Rol): boolean {
  return ROLES_PERSONALIZABLES.includes(rol);
}

/**
 * Permisos efectivos de un rol en un colegio. `personalizados` es lo guardado
 * en PermisosRol (o null si el colegio no lo personalizó). Se vuelve a filtrar
 * aquí aunque el action ya lo valide: un valor manipulado en la base no puede
 * otorgar un permiso no delegable ni tocar un rol fijo.
 */
export function permisosEfectivos(rol: Rol, personalizados: unknown): Permiso[] {
  if (!esRolConfigurable(rol) || !Array.isArray(personalizados)) return permisosDe(rol);
  return personalizados.filter(
    (p): p is Permiso => typeof p === 'string' && esPermisoDelegable(p as Permiso, rol),
  );
}

/** Rótulos para la pantalla de roles, agrupados como el menú. */
export const GRUPOS_PERMISOS: {
  grupo: string;
  permisos: { permiso: Permiso; etiqueta: string; descripcion: string }[];
}[] = [
  {
    grupo: 'Pautas de acompañamiento',
    permisos: [
      { permiso: 'pauta.crear', etiqueta: 'Crear pautas', descripcion: 'Diseñar pautas nuevas para estudiantes.' },
      { permiso: 'pauta.editar', etiqueta: 'Editar pautas', descripcion: 'Modificar las pautas que creó o en las que es co-creador.' },
      { permiso: 'pauta.finalizar', etiqueta: 'Finalizar pautas', descripcion: 'Subir la pauta y la carta de compromiso firmadas (PDF), lo que deja la pauta finalizada.' },
      { permiso: 'pauta.cambiarEstado', etiqueta: 'Cambiar estado de pautas', descripcion: 'Modificar el estado general de un acompañamiento (Borrador, En proceso, Elaborada, Finalizada, Archivada).' },
      { permiso: 'pauta.verTodas', etiqueta: 'Ver todas las pautas', descripcion: 'Ver las pautas de todo el colegio, no solo las propias.' },
      { permiso: 'pauta.eliminar', etiqueta: 'Eliminar pautas', descripcion: 'Borrar pautas del sistema.' },
      { permiso: 'seguimiento.registrar', etiqueta: 'Registrar seguimiento', descripcion: 'Anotar avances en la bitácora de cada estrategia.' },
    ],
  },
  {
    grupo: 'Estudiantes y familias',
    permisos: [
      { permiso: 'estudiante.gestionar', etiqueta: 'Gestionar estudiantes', descripcion: 'Crear y editar fichas de estudiantes.' },
      { permiso: 'estudiante.importar', etiqueta: 'Importar estudiantes', descripcion: 'Cargar la nómina desde Excel o la base central.' },
      { permiso: 'estudiante.eliminar', etiqueta: 'Eliminar estudiantes', descripcion: 'Borrar estudiantes junto con sus pautas.' },
      { permiso: 'apoderado.gestionar', etiqueta: 'Gestionar apoderados', descripcion: 'Ver y administrar a los apoderados.' },
    ],
  },
  {
    grupo: 'Administración académica',
    permisos: [
      { permiso: 'curso.gestionar', etiqueta: 'Cursos', descripcion: 'Crear e importar cursos y asignar profesores jefe.' },
      { permiso: 'periodo.gestionar', etiqueta: 'Años escolares', descripcion: 'Crear y cerrar años escolares.' },
      { permiso: 'promocion.ejecutar', etiqueta: 'Promoción de año', descripcion: 'Generar y aplicar el proceso de promoción.' },
      { permiso: 'catalogo.gestionar', etiqueta: 'Catálogo de estrategias', descripcion: 'Administrar estrategias y responsables del colegio.' },
      { permiso: 'auditoria.ver', etiqueta: 'Auditoría', descripcion: 'Consultar el registro de acciones del sistema.' },
    ],
  },
  {
    grupo: 'Configuración (solo administración)',
    permisos: [
      { permiso: 'usuario.gestionar', etiqueta: 'Usuarios', descripcion: 'Crear, editar y eliminar cuentas del colegio.' },
      { permiso: 'roles.gestionar', etiqueta: 'Roles y permisos', descripcion: 'Definir qué puede hacer cada rol.' },
      { permiso: 'colegio.configurar', etiqueta: 'Establecimiento', descripcion: 'Datos del colegio y plantilla del Anexo 7.' },
    ],
  },
];

export const DESCRIPCION_ROL: Record<Rol, string> = {
  SUPERADMIN: 'Administra la plataforma completa: crea colegios y entra a cualquiera de ellos.',
  ADMIN: 'Administra este colegio. Solo un superadministrador puede ajustar sus permisos.',
  ESPECIALISTA: 'Profesionales de apoyo (PIE, psicología, convivencia) que diseñan y siguen pautas.',
  DOCENTE: 'Profesores que crean y siguen las pautas de sus estudiantes.',
  DIRECTIVO: 'Equipo directivo y UTP: supervisa las pautas y la auditoría.',
  ASISTENTE_UTP: 'Apoyo a UTP: sube documentos firmados, cambia estados y registra seguimiento en las pautas del colegio.',
  APODERADO: 'Rol retirado: ya no tiene acceso a la plataforma.',
};

/**
 * Roles que una persona puede tener en más de un establecimiento.
 *
 * Es una restricción deliberada: un docente o un especialista pertenece a un
 * solo colegio, y quien necesita trabajar en dos es siempre alguien del equipo
 * directivo (administración o Directivo). Se valida al crear y al editar la
 * membresía.
 */
const ROLES_MULTI_COLEGIO: Rol[] = ['SUPERADMIN', 'ADMIN', 'DIRECTIVO'];

export function admiteVariosColegios(rol: Rol): boolean {
  return ROLES_MULTI_COLEGIO.includes(rol);
}

/** Opera por encima del límite de un establecimiento. */
export function esSuperadmin(rol: Rol): boolean {
  return rol === 'SUPERADMIN';
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  SUPERADMIN: 'Superadministrador',
  ADMIN: 'Administrador',
  ESPECIALISTA: 'Especialista',
  DOCENTE: 'Docente',
  DIRECTIVO: 'Directivo',
  ASISTENTE_UTP: 'Asistente UTP',
  APODERADO: 'Apoderado',
};

/**
 * Roles que un actor puede asignar a otros.
 *
 * 🔒 SUPERADMIN solo lo otorga otro SUPERADMIN. Sin esta regla, el ADMIN de
 * cualquier colegio podría crear en su propio establecimiento una cuenta con
 * rol SUPERADMIN y quedar con acceso a todos los demás.
 */
export function rolesAsignablesPor(rol: Rol): Rol[] {
  // APODERADO ya no se asigna: se retiró el portal de familias.
  const base: Rol[] = ['ADMIN', 'ESPECIALISTA', 'DOCENTE', 'DIRECTIVO', 'ASISTENTE_UTP'];
  return esSuperadmin(rol) ? ['SUPERADMIN', ...base] : base;
}
