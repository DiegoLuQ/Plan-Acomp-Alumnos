'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { NivelEducativo, ResultadoAcademico } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { generaMatricula, nivelDestino, sugerirResultado } from '@/lib/promocion';
import { prisma } from '@/lib/prisma';

export interface EstadoAccion {
  error?: string;
  exito?: string;
  procesoId?: string;
}

/**
 * Genera la propuesta de promoción de un año al siguiente.
 * No modifica matrículas: solo crea el proceso en estado BORRADOR con una
 * sugerencia por estudiante, para que el equipo directivo la revise.
 */
export async function generarProceso(
  _prev: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'promocion.ejecutar');

  const periodoOrigenId = String(formData.get('periodoOrigenId') ?? '');
  const periodoDestinoId = String(formData.get('periodoDestinoId') ?? '');

  if (!periodoOrigenId || !periodoDestinoId) {
    return { error: 'Seleccione el año de origen y el de destino.' };
  }
  if (periodoOrigenId === periodoDestinoId) {
    return { error: 'El año de origen y el de destino deben ser distintos.' };
  }

  const [origen, destino] = await Promise.all([
    prisma.periodoEscolar.findFirst({
      where: { id: periodoOrigenId, colegioId: sesion.colegioId },
    }),
    prisma.periodoEscolar.findFirst({
      where: { id: periodoDestinoId, colegioId: sesion.colegioId },
    }),
  ]);

  if (!origen || !destino) return { error: 'Año escolar no válido.' };
  if (destino.anio <= origen.anio) {
    return { error: 'El año de destino debe ser posterior al de origen.' };
  }

  const yaExiste = await db.procesoPromocion.findFirst({
    where: { periodoOrigenId, periodoDestinoId },
  });
  if (yaExiste) {
    return {
      error: `Ya existe un proceso de ${origen.anio} → ${destino.anio}.`,
      procesoId: yaExiste.id,
    };
  }

  const cursosDestino = await db.curso.findMany({ where: { periodoId: periodoDestinoId } });
  if (cursosDestino.length === 0) {
    return {
      error: `No hay cursos creados para ${destino.anio}. Créelos antes de generar la promoción.`,
    };
  }

  const [matriculas, progresionFilas] = await Promise.all([
    db.matricula.findMany({
      where: { periodoId: periodoOrigenId, estado: { not: 'CERRADA' }, estudiante: { deletedAt: null } },
      include: {
        estudiante: { select: { id: true, nombres: true, apellidos: true, estado: true } },
        curso: { select: { nivel: true, letra: true } },
      },
    }),
    prisma.progresionNivel.findMany(),
  ]);

  if (matriculas.length === 0) {
    return { error: `No hay matrículas activas en ${origen.anio}.` };
  }

  const progresion = new Map(progresionFilas.map((p) => [p.nivelOrigen, p.nivelDestino]));

  // Índice de cursos destino por nivel+letra y por nivel (primera letra disponible).
  const cursoPorNivelLetra = new Map(
    cursosDestino.map((c) => [`${c.nivel}-${c.letra}`, c.id]),
  );
  const primerCursoPorNivel = new Map<NivelEducativo, string>();
  for (const c of [...cursosDestino].sort((a, b) => a.letra.localeCompare(b.letra))) {
    if (!primerCursoPorNivel.has(c.nivel)) primerCursoPorNivel.set(c.nivel, c.id);
  }

  // ¿El estudiante tiene alguna pauta del año marcada con riesgo de repitencia?
  const pautasRiesgo = await db.pautaAcompanamiento.findMany({
    where: { periodoId: periodoOrigenId, riesgoRepitencia: true, deletedAt: null },
    select: { estudianteId: true },
  });
  const conRiesgo = new Set(pautasRiesgo.map((p) => p.estudianteId));

  const detalles = matriculas.map((m) => {
    const sugerencia = sugerirResultado(m, m.curso.nivel, conRiesgo.has(m.estudianteId));

    const nivel = nivelDestino(m.curso.nivel, sugerencia.resultado, progresion);
    // Se conserva la letra si existe ese curso; si no, la primera del nivel.
    const cursoDestinoId = nivel
      ? cursoPorNivelLetra.get(`${nivel}-${m.curso.letra}`) ?? primerCursoPorNivel.get(nivel) ?? null
      : null;

    const requiereRevision =
      sugerencia.requiereRevision || (generaMatricula(sugerencia.resultado) && !cursoDestinoId);

    return {
      estudianteId: m.estudianteId,
      matriculaOrigenId: m.id,
      cursoOrigenTexto: m.cursoTexto,
      nivelDestinoSugerido: nivel,
      cursoDestinoId,
      resultado: sugerencia.resultado,
      motivoSugerencia:
        generaMatricula(sugerencia.resultado) && !cursoDestinoId
          ? `${sugerencia.motivo} ⚠️ No existe un curso de destino para el nivel correspondiente en ${destino.anio}.`
          : sugerencia.motivo,
      requiereRevision,
    };
  });

  const proceso = await prisma.$transaction(async (tx) => {
    const creado = await tx.procesoPromocion.create({
      data: {
        colegioId: sesion.colegioId,
        periodoOrigenId,
        periodoDestinoId,
        ejecutadoPorId: sesion.usuarioId,
        totalEstudiantes: detalles.length,
        totalPromovidos: detalles.filter(
          (d) => d.resultado === 'PROMOVIDO' || d.resultado === 'PROMOVIDO_CON_CONDICIONES',
        ).length,
        totalRepitentes: detalles.filter((d) => d.resultado === 'REPITE').length,
        totalEgresados: detalles.filter((d) => d.resultado === 'EGRESADO').length,
      },
    });

    await tx.procesoPromocionDetalle.createMany({
      data: detalles.map((d) => ({ ...d, procesoId: creado.id })),
    });

    return creado;
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'GENERAR_PROMOCION',
    entidad: 'ProcesoPromocion',
    entidadId: proceso.id,
    detalles: { origen: origen.anio, destino: destino.anio, total: detalles.length },
  });

  redirect(`/admin/promocion/${proceso.id}`);
}

