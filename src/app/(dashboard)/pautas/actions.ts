'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { Temporalidad } from '@prisma/client';

import { getContexto, getPeriodoActivo } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { calcularDiff, registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';
import { ConflictoDeVersionError, puedeEditar, tieneFirmasSubidas } from './permisos-pauta';

const esquemaEstrategia = z.object({
  id: z.string().optional(),
  estrategiaBaseId: z.string().nullable().optional(),
  dimensionId: z.string().min(1),
  titulo: z.string().trim().min(1, 'La estrategia debe tener un título.'),
  esPersonalizada: z.boolean().default(false),
  responsableIds: z.array(z.string()).default([]),
  responsablesOtros: z.string().nullable().optional(),
  temporalidad: z.nativeEnum(Temporalidad).default('MENSUAL'),
  temporalidadDetalle: z.string().nullable().optional(),
  observacion: z.string().nullable().optional(),
  orden: z.number().int().default(0),
});

const esquemaPauta = z.object({
  estudianteId: z.string().min(1, 'Seleccione un estudiante.'),
  objetivoGeneral: z.string().trim().default(''),
  promedioFinal: z.number().nullable().optional(),
  porcentajeAsistencia: z.number().nullable().optional(),
  asignaturasReprobadas: z.number().int().min(0).default(0),
  riesgoRepitencia: z.boolean().default(false),
  estudianteRepite: z.boolean().default(false),
  promovidoSinCondiciones: z.boolean().default(false),
  coCreadorIds: z.array(z.string()).default([]),
  estrategias: z.array(esquemaEstrategia).default([]),
});

export type DatosPauta = z.infer<typeof esquemaPauta>;

export interface ResultadoGuardado {
  error?: string;
  conflicto?: boolean;
  pautaId?: string;
  version?: number;
  guardadoEn?: string;
}

// ────────────────────────────── Crear ──────────────────────────────

export async function crearPauta(datosJson: string): Promise<ResultadoGuardado> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.crear');

  const periodo = await getPeriodoActivo();
  if (!periodo) return { error: 'No hay un año escolar activo.' };
  if (periodo.cerrado) return { error: `El año ${periodo.anio} está cerrado.` };

  const parsed = esquemaPauta.safeParse(JSON.parse(datosJson));
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const datos = parsed.data;

  const estudiante = await db.estudiante.findFirst({
    where: { id: datos.estudianteId, deletedAt: null },
  });
  if (!estudiante) return { error: 'El estudiante no pertenece a su establecimiento.' };

  const matricula = await db.matricula.findFirst({
    where: { estudianteId: estudiante.id, periodoId: periodo.id },
  });
  if (!matricula) {
    return { error: `El estudiante no tiene matrícula vigente en ${periodo.anio}.` };
  }

  const pauta = await prisma.$transaction(async (tx) => {
    const creada = await tx.pautaAcompanamiento.create({
      data: {
        colegioId: sesion.colegioId,
        periodoId: periodo.id,
        estudianteId: estudiante.id,
        matriculaId: matricula.id,
        // 📌 Snapshot del curso en texto: la pauta conserva para siempre el
        // curso que el estudiante tenía al crearla, aunque después promueva.
        cursoTexto: matricula.cursoTexto,
        creadorId: sesion.usuarioId,
        objetivoGeneral: datos.objetivoGeneral,
        promedioFinal: datos.promedioFinal ?? null,
        porcentajeAsistencia: datos.porcentajeAsistencia ?? null,
        asignaturasReprobadas: datos.asignaturasReprobadas,
        riesgoRepitencia: datos.riesgoRepitencia,
        estudianteRepite: datos.estudianteRepite,
        promovidoSinCondiciones: datos.promovidoSinCondiciones,
      },
    });

    await sincronizarCoCreadores(tx, creada.id, datos.coCreadorIds, sesion.usuarioId);
    await sincronizarEstrategias(tx, creada.id, datos.estrategias, sesion.colegioId);

    return creada;
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: { estudiante: `${estudiante.apellidos}, ${estudiante.nombres}`, curso: matricula.cursoTexto },
  });

  revalidatePath('/pautas');
  return { pautaId: pauta.id, version: pauta.version, guardadoEn: new Date().toISOString() };
}

// ────────────────────────────── Actualizar ──────────────────────────────

