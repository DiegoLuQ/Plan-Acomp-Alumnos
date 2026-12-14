import { prisma } from './prisma';

/*
 * Correo de cada responsable de una pauta, para avisarle cuando se lo asigna.
 *
 *  - Responsable normal: el correo que el colegio le configuró en
 *    Administración → Estrategias → Responsables (`ResponsableContacto`).
 *  - "Profesor Jefe" (`esProfesorJefe`): el correo del profesor jefe del curso
 *    en que el estudiante está matriculado ese año. No se configura a mano.
 *
 * 🔒 Lee con el cliente base y filtra `colegioId` a mano en cada consulta: se
 * llama desde la lógica de la pauta con el colegio de la sesión.
 */

export type OrigenCorreo = 'configurado' | 'profesorJefe';

export interface CorreoResponsable {
  responsableId: string;
  nombre: string;
  /** null = no hay a quién avisar (sin correo configurado o curso sin profesor jefe). */
  email: string | null;
  origen: OrigenCorreo;
}

export async function correosDeResponsables(opts: {
  colegioId: string;
  responsableIds: string[];
  estudianteId: string;
  periodoId: string;
}): Promise<CorreoResponsable[]> {
  const { colegioId, estudianteId, periodoId } = opts;
  const ids = [...new Set(opts.responsableIds)];
  if (ids.length === 0) return [];

  const responsables = await prisma.responsableCatalogo.findMany({
    // Solo oficiales o propios de este colegio.
    where: { id: { in: ids }, OR: [{ colegioId: null }, { colegioId }] },
    select: {
      id: true,
      nombre: true,
      esProfesorJefe: true,
      contactos: { where: { colegioId }, select: { email: true } },
    },
  });

  const necesitaJefe = responsables.some((r) => r.esProfesorJefe);
  const correoJefe = necesitaJefe
    ? await correoProfesorJefe({ colegioId, estudianteId, periodoId })
    : null;

  return responsables.map((r) =>
    r.esProfesorJefe
      ? { responsableId: r.id, nombre: r.nombre, email: correoJefe, origen: 'profesorJefe' }
      : {
          responsableId: r.id,
          nombre: r.nombre,
          email: r.contactos[0]?.email ?? null,
          origen: 'configurado',
        },
  );
}

/** Correo del profesor jefe del curso del estudiante ese año, si lo tiene y su cuenta está vigente. */
async function correoProfesorJefe(opts: {
  colegioId: string;
  estudianteId: string;
  periodoId: string;
}): Promise<string | null> {
  const matricula = await prisma.matricula.findFirst({
    where: { ...opts, estado: 'VIGENTE' },
    select: {
      curso: {
        select: {
          profesorJefe: {
            select: { deletedAt: true, estado: true, persona: { select: { email: true, deletedAt: true } } },
          },
        },
      },
    },
  });
  const jefe = matricula?.curso.profesorJefe;
  if (!jefe || jefe.deletedAt || jefe.estado !== 'ACTIVO' || jefe.persona.deletedAt) return null;
  return jefe.persona.email;
}
