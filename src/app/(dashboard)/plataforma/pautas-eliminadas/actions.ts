'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { exigirSesion } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';

export interface EstadoRestaurar {
  error?: string;
  exito?: string;
}

export async function restaurarPauta(pautaId: string): Promise<EstadoRestaurar> {
  const sesion = await exigirSesion();
  exigir(sesion, 'plataforma.gestionar');

  const idOk = z.string().uuid().safeParse(pautaId);
  if (!idOk.success) return { error: 'Pauta inválida.' };

  const pauta = await prisma.pautaAcompanamiento.findFirst({
    where: { id: idOk.data, deletedAt: { not: null } },
    include: {
      estudiante: { select: { nombres: true, apellidos: true } },
      periodo: { select: { anio: true } },
    },
  });
  if (!pauta) return { error: 'La pauta no existe o no está eliminada.' };

  await prisma.pautaAcompanamiento.update({
    where: { id: pauta.id },
    data: { deletedAt: null, version: { increment: 1 } },
  });

  await registrarAuditoria({
    colegioId: pauta.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'RESTAURAR_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: {
      estudiante: `${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres}`,
      curso: pauta.cursoTexto,
      anio: pauta.periodo.anio,
    },
  });

  revalidatePath('/plataforma/pautas-eliminadas');
  revalidatePath('/pautas');
  revalidatePath('/seguimiento');
  revalidatePath('/');

  return { exito: 'Pauta restaurada correctamente.' };
}