export async function guardarPauta(
  pautaId: string,
  versionRecibida: number,
  datosJson: string,
): Promise<ResultadoGuardado> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.editar');

  const parsed = esquemaPauta.safeParse(JSON.parse(datosJson));
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  const datos = parsed.data;

  const actual = await db.pautaAcompanamiento.findFirst({
    where: { id: pautaId, deletedAt: null },
    include: {
      periodo: { select: { cerrado: true, anio: true } },
      coCreadores: true,
      documentos: { select: { tipo: true } },
    },
  });
  if (!actual) return { error: 'Pauta no encontrada.' };
  if (actual.periodo.cerrado) return { error: `El año ${actual.periodo.anio} está cerrado.` };
  if (actual.estado === 'ARCHIVADA') return { error: 'La pauta está archivada.' };

  if (!puedeEditar(actual, sesion.usuarioId, sesion.rol)) {
    if (actual.estado === 'EN_PROCESO' || actual.estado === 'FINALIZADA' || tieneFirmasSubidas(actual)) {
      return { error: 'La pauta ya se encuentra firmada / en proceso y no puede editarse.' };
    }
    return { error: 'Solo el creador, los co-creadores o un administrador pueden editar la pauta.' };
  }

  // Cambio de estudiante: debe ser del colegio y estar matriculado en el año de
  // la pauta. El curso se vuelve a congelar con el del nuevo estudiante.
  const cambiaEstudiante = datos.estudianteId !== actual.estudianteId;
  let nuevoEstudiante: { estudianteId: string; cursoTexto: string; nombre: string } | null = null;
  if (cambiaEstudiante) {
    const estudiante = await db.estudiante.findFirst({
      where: { id: datos.estudianteId, deletedAt: null },
      select: { id: true, nombres: true, apellidos: true },
    });
    if (!estudiante) return { error: 'El estudiante no pertenece a su establecimiento.' };

    const matricula = await db.matricula.findFirst({
      where: { estudianteId: estudiante.id, periodoId: actual.periodoId },
      select: { cursoTexto: true },
    });
    if (!matricula) {
      return { error: `El estudiante no tiene matrícula en ${actual.periodo.anio}.` };
    }
    nuevoEstudiante = {
      estudianteId: estudiante.id,
      cursoTexto: matricula.cursoTexto,
      nombre: `${estudiante.apellidos}, ${estudiante.nombres}`,
    };
  }

  try {
    const version = await prisma.$transaction(async (tx) => {
      // 🔒 Bloqueo optimista: si otro co-creador guardó primero, la versión ya
      // no coincide y el updateMany afecta 0 filas.
      const r = await tx.pautaAcompanamiento.updateMany({
        where: { id: pautaId, version: versionRecibida, deletedAt: null },
        data: {
          objetivoGeneral: datos.objetivoGeneral,
          promedioFinal: datos.promedioFinal ?? null,
          porcentajeAsistencia: datos.porcentajeAsistencia ?? null,
          asignaturasReprobadas: datos.asignaturasReprobadas,
          riesgoRepitencia: datos.riesgoRepitencia,
          estudianteRepite: datos.estudianteRepite,
          promovidoSinCondiciones: datos.promovidoSinCondiciones,
          estado: actual.estado === 'BORRADOR' ? 'EN_PROCESO' : actual.estado,
          version: { increment: 1 },
          // 🔒 Una pauta publicada para una familia no puede pasar a verla otra:
          // al cambiar de estudiante se despublica y hay que volver a publicarla.
          ...(nuevoEstudiante
            ? {
                estudianteId: nuevoEstudiante.estudianteId,
                cursoTexto: nuevoEstudiante.cursoTexto,
                visibleApoderado: false,
              }
            : {}),
        },
      });

      if (r.count === 0) throw new ConflictoDeVersionError();

      await sincronizarCoCreadores(tx, pautaId, datos.coCreadorIds, actual.creadorId);
      await sincronizarEstrategias(tx, pautaId, datos.estrategias, sesion.colegioId);

      return versionRecibida + 1;
    });

    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'EDITAR_PAUTA',
      entidad: 'PautaAcompanamiento',
      entidadId: pautaId,
      detalles: {
        ...calcularDiff(actual as unknown as Record<string, unknown>, {
          objetivoGeneral: datos.objetivoGeneral,
          riesgoRepitencia: datos.riesgoRepitencia,
          asignaturasReprobadas: datos.asignaturasReprobadas,
        }),
        ...(nuevoEstudiante
          ? {
              estudiante: { antes: actual.estudianteId, despues: nuevoEstudiante.estudianteId },
              nuevoEstudiante: nuevoEstudiante.nombre,
              despublicada: actual.visibleApoderado,
            }
          : {}),
      },
    });

    revalidatePath(`/pautas/${pautaId}`);
    revalidatePath('/pautas');

    return { pautaId, version, guardadoEn: new Date().toISOString() };
  } catch (e) {
    if (e instanceof ConflictoDeVersionError) {
      return {
        conflicto: true,
        error:
          'Otro usuario guardó cambios en esta pauta mientras usted la editaba. ' +
          'Recargue la página para ver la versión actual; sus cambios no se guardaron.',
      };
    }
    throw e;
  }
}

// La pauta ya no se finaliza con un botón: guardar la carta de compromiso la deja
// ELABORADA y subir los PDF firmados la FINALIZA (ver `[id]/actions.ts`).


