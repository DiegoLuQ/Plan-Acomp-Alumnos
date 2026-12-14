import { getPeriodoActivo, type Sesion } from '@/lib/session';
import { esSuperadmin } from '@/lib/permisos';
import { prisma } from '@/lib/prisma';
import { colegiosAdministrablesPor } from './admin/usuarios/alta';

/*
 * Selector de colegio de las pantallas de consulta (/, /pautas, /seguimiento).
 *
 * 🔒 Es la "ruta de lectura explícita y auditada" que exige CLAUDE.md para mirar
 * fuera del colegio activo: siempre UN colegio a la vez, elegido entre los que
 * la persona tiene a cargo, y cada página que muestra datos de otro colegio
 * filtra `colegioId` a mano con el cliente base y registra la consulta en la
 * auditoría. El cliente tenant no se afloja.
 */

type ColegioOpcion = { id: string; nombre: string };

/**
 * Otros colegios (distintos del de la sesión) que la persona puede consultar:
 *  - ADMIN / SUPERADMIN: los que administra (`colegiosAdministrablesPor`).
 *  - DIRECTIVO: aquellos donde también es directivo vigente.
 *  - Resto: ninguno (docentes y especialistas son de un solo colegio).
 */
export async function colegiosConsultablesPor(sesion: Sesion): Promise<ColegioOpcion[]> {
  if (sesion.rol === 'ADMIN' || esSuperadmin(sesion.rol)) return colegiosAdministrablesPor(sesion);
  if (sesion.rol !== 'DIRECTIVO') return [];
  return prisma.colegio.findMany({
    where: {
      activo: true,
      id: { not: sesion.colegioId },
      usuarios: {
        some: {
          personaId: sesion.personaId,
          deletedAt: null,
          estado: 'ACTIVO',
          rol: 'DIRECTIVO',
        },
      },
    },
    orderBy: { nombre: 'asc' },
    select: { id: true, nombre: true },
  });
}

/**
 * Resuelve el colegio pedido en `?colegio=` y su año escolar.
 *
 * 🔒 Un id que no esté entre las opciones se ignora y se vuelve al colegio de la
 * sesión. Con `permitirOtros: false` solo existe el colegio actual.
 * El período del colegio actual es el elegido en el header (cookie validada);
 * el de otro colegio, su año activo.
 */
export async function resolverColegioConsulta(
  sesion: Sesion,
  solicitado: string | undefined,
  permitirOtros: boolean,
) {
  const actual = await prisma.colegio.findFirst({
    where: { id: sesion.colegioId },
    select: { id: true, nombre: true },
  });
  const opciones: ColegioOpcion[] = [
    ...(actual ? [actual] : []),
    ...(permitirOtros ? await colegiosConsultablesPor(sesion) : []),
  ];
  const colegio = opciones.find((c) => c.id === solicitado) ?? actual;
  const esOtroColegio = Boolean(colegio && colegio.id !== sesion.colegioId);

  const periodo = !colegio
    ? null
    : esOtroColegio
      ? await prisma.periodoEscolar.findFirst({ where: { colegioId: colegio.id, activo: true } })
      : await getPeriodoActivo();

  return { colegio, opciones, esOtroColegio, periodo };
}

/**
 * Filtro "Año" de los listados de pautas. El año escolar es solo un dato de la
 * pauta: por defecto se muestran TODOS los años, y `?anio=2026` acota a uno.
 * 🔒 El año pedido se busca entre los períodos del colegio que se está mirando;
 * cualquier otro valor se ignora (equivale a "todos").
 */
export async function filtroAnio(colegioId: string, solicitado: string | undefined) {
  const anios = await prisma.periodoEscolar.findMany({
    where: { colegioId },
    orderBy: { anio: 'desc' },
    select: { id: true, anio: true },
  });
  const elegido = anios.find((a) => String(a.anio) === solicitado) ?? null;
  return {
    anios,
    elegido,
    /** Se suma al `where` de PautaAcompanamiento. */
    where: elegido ? { periodoId: elegido.id } : {},
    /** Para textos: "2026" o "todos los años". */
    etiqueta: elegido ? `${elegido.anio}` : 'todos los años',
  };
}
