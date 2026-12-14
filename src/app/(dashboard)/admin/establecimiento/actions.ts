'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import { exigir } from '@/lib/permisos';
import { calcularDiff, registrarAuditoria } from '@/lib/audit';
import { exigirSesion } from '@/lib/session';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

const esquema = z.object({
  nombre: z.string().trim().min(1, 'Ingrese el nombre del establecimiento.'),
  rbd: z.string().trim().min(1, 'Ingrese el RBD.').regex(/^\d+$/, 'El RBD debe ser numérico.'),
});

/**
 * Configura el establecimiento de la sesión.
 *
 * 🔒 El `colegioId` sale de la sesión y NUNCA del formulario: por eso un ADMIN
 * solo puede configurar el suyo, aunque manipule la petición. Se usa el cliente
 * base porque `Colegio` no es un modelo tenant (es la raíz del aislamiento).
 */
export async function guardarEstablecimiento(
  _prev: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const sesion = await exigirSesion();
  exigir(sesion, 'colegio.configurar');

  const parsed = esquema.safeParse({
    nombre: formData.get('nombre'),
    rbd: formData.get('rbd'),
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const datos = parsed.data;

  const actual = await prisma.colegio.findFirst({ where: { id: sesion.colegioId } });
  if (!actual) return { error: 'Establecimiento no encontrado.' };

  if (datos.rbd !== actual.rbd) {
    const choque = await prisma.colegio.findFirst({
      where: { rbd: datos.rbd, id: { not: sesion.colegioId } },
    });
    if (choque) return { error: `El RBD ${datos.rbd} ya pertenece a ${choque.nombre}.` };
  }

  await prisma.colegio.update({
    where: { id: sesion.colegioId },
    data: datos,
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_COLEGIO',
    entidad: 'Colegio',
    entidadId: sesion.colegioId,
    detalles: calcularDiff(actual as unknown as Record<string, unknown>, datos),
  });

  revalidatePath('/', 'layout');

  return { exito: 'Configuración guardada.' };
}