export async function eliminarPauta(pautaId: string): Promise<{ error?: string }> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.eliminar');

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: pautaId, deletedAt: null },
    include: {
      estudiante: { select: { nombres: true, apellidos: true } },
      periodo: { select: { anio: true } },
    },
  });
  if (!pauta) return { error: 'La pauta no existe o ya fue eliminada.' };

  // Soft delete: el registro nunca se borra físicamente.
  await prisma.pautaAcompanamiento.update({
    where: { id: pautaId },
    data: { deletedAt: new Date(), visibleApoderado: false, version: { increment: 1 } },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pautaId,
    detalles: {
      estudiante: `${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres}`,
      curso: pauta.cursoTexto,
      anio: pauta.periodo.anio,
    },
  });

  revalidatePath('/pautas');
  revalidatePath('/plataforma/pautas-eliminadas');
  return {};
}

// ────────────────────────────── Auxiliares ──────────────────────────────

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function sincronizarCoCreadores(
  tx: Tx,
  pautaId: string,
  coCreadorIds: string[],
  creadorId: string,
) {
  // El creador nunca es co-creador de sí mismo.
  const ids = [...new Set(coCreadorIds)].filter((id) => id !== creadorId);

  await tx.pautaCoCreador.deleteMany({
    where: { pautaId, usuarioId: { notIn: ids.length > 0 ? ids : ['__ninguno__'] } },
  });

  for (const usuarioId of ids) {
    await tx.pautaCoCreador.upsert({
      where: { pautaId_usuarioId: { pautaId, usuarioId } },
      update: {},
      create: { pautaId, usuarioId },
    });
  }
}

async function sincronizarEstrategias(
  tx: Tx,
  pautaId: string,
  estrategias: z.infer<typeof esquemaEstrategia>[],
  colegioId: string,
) {
  // El vínculo al catálogo solo puede apuntar al catálogo oficial o al propio
  // colegio. EstrategiaBase no está en MODELOS_TENANT (su colegioId es nullable),
  // así que el filtro va a mano.
  const idsBase = [
    ...new Set(estrategias.map((e) => e.estrategiaBaseId).filter((id): id is string => Boolean(id))),
  ];
  // Igual con los responsables: oficiales o del propio colegio. Los ocultos o
  // inactivos se aceptan, porque una pauta antigua puede seguir teniéndolos.
  const idsResponsables = [...new Set(estrategias.flatMap((e) => e.responsableIds))];
  const responsablesValidos = new Set(
    idsResponsables.length === 0
      ? []
      : (
          await tx.responsableCatalogo.findMany({
            where: { id: { in: idsResponsables }, OR: [{ colegioId: null }, { colegioId }] },
            select: { id: true },
          })
        ).map((r) => r.id),
  );

  const basesValidas = new Set(
    idsBase.length === 0
      ? []
      : (
          await tx.estrategiaBase.findMany({
            where: { id: { in: idsBase }, OR: [{ colegioId: null }, { colegioId }] },
            select: { id: true },
          })
        ).map((b) => b.id),
  );

  const idsConservados = estrategias.map((e) => e.id).filter((id): id is string => Boolean(id));

  // Eliminar las que el usuario quitó (arrastra sus seguimientos por cascade).
  await tx.estrategiaPauta.deleteMany({
    where: {
      pautaId,
      id: { notIn: idsConservados.length > 0 ? idsConservados : ['__ninguna__'] },
    },
  });

  for (const [i, e] of estrategias.entries()) {
    const datos = {
      dimensionId: e.dimensionId,
      estrategiaBaseId:
        e.estrategiaBaseId && basesValidas.has(e.estrategiaBaseId) ? e.estrategiaBaseId : null,
      titulo: e.titulo,
      esPersonalizada: e.esPersonalizada,
      responsablesOtros: e.responsablesOtros ?? null,
      temporalidad: e.temporalidad,
      temporalidadDetalle: e.temporalidadDetalle ?? null,
      observacion: e.observacion ?? null,
      orden: i,
    };

    let estrategiaId: string;

    if (e.id) {
      await tx.estrategiaPauta.update({ where: { id: e.id }, data: datos });
      estrategiaId = e.id;
    } else {
      const creada = await tx.estrategiaPauta.create({ data: { pautaId, ...datos } });
      estrategiaId = creada.id;
    }

    // Responsables (tabla puente)
    const responsableIds = e.responsableIds.filter((id) => responsablesValidos.has(id));
    await tx.estrategiaResponsable.deleteMany({
      where: {
        estrategiaPautaId: estrategiaId,
        responsableId: {
          notIn: responsableIds.length > 0 ? responsableIds : ['__ninguno__'],
        },
      },
    });

    for (const responsableId of responsableIds) {
      await tx.estrategiaResponsable.upsert({
        where: {
          estrategiaPautaId_responsableId: { estrategiaPautaId: estrategiaId, responsableId },
        },
        update: {},
        create: { estrategiaPautaId: estrategiaId, responsableId },
      });
    }
  }
}
