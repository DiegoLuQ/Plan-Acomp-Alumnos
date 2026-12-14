import Link from 'next/link';
import { ClipboardList, Plus, Search, Eye, Printer, FileCheck } from 'lucide-react';
import { EstadoPauta, type Prisma } from '@prisma/client';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card, EstadoVacio, Input, Select } from '@/components/ui';
import { getContexto } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { puede } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { COLOR_ESTADO_PAUTA, ETIQUETA_ESTADO_PAUTA, formatearFecha } from '@/lib/utils';
import { BotonEliminarPauta } from './boton-eliminar-pauta';
import { alcancePautas, participaEn, veTodasLasPautas } from './permisos-pauta';
import { filtroAnio, resolverColegioConsulta } from '../colegio-consulta';

export const metadata = { title: 'Pautas' };

export default async function PautasPage({
  searchParams,
}: {
  searchParams: { colegio?: string; anio?: string; q?: string; estado?: string; curso?: string };
}) {
  const { sesion, db } = await getContexto();
  // El directivo con más de un colegio a cargo elige cuál mirar (uno a la vez).
  // Al resto solo se le ofrece el colegio de la sesión.
  const { colegio, opciones, esOtroColegio, periodo } = await resolverColegioConsulta(
    sesion,
    searchParams.colegio,
    veTodasLasPautas(sesion.rol),
  );

  if (!colegio || !periodo) {
    return (
      <Contenedor>
        <EncabezadoPagina titulo="Pautas" />
        <Alerta tipo="advertencia">
          {esOtroColegio ? (
            `${colegio?.nombre ?? 'Este establecimiento'} todavía no tiene un año escolar activo.`
          ) : (
            <>
              Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
            </>
          )}
        </Alerta>
      </Contenedor>
    );
  }

  // Otro colegio = solo lectura: nada de crear, eliminar ni entrar a la pauta.
  const puedeEliminar = !esOtroColegio && puede(sesion, 'pauta.eliminar');
  const puedeCrear = !esOtroColegio && puede(sesion, 'pauta.crear') && !periodo.cerrado;
  const q = searchParams.q?.trim();
  const estadoFiltro = searchParams.estado as EstadoPauta | undefined;
  const cursoFiltro = searchParams.curso;
  // El año es solo un dato de la pauta: por defecto, todos los años.
  const anio = await filtroAnio(colegio.id, searchParams.anio);

  // El directivo ve todas las pautas del colegio; el resto, solo las que creó o co-crea.
  const where: Prisma.PautaAcompanamientoWhereInput = {
    // 🔒 Explícito: para otro colegio se lee con el cliente base (ver colegio-consulta.ts).
    colegioId: colegio.id,
    deletedAt: null,
    ...anio.where,
    ...alcancePautas(sesion),
    ...(estadoFiltro && Object.values(EstadoPauta).includes(estadoFiltro)
      ? { estado: estadoFiltro }
      : {}),
    ...(cursoFiltro ? { cursoTexto: cursoFiltro } : {}),
    ...(q
      ? {
          estudiante: {
            OR: [
              { nombres: { contains: q } },
              { apellidos: { contains: q } },
              { rut: { contains: q.replace(/[.\s]/g, '') } },
            ],
          },
        }
      : {}),
  };
  const cliente = esOtroColegio ? prisma : db;

  const [pautas, cursos] = await Promise.all([
    cliente.pautaAcompanamiento.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 150,
      include: {
        estudiante: { select: { id: true, nombres: true, apellidos: true } },
        creador: { select: { persona: { select: { nombre: true } } } },
        coCreadores: { select: { usuarioId: true } },
        periodo: { select: { anio: true } },
        _count: { select: { estrategiasSeleccionadas: true, coCreadores: true } },
      },
    }),
    // Cursos con pautas visibles (el curso que tenía el estudiante al crearla),
    // del año elegido o de todos: no los cursos de un solo año.
    cliente.pautaAcompanamiento.findMany({
      where: { colegioId: colegio.id, deletedAt: null, ...anio.where, ...alcancePautas(sesion) },
      distinct: ['cursoTexto'],
      orderBy: { cursoTexto: 'asc' },
      select: { cursoTexto: true },
    }),
  ]);

  if (esOtroColegio) {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CONSULTAR_PAUTAS',
      entidad: 'Colegio',
      entidadId: colegio.id,
      detalles: { colegio: colegio.nombre, anio: anio.etiqueta, pantalla: '/pautas', pautas: pautas.length },
    });
  }

  /** Enlace de solo lectura: la pauta de otro colegio se abre en el modal de /seguimiento. */
  const urlVer = (id: string) =>
    esOtroColegio ? `/seguimiento?colegio=${colegio.id}&ver=${id}` : `/pautas/${id}`;

  return (
    <Contenedor>
      <EncabezadoPagina
        titulo="Pautas de acompañamiento"
        descripcion={`${colegio.nombre} · ${anio.elegido ? `Año ${anio.elegido.anio}` : 'Todos los años'}.`}
        acciones={
          puedeCrear ? (
            <Link href="/pautas/crear">
              <Button>
                <Plus className="w-4 h-4" />
                Crear pauta
              </Button>
            </Link>
          ) : null
        }
      />

      <Card className="mb-4">
        <form className="p-4 flex flex-col sm:flex-row gap-3">
          {opciones.length > 1 && (
            <Select name="colegio" defaultValue={colegio.id} className="sm:w-56" aria-label="Colegio">
              {opciones.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {c.id === sesion.colegioId ? ' (actual)' : ''}
                </option>
              ))}
            </Select>
          )}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Buscar por estudiante o RUT..."
              className="pl-9"
            />
          </div>
          <Select name="anio" defaultValue={anio.elegido ? String(anio.elegido.anio) : ''} className="sm:w-36" aria-label="Año">
            <option value="">Todos los años</option>
            {anio.anios.map((a) => (
              <option key={a.id} value={a.anio}>
                {a.anio}
              </option>
            ))}
          </Select>
          <Select name="estado" defaultValue={estadoFiltro} className="sm:w-40">
            <option value="">Todos los estados</option>
            {Object.values(EstadoPauta).map((e) => (
              <option key={e} value={e}>
                {ETIQUETA_ESTADO_PAUTA[e]}
              </option>
            ))}
          </Select>
          <Select name="curso" defaultValue={cursoFiltro} className="sm:w-36">
            <option value="">Todos los cursos</option>
            {cursos.map((c) => (
              <option key={c.cursoTexto} value={c.cursoTexto}>
                {c.cursoTexto}
              </option>
            ))}
          </Select>
          <Button type="submit" variante="contorno">
            Filtrar
          </Button>
        </form>
      </Card>

      {esOtroColegio && (
        <div className="mb-4">
          <Alerta tipo="info">
            Está viendo las pautas de <strong>{colegio.nombre}</strong> en modo lectura. Esta
            consulta queda registrada en la auditoría.
          </Alerta>
        </div>
      )}

      <Card>
        {pautas.length === 0 ? (
          <EstadoVacio
            icono={<ClipboardList className="w-10 h-10" />}
            titulo={
              q || estadoFiltro || cursoFiltro || anio.elegido
                ? 'Sin resultados'
                : 'Aún no hay pautas'
            }
            descripcion={
              q || estadoFiltro || cursoFiltro || anio.elegido
                ? 'Pruebe con otros criterios de búsqueda.'
                : puedeCrear
                  ? 'Cree la primera pauta de acompañamiento del año.'
                  : `Aún no hay pautas en ${colegio.nombre} este año.`
            }
            accion={
              !q && puedeCrear ? (
                <Link href="/pautas/crear">
                  <Button>
                    <Plus className="w-4 h-4" />
                    Crear pauta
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
                  <th className="px-5 py-3">Año</th>
                  <th className="px-5 py-3">Curso</th>
                  <th className="px-5 py-3">Estrategias</th>
                  <th className="px-5 py-3">Creador</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Actualizada</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pautas.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <Link
                        href={urlVer(p.id)}
                        className="font-medium text-slate-900 hover:text-blue-800"
                      >
                        {p.estudiante.apellidos}, {p.estudiante.nombres}
                      </Link>
                      {p.riesgoRepitencia && (
                        <Badge className="ml-2 bg-red-50 text-red-800 ring-red-600/20">
                          Riesgo
                        </Badge>
                      )}
                      {p.estudianteRepite && (
                        <Badge className="ml-2 bg-amber-50 text-amber-800 ring-amber-600/20">
                          Repite
                        </Badge>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-600 tabular-nums">{p.periodo.anio}</td>
                    <td className="px-5 py-3 text-slate-600">{p.cursoTexto}</td>
                    <td className="px-5 py-3 text-slate-600 tabular-nums">
                      {p._count.estrategiasSeleccionadas}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {p.creador.persona.nombre}
                      {p._count.coCreadores > 0 && (
                        <span className="text-slate-400 ml-1">
                          +{p._count.coCreadores}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge className={COLOR_ESTADO_PAUTA[p.estado]}>
                          {ETIQUETA_ESTADO_PAUTA[p.estado]}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-500 tabular-nums">
                      {formatearFecha(p.updatedAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={urlVer(p.id)}
                          title="Ver detalle de la pauta"
                          className="p-1.5 rounded text-slate-500 hover:text-blue-800 hover:bg-blue-50 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        {!esOtroColegio && (
                        <Link
                          href={`/pautas/${p.id}/imprimir`}
                          title="Imprimir pauta de acompañamiento"
                          className="p-1.5 rounded text-slate-500 hover:text-blue-800 hover:bg-blue-50 transition-colors"
                        >
                          <Printer className="w-4 h-4" />
                        </Link>
                        )}
                        {/* La carta de compromiso se edita: solo quien participa en la pauta. */}
                        {!esOtroColegio && participaEn(p, sesion.usuarioId) && (
                        <Link
                          href={`/pautas/${p.id}/compromiso`}
                          title="Generar Carta de Compromiso Familia - Colegio (Anexo 7)"
                          className="p-1.5 rounded text-blue-700 bg-blue-50 hover:bg-blue-100 hover:text-blue-900 transition-colors"
                        >
                          <FileCheck className="w-4 h-4" />
                        </Link>
                        )}
                        {puedeEliminar && (
                          <BotonEliminarPauta
                            pautaId={p.id}
                            estudiante={`${p.estudiante.nombres} ${p.estudiante.apellidos}`}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Contenedor>
  );
}
