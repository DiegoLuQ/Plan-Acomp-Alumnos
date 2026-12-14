'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { EstadoEstrategia } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';
import { fechaHoyChile } from '@/lib/utils';
import { estrategiaCerrada, puedeRegistrarSeguimiento } from '../../permisos-pauta';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

const esquema = z.object({
  estrategiaPautaId: z.string().min(1),
  estado: z.nativeEnum(EstadoEstrategia),
  observacion: z.string().trim().min(1, 'Registre una observación.'),
  fecha: z.string().optional(),
});

function resolverFechaSeguimiento(fechaStr?: string): Date {
  const ahora = new Date();
  if (!fechaStr) return ahora;

  const hoyChile = fechaHoyChile();
  // Si coincide con hoy en Chile o no se envió fecha, registrar con la hora exacta actual
  if (fechaStr === hoyChile) return ahora;

  // Si es una fecha manual específica distinta a hoy (ej. registro retroactivo)
  const partes = fechaStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) return ahora;

  const y = Number(partes[1]);
  const m = Number(partes[2]) - 1;
  const d = Number(partes[3]);

  // Almacenar al mediodía local de Chile (15:00 UTC) para que siempre caiga en el día indicado
  return new Date(Date.UTC(y, m, d, 15, 0, 0));
}

export async function registrarSeguimiento(
  _prev: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'seguimiento.registrar');

  const parsed = esquema.safeParse({
    estrategiaPautaId: formData.get('estrategiaPautaId'),
    estado: formData.get('estado'),
    observacion: formData.get('observacion'),
    fecha: formData.get('fecha') || undefined,
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { estrategiaPautaId, estado, observacion, fecha } = parsed.data;

  // La estrategia debe pertenecer a una pauta de este colegio.
  const estrategia = await prisma.estrategiaPauta.findFirst({
    where: { id: estrategiaPautaId, pauta: { colegioId: sesion.colegioId, deletedAt: null } },
    include: {
      pauta: {
        select: {
          id: true,
          estado: true,
          creadorId: true,
          coCreadores: { select: { usuarioId: true } },
          periodo: { select: { cerrado: true, anio: true } },
          documentos: { where: { tipo: 'CIERRE_PLAN' }, select: { id: true } },
        },
      },
    },
  });
  if (!estrategia) return { error: 'Estrategia no encontrada.' };
  if (estrategia.pauta.periodo.cerrado) {
    return { error: `El año ${estrategia.pauta.periodo.anio} está cerrado.` };
  }
  if (estrategia.pauta.estado === 'BORRADOR' || estrategia.pauta.estado === 'ELABORADA') {
    return {
      error:
        'La bitácora se habilita cuando la pauta pasa a estado En proceso (tras subir la pauta y carta firmadas).',
    };
  }
  if (estrategia.pauta.estado === 'ARCHIVADA') {
    return { error: 'La pauta está archivada.' };
  }
  if (!puedeRegistrarSeguimiento(estrategia.pauta, sesion.usuarioId, sesion.rol)) {
    return { error: 'No tiene permisos para registrar seguimiento en esta pauta.' };
  }
  // Con el cierre del plan subido (o la pauta finalizada) todas las estrategias
  // están cerradas por definición: no se puede reabrir una. Se puede seguir
  // anotando, pero solo con un estado de cierre.
  const planCerrado = estrategia.pauta.estado === 'FINALIZADA' || estrategia.pauta.documentos.length > 0;
  if (planCerrado && !estrategiaCerrada(estado)) {
    return {
      error:
        'El plan ya está cerrado: solo se puede anotar Cumplida, No cumplida o Descartada. Para reabrir una estrategia, elimine primero el documento "Cierre del plan".',
    };
  }

  await prisma.seguimientoEstrategia.create({
    data: {
      estrategiaPautaId,
      evaluadorId: sesion.usuarioId,
      estado,
      observacion,
      fecha: resolverFechaSeguimiento(fecha),
      // El portal de familias ya no forma parte de la plataforma: la bitácora es siempre interna.
      visibleApoderado: false,
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'REGISTRAR_SEGUIMIENTO',
    entidad: 'EstrategiaPauta',
    entidadId: estrategiaPautaId,
    detalles: { estado },
  });

  revalidatePath(`/pautas/${estrategia.pauta.id}/seguimiento`);
  revalidatePath(`/pautas/${estrategia.pauta.id}`);
  revalidatePath('/seguimiento');

  return { exito: 'Registro guardado en la bitácora.' };
}

