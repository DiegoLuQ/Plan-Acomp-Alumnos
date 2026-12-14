'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Rol } from '@prisma/client';

import { getContexto } from '@/lib/session';
import {
  esPermisoDelegable,
  rolesEditablesPor,
  exigir,
  permisosDe,
  permisosEfectivos,
  ETIQUETA_ROL,
  type Permiso,
} from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';

export interface ResultadoRoles {
  error?: string;
  exito?: string;
}

const esquema = z.object({
  rol: z.nativeEnum(Rol),
  permisos: z.array(z.string()).max(50),
});

/**
 * Define los permisos de un rol en ESTE colegio.
 *
 * 🔒 Solo los roles que quien opera puede editar (`rolesEditablesPor`): el ADMIN,
 * Especialista, Docente y Directivo; el SUPERADMIN, además el ADMIN. Y solo
 * permisos delegables a ese rol: a Especialista/Docente/Directivo no se les
 * entrega la gestión de usuarios ni de roles (escalarían hasta administrador).
 */
export async function guardarPermisosRol(rol: Rol, permisos: string[]): Promise<ResultadoRoles> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'roles.gestionar');

  const parsed = esquema.safeParse({ rol, permisos });
  if (!parsed.success) return { error: 'Datos inválidos.' };
  if (!rolesEditablesPor(sesion.rol).includes(parsed.data.rol)) {
    return { error: `Los permisos del rol ${ETIQUETA_ROL[parsed.data.rol]} no se pueden modificar.` };
  }

  const solicitados = [...new Set(parsed.data.permisos)] as Permiso[];
  const rechazados = solicitados.filter((p) => !esPermisoDelegable(p, parsed.data.rol));
  if (rechazados.length > 0) {
    return { error: `Estos permisos son exclusivos de la administración: ${rechazados.join(', ')}.` };
  }

  const anterior = await db.permisosRol.findFirst({ where: { rol: parsed.data.rol } });
  const antes = anterior ? permisosEfectivos(parsed.data.rol, anterior.permisos) : permisosDe(parsed.data.rol);

  // El colegioId sale de la sesión; la fila ya está acotada por la clave compuesta.
  await prisma.permisosRol.upsert({
    where: { colegioId_rol: { colegioId: sesion.colegioId, rol: parsed.data.rol } },
    update: { permisos: solicitados },
    create: { colegioId: sesion.colegioId, rol: parsed.data.rol, permisos: solicitados },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CONFIGURAR_PERMISOS',
    entidad: 'PermisosRol',
    entidadId: parsed.data.rol,
    detalles: {
      rol: parsed.data.rol,
      agregados: solicitados.filter((p) => !antes.includes(p)),
      quitados: antes.filter((p) => !solicitados.includes(p)),
    },
  });

  // Afecta al menú y a todas las pantallas de quienes tienen ese rol.
  revalidatePath('/', 'layout');
  return { exito: `Permisos de ${ETIQUETA_ROL[parsed.data.rol]} actualizados. Rigen desde la próxima página que abran.` };
}

/** Vuelve un rol a la matriz por defecto del sistema. */
export async function restablecerPermisosRol(rol: Rol): Promise<ResultadoRoles> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'roles.gestionar');

  const parsed = z.nativeEnum(Rol).safeParse(rol);
  if (!parsed.success || !rolesEditablesPor(sesion.rol).includes(parsed.data)) return { error: 'Rol inválido.' };

  // deleteMany por el cliente tenant: solo puede borrar la fila de este colegio.
  const r = await db.permisosRol.deleteMany({ where: { rol: parsed.data } });

  if (r.count > 0) {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CONFIGURAR_PERMISOS',
      entidad: 'PermisosRol',
      entidadId: parsed.data,
      detalles: { rol: parsed.data, restablecido: true },
    });
  }

  revalidatePath('/', 'layout');
  return { exito: `${ETIQUETA_ROL[parsed.data]} volvió a los permisos por defecto.` };
}
