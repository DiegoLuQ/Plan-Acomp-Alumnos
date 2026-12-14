import Link from 'next/link';
import { Eye, GraduationCap, Plus, Upload, Search } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card, EstadoVacio, Input, Select } from '@/components/ui';
import { getContexto, getPeriodoActivo } from '@/lib/session';
import { puede } from '@/lib/permisos';
import { formatearRut } from '@/lib/rut';
import { ETIQUETA_ESTADO_ESTUDIANTE } from '@/lib/utils';
import { BotonEliminarEstudiante, EliminarTodos, ImportarCentral } from './acciones-estudiantes';
import { FichaEstudiante, type SeccionFicha } from './ficha-estudiante';

export const metadata = { title: 'Estudiantes' };

const COLOR_ESTADO: Record<string, string> = {
  ACTIVO: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  RETIRADO: 'bg-red-50 text-red-800 ring-red-600/20',
  TRASLADADO: 'bg-orange-50 text-orange-800 ring-orange-600/20',
  EGRESADO: 'bg-violet-50 text-violet-800 ring-violet-600/20',
  SUSPENDIDO: 'bg-amber-50 text-amber-800 ring-amber-600/20',
};

export default async function EstudiantesPage({
  searchParams,
}: {
  searchParams: {
    q?: string;
    curso?: string;
    /** Estudiante abierto en el modal "Ver" (pautas, carta y bitácora). */
    ficha?: string;
    /** Pauta elegida dentro del modal, si el estudiante tiene varias. */
    fpauta?: string;
    /** Pestaña del modal. */
    fsec?: string;
  };
}) {
  const { sesion, db } = await getContexto();
  const periodo = await getPeriodoActivo();

  if (!periodo) {
    return (
      <Contenedor>
        <EncabezadoPagina titulo="Estudiantes" />
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
        </Alerta>
      </Contenedor>
    );
  }

  const q = searchParams.q?.trim();
  const cursoFiltro = searchParams.curso;

  const [estudiantes, cursos] = await Promise.all([
    db.estudiante.findMany({
      where: {
        deletedAt: null,
        ...(q
          ? {
              OR: [
                { nombres: { contains: q } },
                { apellidos: { contains: q } },
                { rut: { contains: q.replace(/[.\s]/g, '') } },
              ],
            }
          : {}),
        ...(cursoFiltro
          ? { matriculas: { some: { cursoId: cursoFiltro, periodoId: periodo.id } } }
          : {}),
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
      take: 200,
      include: {
        matriculas: {
          where: { periodoId: periodo.id },
          select: { cursoTexto: true, estado: true, numeroLista: true },
        },
        _count: { select: { pautas: { where: { periodoId: periodo.id, deletedAt: null } } } },
      },
    }),
    db.curso.findMany({
      where: { periodoId: periodo.id },
      orderBy: [{ nivel: 'asc' }, { letra: 'asc' }],
      select: { id: true, nombre: true },
    }),
  ]);

  const puedeGestionar = puede(sesion, 'estudiante.gestionar');
  const puedeEliminar = puede(sesion, 'estudiante.eliminar');
  const totalEstudiantes = puedeEliminar ? await db.estudiante.count({ where: { deletedAt: null } }) : 0;

  /** URL de esta vista conservando filtros y modal; `null` quita el parámetro. */
  const urlCon = (cambios: Record<string, string | null>) => {
    const valores: Record<string, string | undefined> = {
      q,
      curso: cursoFiltro,
      ficha: searchParams.ficha,
      fpauta: searchParams.fpauta,
      fsec: searchParams.fsec,
    };
    for (const [k, v] of Object.entries(cambios)) valores[k] = v ?? undefined;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(valores)) if (v) params.set(k, v);
    const texto = params.toString();
    return texto ? `/estudiantes?${texto}` : '/estudiantes';
  };
  const seccionFicha: SeccionFicha =
    searchParams.fsec === 'carta' || searchParams.fsec === 'bitacora' ? searchParams.fsec : 'pauta';

  return (
    <Contenedor>
      <EncabezadoPagina
        titulo="Estudiantes"
        descripcion={`Nómina del año escolar ${periodo.anio}.`}
        acciones={
          puedeGestionar ? (
            <>
              {puedeEliminar && <EliminarTodos cantidad={totalEstudiantes} />}
              {puede(sesion, 'estudiante.importar') && <ImportarCentral />}
              {puede(sesion, 'estudiante.importar') && (
                <Link href="/estudiantes/importar">
                  <Button variante="contorno">
                    <Upload className="w-4 h-4" />
                    Importar
                  </Button>
                </Link>
              )}
              <Link href="/estudiantes/nuevo">
                <Button>
                  <Plus className="w-4 h-4" />
                  Nuevo estudiante
                </Button>
              </Link>
            </>
          ) : null
        }
      />

      <Card className="mb-4">
        <form className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Buscar por nombre, apellido o RUT..."
              className="pl-9"
            />
          </div>
          <Select name="curso" defaultValue={cursoFiltro} className="sm:w-44">
            <option value="">Todos los cursos</option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Select>
          <Button type="submit" variante="contorno">
            Filtrar
          </Button>
        </form>
      </Card>

      <Card>
        {estudiantes.length === 0 ? (
          <EstadoVacio
            icono={<GraduationCap className="w-10 h-10" />}
            titulo={q || cursoFiltro ? 'Sin resultados' : 'No hay estudiantes registrados'}
            descripcion={
              q || cursoFiltro
                ? 'Pruebe con otros criterios de búsqueda.'
                : 'Importe la nómina desde Excel o cree los estudiantes uno a uno.'
            }
            accion={
              !q && !cursoFiltro && puede(sesion, 'estudiante.importar') ? (
                <Link href="/estudiantes/importar">
                  <Button>
                    <Upload className="w-4 h-4" />
                    Importar nómina
                  </Button>
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Estudiante</th>
                  <th className="px-5 py-3">RUT</th>
                  <th className="px-5 py-3">Curso {periodo.anio}</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3 text-right">Pautas</th>
                  <th className="px-3 py-3 w-16" />
                  {puedeEliminar && <th className="px-3 py-3 w-10" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estudiantes.map((e) => {
                  const matricula = e.matriculas[0];
                  return (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <Link
                          href={`/estudiantes/${e.id}`}
                          className="font-medium text-slate-900 hover:text-blue-800"
                        >
                          {e.apellidos}, {e.nombres}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {formatearRut(e.rut)}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {matricula ? (
                          <>
                            {matricula.cursoTexto}
                            {matricula.numeroLista && (
                              <span className="text-slate-400 ml-1.5">
                                (n° {matricula.numeroLista})
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400">Sin matrícula</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <Badge className={COLOR_ESTADO[e.estado]}>
                          {ETIQUETA_ESTADO_ESTUDIANTE[e.estado]}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-slate-600">
                        {e._count.pautas}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={urlCon({ ficha: e.id, fpauta: null, fsec: null })}
                          scroll={false}
                          title="Ver pautas, carta de compromiso y bitácora"
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 hover:text-blue-900"
                        >
                          <Eye className="w-4 h-4" />
                          Ver
                        </Link>
                      </td>
                      {puedeEliminar && (
                        <td className="px-3 py-3 text-right">
                          <BotonEliminarEstudiante
                            estudianteId={e.id}
                            nombre={`${e.nombres} ${e.apellidos}`}
                            pautas={e._count.pautas}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {searchParams.ficha && (
        <FichaEstudiante
          db={db}
          sesion={sesion}
          estudianteId={searchParams.ficha}
          pautaId={searchParams.fpauta}
          seccion={seccionFicha}
          urlCon={urlCon}
        />
      )}

      {estudiantes.length === 200 && (
        <p className="text-xs text-slate-500 mt-3 text-center">
          Se muestran los primeros 200 resultados. Refine la búsqueda para ver más.
        </p>
      )}
    </Contenedor>
  );
}
