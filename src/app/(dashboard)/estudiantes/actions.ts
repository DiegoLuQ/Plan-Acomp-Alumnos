'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { EstadoEstudiante } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { normalizarRut, validarRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

const esquemaEstudiante = z.object({
  rut: z.string().trim().min(1, 'Ingrese el RUT.').refine(validarRut, 'RUT inválido: el dígito verificador no corresponde.'),
  nombres: z.string().trim().min(1, 'Ingrese los nombres.'),
  apellidos: z.string().trim().min(1, 'Ingrese los apellidos.'),
  fechaNacimiento: z.string().optional(),
  estado: z.nativeEnum(EstadoEstudiante).optional(),
  cursoId: z.string().optional(),
  numeroLista: z.string().optional(),
});

export async function crearEstudiante(
  _prev: EstadoAccion,
  formData: FormData,
): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.gestionar');

  const parsed = esquemaEstudiante.safeParse({
    rut: formData.get('rut'),
    nombres: formData.get('nombres'),
    apellidos: formData.get('apellidos'),
    fechaNacimiento: formData.get('fechaNacimiento') || undefined,
    cursoId: formData.get('cursoId') || undefined,
    numeroLista: formData.get('numeroLista') || undefined,
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { nombres, apellidos, fechaNacimiento, cursoId, numeroLista } = parsed.data;
  const rut = normalizarRut(parsed.data.rut);

  const duplicado = await db.estudiante.findFirst({ where: { rut } });
  if (duplicado) {
    return { error: `Ya existe un estudiante con el RUT ${rut} en este establecimiento.` };
  }

  const estudiante = await db.estudiante.create({
    data: {
      // El colegioId se indica para satisfacer los tipos; la extensión de tenant
      // lo sobrescribe con el de la sesión, así que no puede falsearse.
      colegioId: sesion.colegioId,
      rut,
      nombres,
      apellidos,
      fechaNacimiento: fechaNacimiento ? new Date(fechaNacimiento) : null,
    },
  });

  // Matrícula opcional al crear
  if (cursoId) {
    const curso = await db.curso.findFirst({ where: { id: cursoId } });
    if (curso) {
      await db.matricula.create({
        data: {
          colegioId: sesion.colegioId,
          estudianteId: estudiante.id,
          periodoId: curso.periodoId,
          cursoId: curso.id,
          cursoTexto: curso.nombre,
          numeroLista: numeroLista ? Number(numeroLista) : null,
        },
      });
    }
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_ESTUDIANTE',
    entidad: 'Estudiante',
    entidadId: estudiante.id,
    detalles: { rut, nombres, apellidos },
  });

  revalidatePath('/estudiantes');
  return { exito: `Estudiante ${apellidos}, ${nombres} creado.` };
}

export async function cambiarEstadoEstudiante(estudianteId: string, estado: EstadoEstudiante) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.gestionar');

  const estudiante = await db.estudiante.findFirst({ where: { id: estudianteId } });
  if (!estudiante) throw new Error('Estudiante no encontrado.');

  await prisma.estudiante.update({ where: { id: estudianteId }, data: { estado } });

  // Retirar o trasladar cierra la matrícula vigente
  if (estado === 'RETIRADO' || estado === 'TRASLADADO') {
    await prisma.matricula.updateMany({
      where: { estudianteId, estado: 'VIGENTE' },
      data: {
        estado: estado === 'RETIRADO' ? 'RETIRADA' : 'TRASLADADA',
        fechaRetiro: new Date(),
      },
    });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_ESTUDIANTE',
    entidad: 'Estudiante',
    entidadId: estudianteId,
    detalles: { estadoAnterior: estudiante.estado, estadoNuevo: estado },
  });

  revalidatePath('/estudiantes');
  revalidatePath(`/estudiantes/${estudianteId}`);
}

/** Matricula a un estudiante existente en un curso del período. */
export async function matricular(estudianteId: string, cursoId: string, numeroLista?: number) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.gestionar');

  const [estudiante, curso] = await Promise.all([
    db.estudiante.findFirst({ where: { id: estudianteId } }),
    db.curso.findFirst({ where: { id: cursoId } }),
  ]);
  if (!estudiante || !curso) throw new Error('Estudiante o curso no válido.');

  const existente = await db.matricula.findFirst({
    where: { estudianteId, periodoId: curso.periodoId },
  });

  if (existente) {
    await prisma.matricula.update({
      where: { id: existente.id },
      data: {
        cursoId: curso.id,
        cursoTexto: curso.nombre,
        numeroLista: numeroLista ?? existente.numeroLista,
        estado: 'VIGENTE',
        fechaRetiro: null,
      },
    });
  } else {
    await db.matricula.create({
      data: {
        colegioId: sesion.colegioId,
        estudianteId,
        periodoId: curso.periodoId,
        cursoId: curso.id,
        cursoTexto: curso.nombre,
        numeroLista: numeroLista ?? null,
      },
    });
  }

  revalidatePath(`/estudiantes/${estudianteId}`);
  revalidatePath('/estudiantes');
}

