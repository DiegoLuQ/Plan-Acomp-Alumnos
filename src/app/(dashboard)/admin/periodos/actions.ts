'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import { exigirSesion } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';

const esquemaPeriodo = z.object({
  anio: z.coerce
    .number()
    .int()
    .min(2000, 'Año inválido.')
    .max(2100, 'Año inválido.'),
});

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

export async function crearPeriodo(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const sesion = await exigirSesion();
  exigir(sesion, 'periodo.gestionar');

  const parsed = esquemaPeriodo.safeParse({ anio: formData.get('anio') });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { anio } = parsed.data;

  const existente = await prisma.periodoEscolar.findFirst({
    where: { colegioId: sesion.colegioId, anio },
  });
  if (existente) return { error: `El año escolar ${anio} ya está creado.` };

  const hayAlguno = await prisma.periodoEscolar.count({ where: { colegioId: sesion.colegioId } });

  const periodo = await prisma.periodoEscolar.create({
    data: {
      colegioId: sesion.colegioId,
      anio,
      activo: hayAlguno === 0, // El primero queda activo por defecto
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_PERIODO',
    entidad: 'PeriodoEscolar',
    entidadId: periodo.id,
    detalles: { anio },
  });

  revalidatePath('/admin/periodos');
  return { exito: `Año escolar ${anio} creado.` };
}

/** Marca un período como el activo por defecto (solo uno a la vez). */
export async function activarPeriodo(periodoId: string) {
  const sesion = await exigirSesion();
  exigir(sesion, 'periodo.gestionar');

  const periodo = await prisma.periodoEscolar.findFirst({
    where: { id: periodoId, colegioId: sesion.colegioId },
  });
  if (!periodo) throw new Error('Año escolar no encontrado.');

  await prisma.$transaction([
    prisma.periodoEscolar.updateMany({
      where: { colegioId: sesion.colegioId },
      data: { activo: false },
    }),
    prisma.periodoEscolar.update({ where: { id: periodoId }, data: { activo: true } }),
  ]);

  revalidatePath('/admin/periodos');
  revalidatePath('/', 'layout');
}

/** Abre o cierra un período. Un período cerrado no admite nuevas pautas. */
export async function alternarCierrePeriodo(periodoId: string) {
  const sesion = await exigirSesion();
  exigir(sesion, 'periodo.gestionar');

  const periodo = await prisma.periodoEscolar.findFirst({
    where: { id: periodoId, colegioId: sesion.colegioId },
  });
  if (!periodo) throw new Error('Año escolar no encontrado.');

  await prisma.periodoEscolar.update({
    where: { id: periodoId },
    data: { cerrado: !periodo.cerrado },
  });

  revalidatePath('/admin/periodos');
  revalidatePath('/', 'layout');
}
