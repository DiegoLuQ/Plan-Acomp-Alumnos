import { getContexto, getPeriodoActivo } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import type {
  DimensionConCatalogo,
  EstudianteOpcion,
  ResponsableOpcion,
  UsuarioOpcion,
} from '@/components/pautas/tipos';

/**
 * Carga todo lo que el diseñador de pautas necesita para renderizarse.
 * Se comparte entre las páginas de creación y edición.
 */
export async function cargarCatalogosPauta(): Promise<{
  estudiantes: EstudianteOpcion[];
  dimensiones: DimensionConCatalogo[];
  responsables: ResponsableOpcion[];
  usuarios: UsuarioOpcion[];
}> {
  const { sesion, db } = await getContexto();
  const periodo = await getPeriodoActivo();

  const [matriculas, dimensiones, responsables, usuarios] = await Promise.all([
    periodo
      ? db.matricula.findMany({
          where: { periodoId: periodo.id, estado: 'VIGENTE', estudiante: { deletedAt: null } },
          include: {
            estudiante: {
              select: { id: true, rut: true, nombres: true, apellidos: true, estado: true },
            },
          },
          orderBy: { estudiante: { apellidos: 'asc' } },
        })
      : Promise.resolve([]),

    // Catálogo global + las estrategias propias de este colegio, menos las
    // oficiales que el colegio ocultó en Administración → Estrategias.
    prisma.dimension.findMany({
      orderBy: { orden: 'asc' },
      include: {
        catalogo: {
          where: {
            activo: true,
            OR: [{ colegioId: null }, { colegioId: sesion.colegioId }],
            ocultaEn: { none: { colegioId: sesion.colegioId } },
          },
          orderBy: { orden: 'asc' },
          select: { id: true, titulo: true },
        },
      },
    }),

    prisma.responsableCatalogo.findMany({
      where: {
        activo: true,
        OR: [{ colegioId: null }, { colegioId: sesion.colegioId }],
        ocultoEn: { none: { colegioId: sesion.colegioId } },
      },
      orderBy: { orden: 'asc' },
      select: { id: true, nombre: true },
    }),

    db.usuario.findMany({
      where: {
        deletedAt: null,
        estado: 'ACTIVO',
        id: { not: sesion.usuarioId },
        rol: { in: ['DOCENTE', 'ESPECIALISTA', 'ADMIN', 'SUPERADMIN'] },
        persona: { deletedAt: null },
      },
      orderBy: { persona: { nombre: 'asc' } },
      select: { id: true, rol: true, persona: { select: { nombre: true } } },
    }),
  ]);

  return {
    estudiantes: matriculas
      .filter((m) => m.estudiante.estado === 'ACTIVO')
      .map((m) => ({
        id: m.estudiante.id,
        rut: m.estudiante.rut,
        nombres: m.estudiante.nombres,
        apellidos: m.estudiante.apellidos,
        cursoTexto: m.cursoTexto,
        promedioFinal: m.promedioFinal,
        porcentajeAsistencia: m.porcentajeAsistencia,
      })),
    dimensiones: dimensiones.map((d) => ({
      id: d.id,
      codigo: d.codigo,
      nombre: d.nombre,
      color: d.color,
      catalogo: d.catalogo,
    })),
    responsables,
    usuarios: usuarios.map((u) => ({ id: u.id, nombre: u.persona.nombre, rol: u.rol })),
  };
}
