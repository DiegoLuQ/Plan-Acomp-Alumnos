'use server';

import { revalidatePath } from 'next/cache';
import { SeccionCompromiso } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { puedeEditar, tieneFirmasSubidas } from '../../permisos-pauta';

export interface CompromisoSeleccionInput {
  compromisoBaseId?: string | null;
  seccion: SeccionCompromiso;
  categoria?: string | null;
  texto: string;
  asumido: boolean;
  orden: number;
}

/** "aaaa-mm-dd" → Date a medianoche UTC, o null si no es una fecha real. */
function aFecha(valor?: string | null): Date | null {
  const m = valor?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const fecha = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // Rechaza fechas que JavaScript "corrige", como 2026-02-31 → 3 de marzo.
  return fecha.getUTCDate() === Number(m[3]) && fecha.getUTCMonth() === Number(m[2]) - 1 ? fecha : null;
}

export async function guardarCompromisosPauta(
  pautaId: string,
  compromisos: CompromisoSeleccionInput[],
  compromisosOtrosFamilia: string,
  fechaInicio?: string | null,
  fechaTermino?: string | null,
) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.editar');

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: pautaId, deletedAt: null },
    include: {
      coCreadores: true,
      documentos: { select: { tipo: true } },
      periodo: { select: { cerrado: true, anio: true } },
    },
  });

  if (!pauta) {
    return { error: 'La pauta no existe.' };
  }
  if (pauta.periodo.cerrado) return { error: `El año ${pauta.periodo.anio} está cerrado.` };
  if (!puedeEditar(pauta, sesion.usuarioId, sesion.rol)) {
    if (tieneFirmasSubidas(pauta)) {
      return { error: 'La pauta ya tiene documentos firmados subidos y su carta de compromiso no puede modificarse.' };
    }
    return { error: 'Solo el creador, los co-creadores o un administrador pueden editar la carta.' };
  }

  // Guardar la carta deja la pauta ELABORADA: lista para imprimir, firmar y
  // subir. Si ya está en seguimiento con firmas o FINALIZADA no retrocede.
  const pasaAElaborada =
    (pauta.estado === 'BORRADOR' || pauta.estado === 'EN_PROCESO') && !tieneFirmasSubidas(pauta);

  // Las fechas llegan de <input type="date"> como "aaaa-mm-dd". Un campo vacío o
  // a medio escribir llega vacío: antes se guardaba null sin avisar y la
  // pantalla mostraba igual una fecha por defecto, así que parecía guardada.
  const fInicio = aFecha(fechaInicio);
  const fTermino = aFecha(fechaTermino);
  if (!fInicio) return { error: 'Ingrese una fecha de inicio válida.' };
  if (!fTermino) return { error: 'Ingrese una fecha de término válida.' };
  if (fTermino < fInicio) {
    return { error: 'La fecha de término no puede ser anterior a la fecha de inicio.' };
  }

  await db.$transaction([
    // Actualizar campos otros compromisos y fechas en la pauta
    db.pautaAcompanamiento.update({
      where: { id: pautaId },
      data: {
        compromisosOtrosFamilia: compromisosOtrosFamilia.trim() || null,
        compromisosFechaInicio: fInicio,
        compromisosFechaTermino: fTermino,
        ...(pasaAElaborada ? { estado: 'ELABORADA' as const } : {}),
        version: { increment: 1 },
      },
    }),
    // Reemplazar compromisos guardados
    db.compromisoPauta.deleteMany({
      where: { pautaId },
    }),
    db.compromisoPauta.createMany({
      data: compromisos.map((c, i) => ({
        pautaId,
        compromisoBaseId: c.compromisoBaseId || null,
        seccion: c.seccion,
        categoria: c.categoria?.trim() || null,
        texto: c.texto.trim(),
        asumido: c.asumido,
        orden: i,
      })),
    }),
  ]);

  if (pasaAElaborada) {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'EDITAR_PAUTA',
      entidad: 'PautaAcompanamiento',
      entidadId: pautaId,
      detalles: { estado: { antes: pauta.estado, despues: 'ELABORADA' }, motivo: 'Carta de compromiso guardada' },
    });
  }

  revalidatePath(`/pautas/${pautaId}/compromiso`);
  revalidatePath(`/pautas/${pautaId}`);
  revalidatePath('/pautas');
  return { ok: true, elaborada: pasaAElaborada };
}
