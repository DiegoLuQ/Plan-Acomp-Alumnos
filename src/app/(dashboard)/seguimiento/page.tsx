import Link from 'next/link';
import { Activity, ClipboardList, Eye, Filter, Search, X } from 'lucide-react';
import { EstadoEstrategia, type Prisma, type Rol } from '@prisma/client';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, BarraAvance, Badge, Button, Card, EstadoVacio, Input, Paginacion, Select } from '@/components/ui';
import { getContexto } from '@/lib/session';
import { formatearRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';
import { esSuperadmin } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import {
  COLOR_ESTADO_ESTRATEGIA,
  COLOR_ESTADO_PAUTA,
  ETIQUETA_ESTADO_ESTRATEGIA,
  ETIQUETA_ESTADO_PAUTA,
  ETIQUETA_TEMPORALIDAD,
  estiloDimension,
  formatearFecha,
  formatearFechaHora,
} from '@/lib/utils';
import { ModalPauta } from './modal-pauta';
import { calcularAvance, soloParticipante, veTodasLasPautas } from '../pautas/permisos-pauta';
import { filtroAnio, resolverColegioConsulta } from '../colegio-consulta';

export const metadata = { title: 'Seguimiento' };

/*
 * Bitácora de seguimiento consolidada. Todos los roles del panel la ven, con
 * distinto alcance:
 *
 *  - Docente / Especialista: solo las pautas que crearon o co-crean.
 *  - Directivo: todo el seguimiento de su colegio, en modo lectura; si es
 *    directivo en más de un colegio, con selector entre ellos.
 *  - Administrador / Superadministrador: todo el seguimiento, con selector de
 *    colegio entre los que administra.
 *
 * 🔒 `SeguimientoEstrategia` no tiene `colegioId` ni está en MODELOS_TENANT, así
 * que el colegio se filtra a mano por `estrategiaPauta.pauta.colegioId`. Para el
 * colegio de la sesión ese id sale de la sesión; para otro colegio, solo si
 * figura en `colegiosConsultablesPor` — y esa lectura se audita, porque es
 * la "ruta de lectura explícita y auditada" que exige CLAUDE.md para mirar
 * fuera del colegio activo. Siempre se mira UN colegio a la vez.
 */

type Alcance = 'propias' | 'colegio' | 'colegios';

/** Filas por página en cada tabla. */
const POR_PAGINA = 15;

function numeroPagina(valor: string | undefined): number {
  const n = Number.parseInt(valor ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function alcanceDe(rol: Rol): Alcance {
  if (rol === 'ADMIN' || esSuperadmin(rol)) return 'colegios';
  if (rol === 'DIRECTIVO' || rol === 'ASISTENTE_UTP') return 'colegio';
  return 'propias';
}

const DESCRIPCION_ALCANCE: Record<Alcance, string> = {
  propias: 'Seguimiento de las pautas que usted creó o en las que es co-creador.',
  colegio: 'Todo el seguimiento del establecimiento elegido (solo lectura).',
  colegios: 'Todo el seguimiento del establecimiento elegido.',
};

export default async function SeguimientoGeneralPage({
  searchParams,
}: {
  searchParams: {
    colegio?: string;
    /** Año de las pautas; sin él, todos los años. */
    anio?: string;
    q?: string;
    estado?: string;
    /** Pauta seleccionada: filtra las anotaciones. */
    pauta?: string;
    /** Pauta abierta en el modal "Ver pauta" (solo lectura). */
    ver?: string;
    /** Página de la tabla de pautas. */
    pp?: string;
    /** Página de la tabla de anotaciones. */
    pa?: string;
  };
}) {
  const { sesion } = await getContexto();
  const alcance = alcanceDe(sesion.rol);

  // ─── Colegio a mirar (uno a la vez) y su año escolar ───
  const { colegio, opciones, esOtroColegio, periodo } = await resolverColegioConsulta(
    sesion,
    searchParams.colegio,
    alcance !== 'propias',
  );

  if (!colegio || !periodo) {
    return (
      <Contenedor>
        <EncabezadoPagina titulo="Seguimiento" />
        <Alerta tipo="advertencia">Este establecimiento todavía no tiene un año escolar activo.</Alerta>
      </Contenedor>
    );
  }

  // El año es solo un dato de la pauta: por defecto, todos los años.
  const anio = await filtroAnio(colegio.id, searchParams.anio);
  const q = searchParams.q?.trim();
  const estadoFiltro = Object.values(EstadoEstrategia).includes(searchParams.estado as EstadoEstrategia)
    ? (searchParams.estado as EstadoEstrategia)
    : undefined;

  const filtroPauta: Prisma.PautaAcompanamientoWhereInput = {
    colegioId: colegio.id,
    deletedAt: null,
    ...anio.where,
    ...(alcance === 'propias' ? soloParticipante(sesion.usuarioId) : {}),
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

  // ─── Pauta seleccionada ───
  // 🔒 Se busca DENTRO de `filtroPauta`: un id fuera del alcance del usuario (otro
  // colegio, una pauta ajena para un docente) simplemente no se encuentra.
  const seleccionada = searchParams.pauta
    ? await prisma.pautaAcompanamiento.findFirst({
        where: { ...filtroPauta, id: searchParams.pauta },
        select: { id: true, cursoTexto: true, estudiante: { select: { nombres: true, apellidos: true } } },
      })
    : null;

  // ─── Pauta abierta en el modal ───
  // 🔒 Igual que la seleccionada: se busca dentro de `filtroPauta`, así que un id
  // fuera del alcance no se encuentra. Solo lectura y sin `contenido` de documentos.
  const vista = searchParams.ver
    ? await prisma.pautaAcompanamiento.findFirst({
        where: { ...filtroPauta, id: searchParams.ver },
        select: {
          id: true,
          estado: true,
          cursoTexto: true,
          objetivoGeneral: true,
          riesgoRepitencia: true,
          estudianteRepite: true,
          promovidoSinCondiciones: true,
          periodo: { select: { anio: true } },
          promedioFinal: true,
          porcentajeAsistencia: true,
          asignaturasReprobadas: true,
          createdAt: true,
          fechaFinalizacion: true,
          creadorId: true,
          estudiante: { select: { rut: true, nombres: true, apellidos: true } },
          creador: { select: { persona: { select: { nombre: true } } } },
          coCreadores: {
            select: { usuarioId: true, usuario: { select: { persona: { select: { nombre: true } } } } },
          },
          estrategiasSeleccionadas: {
            orderBy: { orden: 'asc' },
            select: {
              id: true,
              titulo: true,
              observacion: true,
              temporalidad: true,
              temporalidadDetalle: true,
              responsablesOtros: true,
              dimension: { select: { codigo: true, nombre: true, color: true } },
              responsables: { select: { responsable: { select: { nombre: true } } } },
              seguimientos: {
                orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { estado: true, fecha: true },
              },
              _count: { select: { seguimientos: true } },
            },
          },
          _count: { select: { documentos: true } },
        },
      })
    : null;

  const filtroAnotaciones: Prisma.SeguimientoEstrategiaWhereInput = {
    estrategiaPauta: { pauta: seleccionada ? { ...filtroPauta, id: seleccionada.id } : filtroPauta },
    ...(estadoFiltro ? { estado: estadoFiltro } : {}),
  };

  // ─── Paginación (15 filas por tabla) ───
  const [totalPautas, totalAnotaciones] = await Promise.all([
    prisma.pautaAcompanamiento.count({ where: filtroPauta }),
    prisma.seguimientoEstrategia.count({ where: filtroAnotaciones }),
  ]);
  const paginasPautas = Math.max(1, Math.ceil(totalPautas / POR_PAGINA));
  const paginasAnotaciones = Math.max(1, Math.ceil(totalAnotaciones / POR_PAGINA));
  const pp = Math.min(numeroPagina(searchParams.pp), paginasPautas);
  const pa = Math.min(numeroPagina(searchParams.pa), paginasAnotaciones);

  /** URL de esta misma vista cambiando solo lo indicado; conserva el resto de los filtros. */
  const urlCon = (cambios: Record<string, string | number | undefined>) => {
    const valores: Record<string, string | number | undefined> = {
      colegio: esOtroColegio ? colegio.id : undefined,
      anio: anio.elegido ? anio.elegido.anio : undefined,
      q,
      estado: estadoFiltro,
      pauta: seleccionada?.id,
      pp,
      pa,
      ...cambios,
    };
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(valores)) {
      if (v === undefined || v === '' || ((k === 'pp' || k === 'pa') && Number(v) === 1)) continue;
      params.set(k, String(v));
    }
    const s = params.toString();
    return s ? `/seguimiento?${s}` : '/seguimiento';
  };

  const registros = await prisma.seguimientoEstrategia.findMany({
    where: filtroAnotaciones,
    orderBy: { fecha: 'desc' },
    skip: (pa - 1) * POR_PAGINA,
    take: POR_PAGINA,
    select: {
      id: true,
      fecha: true,
      estado: true,
      observacion: true,
      evaluador: { select: { persona: { select: { nombre: true } } } },
      estrategiaPauta: {
        select: {
          titulo: true,
          dimension: { select: { codigo: true } },
          pauta: {
            select: {
              id: true,
              cursoTexto: true,
              creadorId: true,
              coCreadores: { select: { usuarioId: true } },
              estudiante: { select: { nombres: true, apellidos: true } },
            },
          },
        },
      },
    },
  });

  // Las pautas en seguimiento, tengan o no anotaciones: una pauta recién creada
  // también debe aparecer (si no, la sección queda vacía hasta la primera anotación).
  const pautas = await prisma.pautaAcompanamiento.findMany({
    where: filtroPauta,
    orderBy: { updatedAt: 'desc' },
    skip: (pp - 1) * POR_PAGINA,
    take: POR_PAGINA,
    select: {
      id: true,
      cursoTexto: true,
      estado: true,
      creadorId: true,
      periodo: { select: { anio: true } },
      coCreadores: { select: { usuarioId: true } },
      estudiante: { select: { nombres: true, apellidos: true } },
      creador: { select: { persona: { select: { nombre: true } } } },
      estrategiasSeleccionadas: {
        select: {
          _count: { select: { seguimientos: true } },
          seguimientos: {
            orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { fecha: true, estado: true },
          },
        },
      },
      _count: { select: { documentos: true } },
    },
  });
  const resumenPautas = pautas.map((p) => {
    const fechas = p.estrategiasSeleccionadas.flatMap((e) => e.seguimientos.map((s) => s.fecha));
    return {
      ...p,
      estrategias: p.estrategiasSeleccionadas.length,
      anotaciones: p.estrategiasSeleccionadas.reduce((n, e) => n + e._count.seguimientos, 0),
      ultima: fechas.length ? new Date(Math.max(...fechas.map((f) => f.getTime()))) : null,
      avance: calcularAvance(
        p.estrategiasSeleccionadas.map((e) => e.seguimientos[0]?.estado ?? null),
        p._count.documentos,
      ),
    };
  });

  if (esOtroColegio) {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CONSULTAR_SEGUIMIENTO',
      entidad: 'Colegio',
      entidadId: colegio.id,
      detalles: {
        colegio: colegio.nombre,
        anio: anio.etiqueta,
        pautas: totalPautas,
        anotaciones: totalAnotaciones,
        ...(seleccionada ? { pautaId: seleccionada.id } : {}),
        ...(vista ? { pautaVista: vista.id } : {}),
      },
    });
  }

  // El enlace a la pauta solo sirve a quien participa en ella (las demás dan 404).
  const participa = (p: { creadorId: string; coCreadores: { usuarioId: string }[] }) =>
    !esOtroColegio &&
    (sesion.rol === 'ASISTENTE_UTP' ||
      p.creadorId === sesion.usuarioId ||
      p.coCreadores.some((c) => c.usuarioId === sesion.usuarioId));

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo="Seguimiento"
        descripcion={`${DESCRIPCION_ALCANCE[alcance]} ${colegio.nombre} · ${anio.elegido ? `Año ${anio.elegido.anio}` : 'Todos los años'}.`}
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
            <Input name="q" defaultValue={q} placeholder="Buscar por estudiante o RUT..." className="pl-9" />
          </div>
          <Select
            name="anio"
            defaultValue={anio.elegido ? String(anio.elegido.anio) : ''}
            className="sm:w-36"
            aria-label="Año"
          >
            <option value="">Todos los años</option>
            {anio.anios.map((a) => (
              <option key={a.id} value={a.anio}>
                {a.anio}
              </option>
            ))}
          </Select>
          <Select name="estado" defaultValue={estadoFiltro} className="sm:w-40" aria-label="Estado">
            <option value="">Anotaciones: todos los estados</option>
            {Object.values(EstadoEstrategia).map((e) => (
              <option key={e} value={e}>
                {ETIQUETA_ESTADO_ESTRATEGIA[e]}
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
            Está viendo el seguimiento de <strong>{colegio.nombre}</strong> en modo lectura. Esta
            consulta queda registrada en la auditoría.
          </Alerta>
        </div>
      )}

      {/* ─────────── Pautas en seguimiento ─────────── */}
      <Card className="mb-6">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900 text-sm">Pautas en seguimiento</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Seleccione una pauta para ver solo sus anotaciones.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{totalPautas}</span>
        </div>
        {resumenPautas.length === 0 ? (
          <EstadoVacio
            icono={<ClipboardList className="w-10 h-10" />}
            titulo={q ? 'Sin resultados' : 'Sin pautas'}
            descripcion={
              q
                ? 'Pruebe con otros criterios de búsqueda.'
                : alcance === 'propias'
                  ? 'Aún no participa en ninguna pauta este año.'
                  : `Aún no hay pautas en ${colegio.nombre} este año.`
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Estudiante</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Avance</th>
                  <th className="px-5 py-3">Estrategias</th>
                  <th className="px-5 py-3">Anotaciones</th>
                  <th className="px-5 py-3">Última anotación</th>
                  <th className="px-5 py-3">Creador</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resumenPautas.map((p) => {
                  const estudiante = `${p.estudiante.apellidos}, ${p.estudiante.nombres}`;
                  const activa = seleccionada?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      aria-selected={activa}
                      className={activa ? 'bg-blue-50 shadow-[inset_3px_0_0_0_#1e40af]' : 'hover:bg-slate-50'}
                    >
                      <td className="px-5 py-3">
                        {participa(p) ? (
                          <Link
                            href={`/pautas/${p.id}/seguimiento`}
                            className="font-medium text-slate-900 hover:text-blue-800"
                          >
                            {estudiante}
                          </Link>
                        ) : (
                          <span className="font-medium text-slate-900">{estudiante}</span>
                        )}
                        <div className="text-xs text-slate-500">
                          {p.cursoTexto} · {p.periodo.anio}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <Badge className={COLOR_ESTADO_PAUTA[p.estado]}>
                          {ETIQUETA_ESTADO_PAUTA[p.estado]}
                        </Badge>
                      </td>
                      <td
                        className="px-5 py-3 w-36"
                        title={`${p.avance.estrategiasCerradas}/${p.avance.totalEstrategias} estrategias finalizadas · ${p.avance.documentos}/3 documentos firmados`}
                      >
                        <BarraAvance porcentaje={p.avance.porcentaje} compacta />
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {p.avance.estrategiasCerradas}/{p.estrategias}
                        <div className="text-xs text-slate-400">finalizadas</div>
                      </td>
                      <td className="px-5 py-3 tabular-nums">
                        {p.anotaciones > 0 ? (
                          <span className="text-slate-700">{p.anotaciones}</span>
                        ) : (
                          <span className="text-amber-700 text-xs">Sin anotaciones</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {p.ultima ? formatearFechaHora(p.ultima) : '—'}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{p.creador.persona.nombre}</td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                        <Link
                          href={urlCon({ ver: p.id })}
                          scroll={false}
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-blue-800"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Ver pauta
                        </Link>
                        <Link
                          href={activa ? urlCon({ pauta: undefined, pa: 1 }) : urlCon({ pauta: p.id, pa: 1 })}
                          scroll={false}
                          className={
                            activa
                              ? 'inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline'
                              : 'inline-flex items-center gap-1 text-xs text-slate-600 hover:text-blue-800'
                          }
                        >
                          {activa ? (
                            <>
                              <X className="w-3.5 h-3.5" />
                              Quitar filtro
                            </>
                          ) : (
                            <>
                              <Filter className="w-3.5 h-3.5" />
                              Ver anotaciones
                            </>
                          )}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Paginacion
              pagina={pp}
              totalPaginas={paginasPautas}
              total={totalPautas}
              porPagina={POR_PAGINA}
              hrefPagina={(n) => urlCon({ pp: n })}
            />
          </div>
        )}
      </Card>

      {/* ─────────── Anotaciones de la bitácora ─────────── */}
      <Card>
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-slate-900 text-sm">
              {seleccionada ? 'Anotaciones de la pauta' : 'Últimas anotaciones'}
            </h2>
            {seleccionada && (
              <Link
                href={urlCon({ pauta: undefined, pa: 1 })}
                scroll={false}
                title="Quitar filtro"
                className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20 hover:bg-blue-100"
              >
                {seleccionada.estudiante.apellidos}, {seleccionada.estudiante.nombres} ·{' '}
                {seleccionada.cursoTexto}
                <X className="w-3 h-3" />
              </Link>
            )}
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{totalAnotaciones}</span>
        </div>
        {registros.length === 0 ? (
          <EstadoVacio
            icono={<Activity className="w-10 h-10" />}
            titulo={q || estadoFiltro ? 'Sin resultados' : 'Sin anotaciones todavía'}
            descripcion={
              q || estadoFiltro
                ? 'Pruebe con otros criterios de búsqueda.'
                : seleccionada
                  ? 'Esta pauta aún no tiene anotaciones. Se registran desde la pauta, en el botón “Seguimiento”.'
                  : 'Las anotaciones aparecen aquí cuando alguien registra avance en la bitácora de una pauta (botón “Seguimiento” dentro de la pauta).'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Estudiante</th>
                  <th className="px-5 py-3">Estrategia</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Observación</th>
                  <th className="px-5 py-3">Registró</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 align-top">
                {registros.map((r) => {
                  const pauta = r.estrategiaPauta.pauta;
                  const estudiante = `${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres}`;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatearFechaHora(r.fecha)}
                      </td>
                      <td className="px-5 py-3">
                        {participa(pauta) ? (
                          <Link
                            href={`/pautas/${pauta.id}/seguimiento`}
                            className="font-medium text-slate-900 hover:text-blue-800"
                          >
                            {estudiante}
                          </Link>
                        ) : (
                          <span className="font-medium text-slate-900">{estudiante}</span>
                        )}
                        <div className="text-xs text-slate-500">{pauta.cursoTexto}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-700 min-w-[12rem]">
                        <span className="text-xs text-slate-400 mr-1">
                          {r.estrategiaPauta.dimension.codigo}
                        </span>
                        {r.estrategiaPauta.titulo}
                      </td>
                      <td className="px-5 py-3">
                        <Badge className={COLOR_ESTADO_ESTRATEGIA[r.estado]}>
                          {ETIQUETA_ESTADO_ESTRATEGIA[r.estado]}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-slate-700 min-w-[16rem] max-w-md">
                        <p className="whitespace-pre-line line-clamp-4">{r.observacion}</p>
                      </td>
                      <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                        {r.evaluador.persona.nombre}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Paginacion
              pagina={pa}
              totalPaginas={paginasAnotaciones}
              total={totalAnotaciones}
              porPagina={POR_PAGINA}
              hrefPagina={(n) => urlCon({ pa: n })}
            />
          </div>
        )}
      </Card>

      {vista && (
        <ModalPauta
          hrefCerrar={urlCon({})}
          titulo={
            <>
              {vista.estudiante.apellidos}, {vista.estudiante.nombres}
              <span className="block text-xs font-normal text-slate-500 mt-0.5">
                {formatearRut(vista.estudiante.rut)} · {vista.cursoTexto} · Año {vista.periodo.anio}
              </span>
            </>
          }
          acciones={
            participa(vista) || (!esOtroColegio && veTodasLasPautas(sesion.rol)) ? (
              <Link href={`/pautas/${vista.id}`}>
                <Button variante="contorno" tamano="sm">
                  Abrir pauta
                </Button>
              </Link>
            ) : undefined
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={COLOR_ESTADO_PAUTA[vista.estado]}>{ETIQUETA_ESTADO_PAUTA[vista.estado]}</Badge>
            {vista.riesgoRepitencia && (
              <Badge className="bg-red-50 text-red-800 ring-red-600/20">Riesgo de repitencia</Badge>
            )}
            {vista.estudianteRepite && (
              <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Estudiante repite</Badge>
            )}
            {vista.promovidoSinCondiciones && (
              <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-600/20">
                Promovido sin condiciones
              </Badge>
            )}
          </div>

          {(() => {
            const avance = calcularAvance(
              vista.estrategiasSeleccionadas.map((e) => e.seguimientos[0]?.estado ?? null),
              vista._count.documentos,
            );
            return (
              <div className="rounded-md border border-slate-200 px-4 py-3">
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                    Avance de la pauta
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {avance.estrategiasCerradas}/{avance.totalEstrategias} estrategias · {avance.documentos}/3
                    documentos
                  </span>
                </div>
                <BarraAvance porcentaje={avance.porcentaje} />
              </div>
            );
          })()}

          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-md bg-slate-50 px-4 py-3 text-xs">
            <div>
              <dt className="text-slate-500">Promedio final</dt>
              <dd className="text-slate-900 font-medium tabular-nums">
                {vista.promedioFinal?.toFixed(1) ?? '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Asistencia</dt>
              <dd className="text-slate-900 font-medium tabular-nums">
                {vista.porcentajeAsistencia != null ? `${vista.porcentajeAsistencia.toFixed(1)}%` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Asignaturas reprobadas</dt>
              <dd className="text-slate-900 font-medium tabular-nums">{vista.asignaturasReprobadas}</dd>
            </div>
          </dl>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
              Objetivo general
            </h3>
            <p className="whitespace-pre-wrap leading-relaxed">
              {vista.objetivoGeneral || <span className="text-slate-400">Sin objetivo registrado.</span>}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">
              Estrategias ({vista.estrategiasSeleccionadas.length})
            </h3>
            {vista.estrategiasSeleccionadas.length === 0 ? (
              <p className="text-slate-400">Esta pauta aún no tiene estrategias seleccionadas.</p>
            ) : (
              <ul className="space-y-2">
                {vista.estrategiasSeleccionadas.map((e) => {
                  const estilo = estiloDimension(e.dimension.color);
                  const ultimo = e.seguimientos[0];
                  return (
                    <li
                      key={e.id}
                      className={`rounded border border-slate-200 border-l-4 ${estilo.borde} px-3 py-2.5`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className={`text-xs font-medium ${estilo.texto}`}>{e.dimension.nombre}</div>
                          <p className="text-slate-900 leading-snug">{e.titulo}</p>
                        </div>
                        {ultimo && (
                          <Badge className={COLOR_ESTADO_ESTRATEGIA[ultimo.estado]}>
                            {ETIQUETA_ESTADO_ESTRATEGIA[ultimo.estado]}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                        <div>
                          <span className="text-slate-500">Responsables: </span>
                          {[
                            ...e.responsables.map((r) => r.responsable.nombre),
                            ...(e.responsablesOtros ? [e.responsablesOtros] : []),
                          ].join(', ') || '—'}
                        </div>
                        <div>
                          <span className="text-slate-500">Temporalidad: </span>
                          {e.temporalidad === 'OTRO' && e.temporalidadDetalle
                            ? e.temporalidadDetalle
                            : ETIQUETA_TEMPORALIDAD[e.temporalidad]}
                        </div>
                      </div>
                      {e.observacion && (
                        <p className="mt-1.5 text-xs text-slate-600 bg-slate-50 rounded px-2.5 py-1.5">
                          {e.observacion}
                        </p>
                      )}
                      <div className="mt-1.5 text-xs text-slate-400">
                        {e._count.seguimientos === 0
                          ? 'Sin registros en bitácora'
                          : `${e._count.seguimientos} registro(s) · último ${formatearFecha(ultimo?.fecha)}`}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 space-y-0.5">
            <div>
              Creador: <span className="text-slate-700">{vista.creador.persona.nombre}</span>
              {vista.coCreadores.length > 0 && (
                <>
                  {' · '}Co-creadores:{' '}
                  <span className="text-slate-700">
                    {vista.coCreadores.map((c) => c.usuario.persona.nombre).join(', ')}
                  </span>
                </>
              )}
            </div>
            <div>
              Creada el {formatearFecha(vista.createdAt)}
              {vista.fechaFinalizacion && ` · Finalizada el ${formatearFecha(vista.fechaFinalizacion)}`}
              {` · ${vista._count.documentos} documento(s) firmado(s)`}
            </div>
          </div>
        </ModalPauta>
      )}
    </Contenedor>
  );
}