/** Carga el cierre académico de una matrícula (alimenta la promoción). */
export async function guardarCierreAcademico(
  matriculaId: string,
  datos: { promedioFinal?: number; porcentajeAsistencia?: number; asignaturasReprobadas?: number },
) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.gestionar');

  const matricula = await db.matricula.findFirst({ where: { id: matriculaId } });
  if (!matricula) throw new Error('Matrícula no encontrada.');

  await prisma.matricula.update({
    where: { id: matriculaId },
    data: {
      promedioFinal: datos.promedioFinal ?? null,
      porcentajeAsistencia: datos.porcentajeAsistencia ?? null,
      asignaturasReprobadas: datos.asignaturasReprobadas ?? 0,
    },
  });

  revalidatePath(`/estudiantes/${matricula.estudianteId}`);
}

// ────────────────────────────── Eliminación ──────────────────────────────

/** Texto que hay que escribir para confirmar la eliminación masiva. */
const CONFIRMACION_ELIMINAR_TODOS = 'ELIMINAR';

/**
 * Soft delete de estudiantes ya verificados como del colegio de la sesión.
 * Arrastra sus pautas. También revoca las claves de consulta que hubieran
 * quedado en la base del antiguo portal de familias (limpieza, ya sin uso).
 * Si se reimporta el mismo RUT, el estudiante se restaura, pero sus pautas no.
 */
async function eliminarVerificados(ids: string[]): Promise<number> {
  const ahora = new Date();
  let pautas = 0;

  // Lotes de 100, igual que la importación, para no alargar la transacción.
  for (let i = 0; i < ids.length; i += 100) {
    const lote = ids.slice(i, i + 100);
    await prisma.$transaction(async (tx) => {
      const r = await tx.pautaAcompanamiento.updateMany({
        where: { estudianteId: { in: lote }, deletedAt: null },
        data: { deletedAt: ahora, visibleApoderado: false, version: { increment: 1 } },
      });
      pautas += r.count;
      await tx.accesoConsulta.updateMany({
        where: { estudianteId: { in: lote }, revocado: false },
        data: { revocado: true },
      });
      await tx.estudiante.updateMany({
        where: { id: { in: lote }, deletedAt: null },
        data: { deletedAt: ahora },
      });
    });
  }

  return pautas;
}

export async function eliminarEstudiante(estudianteId: string): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.eliminar');

  const estudiante = await db.estudiante.findFirst({
    where: { id: estudianteId, deletedAt: null },
    select: { id: true, rut: true, nombres: true, apellidos: true },
  });
  if (!estudiante) return { error: 'El estudiante no existe o ya fue eliminado.' };

  const pautas = await eliminarVerificados([estudiante.id]);

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_ESTUDIANTE',
    entidad: 'Estudiante',
    entidadId: estudiante.id,
    detalles: { rut: estudiante.rut, nombre: `${estudiante.nombres} ${estudiante.apellidos}`, pautas },
  });

  revalidatePath('/estudiantes');
  revalidatePath('/pautas');
  return {
    exito: `Se eliminó a ${estudiante.nombres} ${estudiante.apellidos}${pautas ? ` y ${pautas} pauta(s)` : ''}.`,
  };
}

export async function eliminarTodosLosEstudiantes(confirmacion: string): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.eliminar');

  if (confirmacion.trim() !== CONFIRMACION_ELIMINAR_TODOS) {
    return { error: `Escriba ${CONFIRMACION_ELIMINAR_TODOS} para confirmar.` };
  }

  // El cliente tenant acota la lista al colegio de la sesión.
  const ids = (
    await db.estudiante.findMany({ where: { deletedAt: null }, select: { id: true } })
  ).map((e) => e.id);
  if (ids.length === 0) return { error: 'No hay estudiantes para eliminar.' };

  const pautas = await eliminarVerificados(ids);

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_ESTUDIANTE',
    entidad: 'Estudiante',
    entidadId: 'TODOS',
    detalles: { estudiantes: ids.length, pautas, ids },
  });

  revalidatePath('/estudiantes');
  revalidatePath('/pautas');
  return { exito: `Se eliminaron ${ids.length} estudiante(s) y ${pautas} pauta(s).` };
}
