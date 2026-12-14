'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { NivelEducativo } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { nombreCurso } from '@/lib/niveles';
import { prisma } from '@/lib/prisma';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

const esquemaCurso = z.object({
  periodoId: z.string().min(1, 'Seleccione el año escolar.'),
  nivel: z.nativeEnum(NivelEducativo),
  letra: z
    .string()
    .trim()
    .min(1, 'Indique la letra del curso.')
    .max(2, 'La letra puede tener a lo más 2 caracteres.')
    .regex(/^[A-Za-z]+$/, 'La letra solo puede contener caracteres alfabéticos.'),
  profesorJefeId: z.string().optional(),
});

export async function crearCurso(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'curso.gestionar');

  const parsed = esquemaCurso.safeParse({
    periodoId: formData.get('periodoId'),
    nivel: formData.get('nivel'),
    letra: formData.get('letra'),
    profesorJefeId: formData.get('profesorJefeId') || undefined,
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { periodoId, nivel, profesorJefeId } = parsed.data;
  const letra = parsed.data.letra.toUpperCase();

  // El período debe pertenecer al colegio de la sesión.
  const periodo = await prisma.periodoEscolar.findFirst({
    where: { id: periodoId, colegioId: sesion.colegioId },
  });
  if (!periodo) return { error: 'El año escolar no pertenece a su establecimiento.' };

  const duplicado = await db.curso.findFirst({ where: { periodoId, nivel, letra } });
  if (duplicado) return { error: `El curso ${nombreCurso(nivel, letra)} ya existe en ${periodo.anio}.` };

  // El profesor jefe, si se indica, debe ser un usuario del mismo colegio.
  if (profesorJefeId) {
    const docente = await db.usuario.findFirst({ where: { id: profesorJefeId, deletedAt: null } });
    if (!docente) return { error: 'El profesor jefe seleccionado no es válido.' };
  }

  const curso = await db.curso.create({
    data: {
      // El colegioId se indica para satisfacer los tipos; la extensión de tenant
      // lo sobrescribe con el de la sesión, así que no puede falsearse.
      colegioId: sesion.colegioId,
      periodoId,
      nivel,
      letra,
      nombre: nombreCurso(nivel, letra),
      profesorJefeId: profesorJefeId || null,
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_CURSO',
    entidad: 'Curso',
    entidadId: curso.id,
    detalles: { nombre: curso.nombre, anio: periodo.anio },
  });

  revalidatePath('/admin/cursos');
  return { exito: `Curso ${curso.nombre} creado para ${periodo.anio}.` };
}

/**
 * Clona la estructura de cursos de un año a otro. Útil al abrir el año
 * siguiente antes de ejecutar la promoción.
 */
export async function clonarCursos(periodoOrigenId: string, periodoDestinoId: string) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'curso.gestionar');

  const [origen, destino] = await Promise.all([
    prisma.periodoEscolar.findFirst({ where: { id: periodoOrigenId, colegioId: sesion.colegioId } }),
    prisma.periodoEscolar.findFirst({ where: { id: periodoDestinoId, colegioId: sesion.colegioId } }),
  ]);
  if (!origen || !destino) throw new Error('Año escolar inválido.');

  const cursosOrigen = await db.curso.findMany({ where: { periodoId: periodoOrigenId } });
  const existentes = await db.curso.findMany({ where: { periodoId: periodoDestinoId } });
  const yaExiste = new Set(existentes.map((c) => `${c.nivel}-${c.letra}`));

  const aCrear = cursosOrigen
    .filter((c) => !yaExiste.has(`${c.nivel}-${c.letra}`))
    .map((c) => ({
      colegioId: sesion.colegioId,
      periodoId: periodoDestinoId,
      nivel: c.nivel,
      letra: c.letra,
      nombre: c.nombre,
      profesorJefeId: c.profesorJefeId,
    }));

  if (aCrear.length > 0) {
    await prisma.curso.createMany({ data: aCrear });
  }

  revalidatePath('/admin/cursos');
  return aCrear.length;
}