/** Ajusta manualmente el resultado de un estudiante durante la revisión. */
export async function actualizarDetalle(
  detalleId: string,
  cambios: { resultado?: ResultadoAcademico; cursoDestinoId?: string | null; observacion?: string },
) {
  const { sesion } = await getContexto();
  exigir(sesion, 'promocion.ejecutar');

  const detalle = await prisma.procesoPromocionDetalle.findFirst({
    where: { id: detalleId, proceso: { colegioId: sesion.colegioId } },
    include: { proceso: { select: { id: true, estado: true } } },
  });
  if (!detalle) throw new Error('Registro no encontrado.');
  if (detalle.proceso.estado === 'APLICADO') {
    throw new Error('El proceso ya fue aplicado y no admite cambios.');
  }

  await prisma.procesoPromocionDetalle.update({
    where: { id: detalleId },
    data: {
      ...cambios,
      // Una decisión manual resuelve la revisión pendiente.
      requiereRevision: false,
    },
  });

  revalidatePath(`/admin/promocion/${detalle.proceso.id}`);
}

/**
 * Aplica el proceso: crea las matrículas del año siguiente, actualiza estados
 * y cierra el año de origen. Transaccional e idempotente.
 */
export async function aplicarProceso(procesoId: string): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'promocion.ejecutar');

  const proceso = await db.procesoPromocion.findFirst({
    where: { id: procesoId },
    include: {
      periodoOrigen: { select: { id: true, anio: true } },
      periodoDestino: { select: { id: true, anio: true } },
      detalles: true,
    },
  });

  if (!proceso) return { error: 'Proceso no encontrado.' };
  if (proceso.estado === 'APLICADO') return { error: 'Este proceso ya fue aplicado.' };
  if (proceso.estado === 'ANULADO') return { error: 'Este proceso está anulado.' };

  // ─── Verificaciones previas: nada se aplica con casos sin resolver ───
  const pendientes = proceso.detalles.filter((d) => d.resultado === 'PENDIENTE');
  if (pendientes.length > 0) {
    return {
      error: `Hay ${pendientes.length} estudiante(s) sin resultado definido. Resuélvalos antes de aplicar.`,
    };
  }

  const sinRevisar = proceso.detalles.filter((d) => d.requiereRevision);
  if (sinRevisar.length > 0) {
    return {
      error:
        `Hay ${sinRevisar.length} caso(s) marcado(s) para revisión sin resolver. ` +
        'El Decreto 67 exige el análisis del equipo directivo antes de decidir.',
    };
  }

  const sinCurso = proceso.detalles.filter(
    (d) => generaMatricula(d.resultado) && !d.cursoDestinoId,
  );
  if (sinCurso.length > 0) {
    return {
      error: `Hay ${sinCurso.length} estudiante(s) sin curso de destino asignado.`,
    };
  }

  const cursos = await db.curso.findMany({
    where: { periodoId: proceso.periodoDestinoId },
    select: { id: true, nombre: true },
  });
  const nombreCursoPorId = new Map(cursos.map((c) => [c.id, c.nombre]));

  // ─── Aplicación por lotes para no agotar el pool de conexiones ───
  const LOTE = 100;
  const aplicables = proceso.detalles.filter((d) => !d.aplicado);

  for (let i = 0; i < aplicables.length; i += LOTE) {
    const lote = aplicables.slice(i, i + LOTE);

    await prisma.$transaction(
      async (tx) => {
        for (const d of lote) {
          if (generaMatricula(d.resultado) && d.cursoDestinoId) {
            // Idempotente: @@unique([estudianteId, periodoId]) impide duplicar.
            const existente = await tx.matricula.findFirst({
              where: { estudianteId: d.estudianteId, periodoId: proceso.periodoDestinoId },
            });

            if (!existente) {
              await tx.matricula.create({
                data: {
                  colegioId: sesion.colegioId,
                  estudianteId: d.estudianteId,
                  periodoId: proceso.periodoDestinoId,
                  cursoId: d.cursoDestinoId,
                  cursoTexto: nombreCursoPorId.get(d.cursoDestinoId) ?? '',
                },
              });
            }
          }

          // Estado del estudiante según el desenlace del año
          if (d.resultado === 'EGRESADO') {
            await tx.estudiante.update({
              where: { id: d.estudianteId },
              data: { estado: 'EGRESADO' },
            });
          } else if (d.resultado === 'RETIRADO') {
            await tx.estudiante.update({
              where: { id: d.estudianteId },
              data: { estado: 'RETIRADO' },
            });
          }

          // Cerrar la matrícula de origen dejando registrado el resultado
          await tx.matricula.update({
            where: { id: d.matriculaOrigenId },
            data: { estado: 'CERRADA', resultado: d.resultado },
          });

          await tx.procesoPromocionDetalle.update({
            where: { id: d.id },
            data: { aplicado: true },
          });
        }
      },
      { timeout: 60_000 },
    );
  }

  // ─── Activación del año siguiente ───
  // Las pautas del año de origen NO se archivan ni se cierra el período
  // automáticamente: en el establecimiento se elaboran pautas a fin de año para
  // ejecutarlas y hacerles seguimiento durante el año siguiente.
  await prisma.$transaction([
    prisma.periodoEscolar.updateMany({
      where: { colegioId: sesion.colegioId },
      data: { activo: false },
    }),
    prisma.periodoEscolar.update({
      where: { id: proceso.periodoDestinoId },
      data: { activo: true, cerrado: false },
    }),
    prisma.procesoPromocion.update({
      where: { id: procesoId },
      data: { estado: 'APLICADO', aplicadoEn: new Date() },
    }),
  ]);

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'APLICAR_PROMOCION',
    entidad: 'ProcesoPromocion',
    entidadId: procesoId,
    detalles: {
      origen: proceso.periodoOrigen.anio,
      destino: proceso.periodoDestino.anio,
      total: proceso.detalles.length,
      promovidos: proceso.totalPromovidos,
      repitentes: proceso.totalRepitentes,
      egresados: proceso.totalEgresados,
    },
  });

  revalidatePath('/admin/promocion');
  revalidatePath('/', 'layout');

  return {
    exito: `Promoción aplicada. ${proceso.periodoDestino.anio} es ahora el año activo.`,
  };
}
