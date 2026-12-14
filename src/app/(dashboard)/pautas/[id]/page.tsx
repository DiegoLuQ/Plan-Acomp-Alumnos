import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  CalendarClock,
  Eye,
  FileText,
  Pencil,
  Printer,
  Users,
} from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, BarraAvance, Badge, Button, Card, CardContent } from '@/components/ui';
import { getContexto } from '@/lib/session';
import { formatearRut } from '@/lib/rut';
import {
  COLOR_ESTADO_ESTRATEGIA,
  COLOR_ESTADO_PAUTA,
  ETIQUETA_ESTADO_ESTRATEGIA,
  ETIQUETA_ESTADO_PAUTA,
  ETIQUETA_TEMPORALIDAD,
  estiloDimension,
  formatearFecha,
} from '@/lib/utils';
import { puede } from '@/lib/permisos';
import {
  alcancePautas,
  calcularAvance,
  puedeEditar,
  puedeGestionarDocumentos,
  puedeRegistrarSeguimiento,
} from '../permisos-pauta';
import { DocumentosPauta } from './documentos-pauta';
import { SelectorEstadoPauta } from './selector-estado-pauta';

export default async function DetallePautaPage({ params }: { params: { id: string } }) {
  const { sesion, db } = await getContexto();

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: params.id, deletedAt: null, ...alcancePautas(sesion) },
    include: {
      periodo: { select: { anio: true, cerrado: true } },
      estudiante: { select: { id: true, rut: true, nombres: true, apellidos: true } },
      creador: { select: { persona: { select: { nombre: true } } } },
      coCreadores: { include: { usuario: { select: { id: true, persona: { select: { nombre: true } } } } } },
      estrategiasSeleccionadas: {
        orderBy: { orden: 'asc' },
        include: {
          dimension: { select: { codigo: true, nombre: true, color: true } },
          responsables: { include: { responsable: { select: { nombre: true } } } },
          seguimientos: {
            orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { estado: true, fecha: true },
          },
          _count: { select: { seguimientos: true } },
        },
      },
      // Sin `contenido`: el PDF solo se lee al descargarlo.
      documentos: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          tipo: true,
          nombreArchivo: true,
          tamano: true,
          createdAt: true,
          subidoPor: { select: { persona: { select: { nombre: true } } } },
        },
      },
    },
  });

  if (!pauta) notFound();

  const editable =
    // FINALIZADA: solo administración (ver puedeEditar).
    puedeEditar(pauta, sesion.usuarioId, sesion.rol) &&
    !pauta.periodo.cerrado &&
    pauta.estado !== 'ARCHIVADA';
  const puedeCambiarEstado =
    puede(sesion, 'pauta.cambiarEstado') && !pauta.periodo.cerrado;
  const puedeDocumentos =
    puedeGestionarDocumentos(pauta, sesion.usuarioId, sesion.rol) &&
    !pauta.periodo.cerrado &&
    pauta.estado !== 'ARCHIVADA' &&
    puede(sesion, 'pauta.finalizar');
  const bitacoraDeshabilitada =
    pauta.estado === 'BORRADOR' || pauta.estado === 'ELABORADA';
  const puedeBitacora =
    !bitacoraDeshabilitada &&
    puedeRegistrarSeguimiento(pauta, sesion.usuarioId, sesion.rol) &&
    puede(sesion, 'seguimiento.registrar');

  // Avance: estrategias cerradas + documentos firmados (ver calcularAvance).
  const avance = calcularAvance(
    pauta.estrategiasSeleccionadas.map((e) => e.seguimientos[0]?.estado ?? null),
    pauta.documentos.length,
  );

  // Agrupar estrategias por dimensión para la presentación
  const porDimension = new Map<string, typeof pauta.estrategiasSeleccionadas>();
  for (const e of pauta.estrategiasSeleccionadas) {
    const lista = porDimension.get(e.dimension.codigo) ?? [];
    lista.push(e);
    porDimension.set(e.dimension.codigo, lista);
  }

  return (
    <Contenedor className="max-w-4xl">
      <Link
        href="/pautas"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a pautas
      </Link>

      <EncabezadoPagina
        titulo={`${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres}`}
        descripcion={`${formatearRut(pauta.estudiante.rut)} · ${pauta.cursoTexto} · Año ${pauta.periodo.anio}`}
        acciones={
          <>
            <Link href={`/pautas/${pauta.id}/imprimir`} target="_blank">
              <Button variante="contorno">
                <Printer className="w-4 h-4" />
                Imprimir
              </Button>
            </Link>
            {/* La bitácora de la pauta es para registrar (solo participantes); el
                directivo la consulta en modo lectura desde /seguimiento. */}
            {bitacoraDeshabilitada ? (
              <Button
                variante="contorno"
                disabled
                title="La bitácora se habilita cuando la pauta pasa a En proceso (al subir la pauta y carta firmadas)."
              >
                <CalendarClock className="w-4 h-4" />
                Bitácora
              </Button>
            ) : (
              <Link
                href={
                  puedeBitacora
                    ? `/pautas/${pauta.id}/seguimiento`
                    : `/seguimiento?pauta=${pauta.id}`
                }
              >
                <Button variante="contorno">
                  <CalendarClock className="w-4 h-4" />
                  Bitácora
                </Button>
              </Link>
            )}
            {editable && (
              <Link href={`/pautas/${pauta.id}/editar`}>
                <Button>
                  <Pencil className="w-4 h-4" />
                  Editar
                </Button>
              </Link>
            )}
          </>
        }
      />

      <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge className={COLOR_ESTADO_PAUTA[pauta.estado]}>
            {ETIQUETA_ESTADO_PAUTA[pauta.estado]}
          </Badge>
          {pauta.riesgoRepitencia && (
            <Badge className="bg-red-50 text-red-800 ring-red-600/20">Riesgo de repitencia</Badge>
          )}
          {pauta.estudianteRepite && (
            <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Estudiante repite</Badge>
          )}
          {pauta.promovidoSinCondiciones && (
            <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-600/20">
              Promovido sin condiciones
            </Badge>
          )}
        </div>
        {puedeCambiarEstado && (
          <SelectorEstadoPauta
            key={`${pauta.id}-${pauta.estado}`}
            pautaId={pauta.id}
            estadoActual={pauta.estado}
          />
        )}
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-400" />
              <h2 className="font-semibold text-slate-900">Objetivo general</h2>
            </div>
            <CardContent>
              <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {pauta.objetivoGeneral || (
                  <span className="text-slate-400">Sin objetivo registrado.</span>
                )}
              </p>
            </CardContent>
          </Card>

          {pauta.estrategiasSeleccionadas.length === 0 ? (
            <Alerta tipo="advertencia">
              Esta pauta aún no tiene estrategias seleccionadas.
            </Alerta>
          ) : (
            Array.from(porDimension.entries()).map(([codigo, estrategias]) => {
              const estilo = estiloDimension(estrategias[0].dimension.color);
              return (
                <Card key={codigo}>
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className={`font-semibold text-sm ${estilo.texto}`}>
                      {estrategias[0].dimension.nombre}
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {estrategias.map((e) => {
                      const ultimo = e.seguimientos[0];
                      return (
                        <div key={e.id} className={`px-5 py-4 border-l-4 ${estilo.borde}`}>
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm text-slate-900 leading-snug flex-1">
                              {e.titulo}
                            </p>
                            {ultimo && (
                              <Badge className={COLOR_ESTADO_ESTRATEGIA[ultimo.estado]}>
                                {ETIQUETA_ESTADO_ESTRATEGIA[ultimo.estado]}
                              </Badge>
                            )}
                          </div>

                          <dl className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                            <div className="flex gap-1.5">
                              <dt className="text-slate-500 shrink-0">Responsables:</dt>
                              <dd className="text-slate-700">
                                {[
                                  ...e.responsables.map((r) => r.responsable.nombre),
                                  ...(e.responsablesOtros ? [e.responsablesOtros] : []),
                                ].join(', ') || '—'}
                              </dd>
                            </div>
                            <div className="flex gap-1.5">
                              <dt className="text-slate-500 shrink-0">Temporalidad:</dt>
                              <dd className="text-slate-700">
                                {e.temporalidad === 'OTRO' && e.temporalidadDetalle
                                  ? e.temporalidadDetalle
                                  : ETIQUETA_TEMPORALIDAD[e.temporalidad]}
                              </dd>
                            </div>
                          </dl>

                          {e.observacion && (
                            <p className="mt-2 text-xs text-slate-600 bg-slate-50 rounded px-2.5 py-2">
                              {e.observacion}
                            </p>
                          )}

                          <div className="mt-2 text-xs text-slate-400">
                            {e._count.seguimientos === 0
                              ? 'Sin registros en bitácora'
                              : `${e._count.seguimientos} registro(s) · último ${formatearFecha(ultimo?.fecha)}`}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-semibold text-slate-900">Avance de la pauta</h2>
            </div>
            <CardContent className="space-y-3">
              <BarraAvance porcentaje={avance.porcentaje} />
              <dl className="text-xs text-slate-600 space-y-1">
                <div className="flex justify-between">
                  <dt>Estrategias finalizadas</dt>
                  <dd className="tabular-nums font-medium text-slate-800">
                    {avance.estrategiasCerradas}/{avance.totalEstrategias}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Documentos firmados</dt>
                  <dd className="tabular-nums font-medium text-slate-800">{avance.documentos}/3</dd>
                </div>
              </dl>
              <p className="text-xs text-slate-500">
                Una estrategia se finaliza registrando en la bitácora Cumplida, No cumplida o
                Descartada.
              </p>
            </CardContent>
          </Card>

          <DocumentosPauta
            pautaId={pauta.id}
            estado={pauta.estado}
            estrategiasAbiertas={avance.totalEstrategias - avance.estrategiasCerradas}
            documentos={pauta.documentos.map((d) => ({
              id: d.id,
              tipo: d.tipo,
              nombreArchivo: d.nombreArchivo,
              tamano: d.tamano,
              createdAt: d.createdAt,
              subidoPor: d.subidoPor.persona.nombre,
            }))}
            puedeGestionar={puedeDocumentos}
          />

          <Card>
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-semibold text-slate-900">Situación académica</h2>
            </div>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Promedio final</span>
                <span className="text-slate-900 tabular-nums font-medium">
                  {pauta.promedioFinal?.toFixed(1) ?? '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Asistencia</span>
                <span className="text-slate-900 tabular-nums font-medium">
                  {pauta.porcentajeAsistencia != null
                    ? `${pauta.porcentajeAsistencia.toFixed(1)}%`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Asignaturas reprobadas</span>
                <span className="text-slate-900 tabular-nums font-medium">
                  {pauta.asignaturasReprobadas}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-400" />
              <h2 className="font-semibold text-slate-900">Equipo</h2>
            </div>
            <CardContent className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Creador</div>
                <div className="text-slate-900">{pauta.creador.persona.nombre}</div>
              </div>
              {pauta.coCreadores.length > 0 && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">Co-creadores</div>
                  <ul className="space-y-0.5">
                    {pauta.coCreadores.map((c) => (
                      <li key={c.usuarioId} className="text-slate-900">
                        {c.usuario.persona.nombre}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                <div>Creada el {formatearFecha(pauta.createdAt)}</div>
                {pauta.fechaFinalizacion && (
                  <div>Finalizada el {formatearFecha(pauta.fechaFinalizacion)}</div>
                )}
                <div>Versión {pauta.version}</div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </Contenedor>
  );
}
