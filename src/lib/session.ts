import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { Rol } from '@prisma/client';

import { prisma } from './prisma';
import { prismaParaTenant, type TenantDb } from './prisma-tenant';
import { COOKIE_PERIODO, COOKIE_SESION, verificarSesion } from './auth';
import { esRolConfigurable, permisosDe, permisosEfectivos, puede, type Permiso } from './permisos';

/**
 * Versión de `exigir` para Server Components (páginas): en vez de lanzar —lo que
 * termina en un error 500— redirige a una pantalla "Sin acceso". Pasa a menudo y
 * no es un fallo: basta con que a un rol le quiten un permiso mientras alguien
 * tiene la pantalla abierta o un enlace guardado.
 *
 * Los Server Actions siguen usando `exigir`, que lanza.
 */
export function exigirEnPagina(
  sesion: { rol: Rol; permisos: readonly Permiso[] },
  permiso: Permiso,
): void {
  if (!puede(sesion, permiso)) redirect(`/sin-acceso?permiso=${encodeURIComponent(permiso)}`);
}

export interface Sesion {
  /** Id de la membresía activa. Es lo que va en las FK (creadorId, etc.). */
  usuarioId: string;
  /** Identidad global, común a todas las membresías de esta persona. */
  personaId: string;
  colegioId: string;
  rol: Rol;
  nombre: string;
  email: string;
  /** Contraseña provisoria pendiente de cambio (ver middleware). */
  debeCambiarPassword: boolean;
  /** Opera por encima de los colegios. Ver `esSuperadmin` en permisos.ts. */
  esSuperadmin: boolean;
  /**
   * Permisos efectivos de su rol EN ESTE COLEGIO (con la personalización de
   * /admin/roles). Es lo que leen `exigir(sesion, …)` y `puede(sesion, …)`.
   * No viaja en el JWT: se lee en cada request para que un cambio rija al tiro.
   */
  permisos: Permiso[];
}

/** Permisos del rol en el colegio. Si la lectura falla, se usan los por defecto. */
async function cargarPermisos(colegioId: string, rol: Rol): Promise<Permiso[]> {
  if (!esRolConfigurable(rol)) return permisosDe(rol);
  try {
    const fila = await prisma.permisosRol.findFirst({ where: { colegioId, rol } });
    return fila ? permisosEfectivos(rol, fila.permisos) : permisosDe(rol);
  } catch (e) {
    console.error('[permisos] No se pudieron leer los permisos personalizados:', e);
    return permisosDe(rol);
  }
}

/**
 * Lee y valida la sesión desde la cookie. Cacheada por request para no
 * reverificar el JWT en cada Server Component del árbol.
 */
export const getSesion = cache(async (): Promise<Sesion | null> => {
  const token = cookies().get(COOKIE_SESION)?.value;
  if (!token) return null;

  const payload = await verificarSesion(token);
  if (!payload) return null;

  return {
    usuarioId: payload.sub,
    personaId: payload.personaId,
    colegioId: payload.colegioId,
    rol: payload.rol,
    nombre: payload.nombre,
    email: payload.email,
    debeCambiarPassword: payload.debeCambiarPassword === true,
    esSuperadmin: payload.rol === 'SUPERADMIN',
    permisos: await cargarPermisos(payload.colegioId, payload.rol),
  };
});

/** Igual que getSesion pero redirige al login si no hay sesión. */
export async function exigirSesion(): Promise<Sesion> {
  const sesion = await getSesion();
  if (!sesion) redirect('/login');
  return sesion;
}

/**
 * Cliente Prisma acotado al colegio de la sesión.
 * Es la única forma correcta de acceder a datos desde el dashboard.
 */
export async function getTenantDb(): Promise<TenantDb> {
  const sesion = await exigirSesion();
  return prismaParaTenant(prisma, sesion.colegioId);
}

/** Sesión + cliente acotado en una sola llamada (el caso más común). */
export async function getContexto(): Promise<{ sesion: Sesion; db: TenantDb }> {
  const sesion = await exigirSesion();
  return { sesion, db: prismaParaTenant(prisma, sesion.colegioId) };
}

/**
 * Resuelve el período escolar activo.
 *
 * El año NO vive en el JWT (obligaría a reemitir el token al cambiarlo). Se
 * guarda en una cookie, pero SIEMPRE se valida contra los períodos del colegio
 * de la sesión: de lo contrario sería un vector para leer datos de otro colegio.
 */
export const getPeriodoActivo = cache(async () => {
  const sesion = await exigirSesion();

  const periodos = await prisma.periodoEscolar.findMany({
    where: { colegioId: sesion.colegioId },
    orderBy: { anio: 'desc' },
  });

  if (periodos.length === 0) return null;

  const solicitado = cookies().get(COOKIE_PERIODO)?.value;
  // 🔒 La validación contra `periodos` (ya filtrado por colegio) impide que una
  // cookie manipulada apunte al período de otro establecimiento.
  const elegido = solicitado ? periodos.find((p) => p.id === solicitado) : undefined;

  return elegido ?? periodos.find((p) => p.activo) ?? periodos[0];
});

/** Todos los períodos del colegio, para el selector del header. */
export const getPeriodos = cache(async () => {
  const sesion = await exigirSesion();
  return prisma.periodoEscolar.findMany({
    where: { colegioId: sesion.colegioId },
    orderBy: { anio: 'desc' },
  });
});
