import Link from 'next/link';
import { CalendarClock, ClipboardList, FileCheck, FileText, Printer } from 'lucide-react';

import { BarraAvance, Badge, Button, EstadoVacio } from '@/components/ui';
import type { getContexto, Sesion } from '@/lib/session';
import { formatearRut } from '@/lib/rut';
import {
  COLOR_ESTADO_ESTRATEGIA,
  COLOR_ESTADO_PAUTA,
  ETIQUETA_ESTADO_ESTRATEGIA,
  ETIQUETA_ESTADO_PAUTA,
  ETIQUETA_TEMPORALIDAD,
  cn,
  estiloDimension,
  formatearFecha,
  formatearFechaHora,
} from '@/lib/utils';
import { ModalPauta } from '../seguimiento/modal-pauta';
import {
  CASILLEROS_DOCUMENTO,
  alcancePautas,
  calcularAvance,
  participaEn,
} from '../pautas/permisos-pauta';

type TenantDb = Awaited<ReturnType<typeof getContexto>>['db'];

export type SeccionFicha = 'pauta' | 'carta' | 'bitacora';

const SECCIONES: { clave: SeccionFicha; etiqueta: string; icono: typeof ClipboardList }[] = [
  { clave: 'pauta', etiqueta: 'Pauta', icono: ClipboardList },
  { clave: 'carta', etiqueta: 'Carta de compromiso', icono: FileCheck },
  { clave: 'bitacora', etiqueta: 'Bitácora', icono: CalendarClock },
];

/** Anotaciones de bitácora que se muestran en el modal. */
const MAX_ANOTACIONES = 50;

/**
 * Modal "Ver" de /estudiantes: las pautas del estudiante con su carta de
 * compromiso y su bitácora, en modo lectura.
 *
 * 🔒 Mismo alcance que el resto de las pautas: cada usuario ve las que creó o
 * co-crea; el directivo, todas las del colegio (`alcancePautas`). Todo se lee
 * con el cliente tenant, así que un id de otro colegio simplemente no existe.
 * Abarca todos los años: es la historia del estudiante, no solo el año activo.
 */
export async function FichaEstudiante({
  db,
  sesion,
  estudianteId,
  pautaId,
  seccion,
  urlCon,
}: {
  db: TenantDb;
  sesion: Sesion;
  estudianteId: string;
  pautaId?: string;
  seccion: SeccionFicha;
  /** URL de /estudiantes conservando los filtros; `null` en un parámetro lo quita. */
  urlCon: (cambios: Record<string, string | null>) => string;
}) {
  const estudiante = await db.estudiante.findFirst({
    where: { id: estudianteId, deletedAt: null },
    select: { id: true, rut: true, nombres: true, apellidos: true },
  });
  if (!estudiante) return null;

  const pautas = await db.pautaAcompanamiento.findMany({
    where: { estudianteId: estudiante.id, deletedAt: null, ...alcancePautas(sesion) },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      estado: true,
      cursoTexto: true,
      periodo: { select: { anio: true } },
    },
  });

  const cerrar = urlCon({ ficha: null, fpauta: null, fsec: null });
  const titulo = `${estudiante.apellidos}, ${estudiante.nombres}`;

  if (pautas.length === 0) {
    return (
      <ModalPauta titulo={titulo} hrefCerrar={cerrar}>
        <p className="text-xs text-slate-500 -mt-2 mb-4">{formatearRut(estudiante.rut)}</p>
        <EstadoVacio
          icono={<ClipboardList className="w-10 h-10" />}
          titulo="Sin pautas"
          descripcion="Este estudiante no tiene pautas de acompañamiento que usted pueda ver."
        />
      </ModalPauta>
    );
  }

  // 🔒 La pauta pedida debe estar entre las visibles; si no, la más reciente.
  const elegida = pautas.find((p) => p.id === pautaId) ?? pautas[0];

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: elegida.id },
    select: {
      id: true,
      estado: true,
      cursoTexto: true,
      objetivoGeneral: true,
      riesgoRepitencia: true,
      creadorId: true,
      createdAt: true,
      compromisosOtrosFamilia: true,
      compromisosFechaInicio: true,
      compromisosFechaTermino: true,
      periodo: { select: { anio: true } },
      creador: { select: { persona: { select: { nombre: true } } } },
      coCreadores: { select: { usuarioId: true } },
      estrategiasSeleccionadas: {
        orderBy: { orden: 'asc' },
        select: {
          id: true,
          titulo: true,
          temporalidad: true,
          dimension: { select: { codigo: true, nombre: true, color: true } },
          responsables: { select: { responsable: { select: { nombre: true } } } },
          responsablesOtros: true,
          seguimientos: {
            orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { estado: true },
          },
        },
      },
      compromisosSeleccionados: {
        where: { asumido: true },
        orderBy: [{ seccion: 'asc' }, { orden: 'asc' }],
        select: { id: true, seccion: true, categoria: true, texto: true },
      },
      // Sin `contenido`: el PDF solo se lee al descargarlo.
      documentos: { select: { id: true, tipo: true, nombreArchivo: true, createdAt: true } },
    },
  });
  if (!pauta) return null;

  const avance = calcularAvance(
    pauta.estrategiasSeleccionadas.map((e) => e.seguimientos[0]?.estado ?? null),
    pauta.documentos.length,
  );
  const participa = participaEn(pauta, sesion.usuarioId);

  const acciones = (
    <div className="flex items-center gap-2">
      <Link href={`/pautas/${pauta.id}/imprimir`} target="_blank">
        <Button variante="contorno" tamano="sm">
          <Printer className="w-4 h-4" />
          Imprimir
        </Button>
      </Link>
      <Link href={`/pautas/${pauta.id}`}>
        <Button variante="contorno" tamano="sm">
          Abrir pauta
        </Button>
      </Link>
    </div>
  );

  return (
    <ModalPauta titulo={titulo} hrefCerrar={cerrar} acciones={acciones}>
      <p className="text-xs text-slate-500 -mt-2">{formatearRut(estudiante.rut)}</p>

      {/* ─── Pauta a mirar (si tiene más de una) ─── */}
      {pautas.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {pautas.map((p) => (
            <Link
              key={p.id}
              href={urlCon({ fpauta: p.id })}
              scroll={false}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors',
                p.id === pauta.id
                  ? 'bg-blue-800 text-white ring-blue-800'
                  : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50',
              )}
            >
              {p.periodo.anio} · {p.cursoTexto} · {ETIQUETA_ESTADO_PAUTA[p.estado]}
            </Link>
          ))}
        </div>
      )}

      {/* ─── Resumen ─── */}
      <div className="rounded-md border border-slate-200 px-4 py-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={COLOR_ESTADO_PAUTA[pauta.estado]}>{ETIQUETA_ESTADO_PAUTA[pauta.estado]}</Badge>
          {pauta.riesgoRepitencia && (
            <Badge className="bg-red-50 text-red-800 ring-red-600/20">Riesgo de repitencia</Badge>
          )}
          <span className="text-xs text-slate-500">
            {pauta.cursoTexto} · Año {pauta.periodo.anio} · Creada por {pauta.creador.persona.nombre} el{' '}
            {formatearFecha(pauta.createdAt)}
          </span>
        </div>
        <div>
          <div className="flex items-baseline justify-between text-xs text-slate-500 mb-1">
            <span>Avance</span>
            <span className="tabular-nums">
              {avance.estrategiasCerradas}/{avance.totalEstrategias} estrategias · {avance.documentos}/3 documentos
            </span>
          </div>
          <BarraAvance porcentaje={avance.porcentaje} />
        </div>
      </div>

      {/* ─── Pestañas ─── */}
      <div className="flex gap-1 border-b border-slate-200">
        {SECCIONES.map((s) => {
          const Icono = s.icono;
          const activa = s.clave === seccion;
          return (
            <Link
              key={s.clave}
              href={urlCon({ fsec: s.clave === 'pauta' ? null : s.clave })}
              scroll={false}
              aria-current={activa ? 'page' : undefined}
              className={cn(
                '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                activa
                  ? 'border-blue-800 text-blue-800'
                  : 'border-transparent text-slate-500 hover:text-slate-900',
              )}
            >
              <Icono className="w-4 h-4" />
              {s.etiqueta}
            </Link>
          );
        })}
      </div>

      {seccion === 'pauta' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">Objetivo general</h3>
            <p className="whitespace-pre-wrap leading-relaxed text-sm">
              {pauta.objetivoGeneral || <span className="text-slate-400">Sin objetivo registrado.</span>}
            </p>
          </div>
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">
              Estrategias ({pauta.estrategiasSeleccionadas.length})
            </h3>
            <ul className="space-y-2">
              {pauta.estrategiasSeleccionadas.map((e) => {
                const estado = e.seguimientos[0]?.estado ?? 'PENDIENTE';
                const responsables = [
                  ...e.responsables.map((r) => r.responsable.nombre),
                  ...(e.responsablesOtros ? [e.responsablesOtros] : []),
                ];
                return (
                  <li key={e.id} className="rounded-md border border-slate-200 px-3 py-2 text-sm">
                    <div className="flex items-start gap-2">
                      <span
                        className={cn(
                          'shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold',
                          estiloDimension(e.dimension.color).badge,
                        )}
                        title={e.dimension.nombre}
                      >
                        {e.dimension.codigo}
                      </span>
                      <p className="flex-1 text-slate-800">{e.titulo}</p>
                      <Badge className={COLOR_ESTADO_ESTRATEGIA[estado]}>{ETIQUETA_ESTADO_ESTRATEGIA[estado]}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {ETIQUETA_TEMPORALIDAD[e.temporalidad]}
                      {responsables.length > 0 && ` · Responsables: ${responsables.join(', ')}`}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {seccion === 'carta' && <SeccionCarta pauta={pauta} participa={participa} />}

      {seccion === 'bitacora' && (
        <SeccionBitacora db={db} pautaId={pauta.id} participa={participa} />
      )}
    </ModalPauta>
  );
}

function SeccionCarta({
  pauta,
  participa,
}: {
  /** El PDF de la carta se genera desde su editor, que solo abren los participantes. */
  participa: boolean;
  pauta: {
    id: string;
    compromisosOtrosFamilia: string | null;
    compromisosFechaInicio: Date | null;
    compromisosFechaTermino: Date | null;
    compromisosSeleccionados: { id: string; seccion: 'ESTABLECIMIENTO' | 'FAMILIA'; categoria: string | null; texto: string }[];
    documentos: { id: string; tipo: (typeof CASILLEROS_DOCUMENTO)[number]['tipo']; nombreArchivo: string; createdAt: Date }[];
  };
}) {
  const grupos = [
    { seccion: 'ESTABLECIMIENTO' as const, titulo: 'Compromisos del establecimiento' },
    { seccion: 'FAMILIA' as const, titulo: 'Compromisos de la familia' },
  ];
  const sinCarta = pauta.compromisosSeleccionados.length === 0 && !pauta.compromisosOtrosFamilia;

  return (
    <div className="space-y-4 text-sm">
      {sinCarta ? (
        <p className="text-slate-500">La carta de compromiso aún no se ha completado.</p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            Vigencia: {pauta.compromisosFechaInicio ? formatearFecha(pauta.compromisosFechaInicio) : '—'} al{' '}
            {pauta.compromisosFechaTermino ? formatearFecha(pauta.compromisosFechaTermino) : '—'}
          </p>
          {grupos.map((g) => {
            const items = pauta.compromisosSeleccionados.filter((c) => c.seccion === g.seccion);
            const otros = g.seccion === 'FAMILIA' ? pauta.compromisosOtrosFamilia : null;
            if (items.length === 0 && !otros) return null;
            return (
              <div key={g.seccion}>
                <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">{g.titulo}</h3>
                <ul className="list-disc pl-5 space-y-1 text-slate-700">
                  {items.map((c) => (
                    <li key={c.id}>
                      {c.categoria && <span className="font-medium">{c.categoria}: </span>}
                      {c.texto}
                    </li>
                  ))}
                  {otros && <li className="whitespace-pre-wrap">{otros}</li>}
                </ul>
              </div>
            );
          })}
        </>
      )}

      <div>
        <h3 className="text-xs font-medium uppercase tracking-wider text-slate-500 mb-1.5">Documentos firmados</h3>
        <ul className="space-y-1.5">
          {CASILLEROS_DOCUMENTO.map((c) => {
            const doc = pauta.documentos.find((d) => d.tipo === c.tipo);
            return (
              <li key={c.tipo} className="flex items-center gap-2 text-xs">
                <FileText className={cn('w-3.5 h-3.5 shrink-0', doc ? 'text-red-600' : 'text-slate-300')} />
                <span className="w-44 shrink-0 text-slate-600">{c.etiqueta}</span>
                {doc ? (
                  <a
                    href={`/api/pautas/${pauta.id}/documentos/${doc.id}`}
                    target="_blank"
                    rel="noopener"
                    className="truncate font-medium text-blue-700 hover:underline"
                    title={doc.nombreArchivo}
                  >
                    {doc.nombreArchivo}
                  </a>
                ) : (
                  <span className="italic text-slate-400">Pendiente</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {participa && (
        <div className="flex flex-wrap gap-2">
          <a href={`/api/pautas/${pauta.id}/compromiso/pdf`} target="_blank" rel="noopener">
            <Button variante="contorno" tamano="sm">
              <FileCheck className="w-4 h-4" />
              Descargar carta (PDF)
            </Button>
          </a>
        </div>
      )}
    </div>
  );
}

async function SeccionBitacora({ db, pautaId, participa }: { db: TenantDb; pautaId: string; participa: boolean }) {
  // 🔒 SeguimientoEstrategia no es tenant: se acota por la pauta, que ya se
  // verificó con el cliente tenant y el alcance de la sesión.
  const anotaciones = await db.pautaAcompanamiento
    .findFirst({
      where: { id: pautaId },
      select: {
        estrategiasSeleccionadas: {
          select: {
            titulo: true,
            dimension: { select: { codigo: true } },
            seguimientos: {
              orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
              take: MAX_ANOTACIONES,
              select: {
                id: true,
                fecha: true,
                estado: true,
                observacion: true,
                evaluador: { select: { persona: { select: { nombre: true } } } },
              },
            },
          },
        },
      },
    })
    .then((p) =>
      (p?.estrategiasSeleccionadas ?? [])
        .flatMap((e) => e.seguimientos.map((s) => ({ ...s, estrategia: e.titulo, dimension: e.dimension.codigo })))
        .sort((a, b) => b.fecha.getTime() - a.fecha.getTime())
        .slice(0, MAX_ANOTACIONES),
    );

  return (
    <div className="space-y-3 text-sm">
      {anotaciones.length === 0 ? (
        <p className="text-slate-500">Aún no hay anotaciones en la bitácora de esta pauta.</p>
      ) : (
        <ol className="space-y-2">
          {anotaciones.map((a) => (
            <li key={a.id} className="rounded-md border border-slate-200 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="tabular-nums">{formatearFechaHora(a.fecha)}</span>
                <span>· {a.evaluador.persona.nombre}</span>
                <Badge className={cn('ml-auto', COLOR_ESTADO_ESTRATEGIA[a.estado])}>
                  {ETIQUETA_ESTADO_ESTRATEGIA[a.estado]}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                <span className="font-semibold">{a.dimension}</span> {a.estrategia}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-slate-800">{a.observacion}</p>
            </li>
          ))}
        </ol>
      )}
      {anotaciones.length === MAX_ANOTACIONES && (
        <p className="text-xs text-slate-500">Se muestran las {MAX_ANOTACIONES} anotaciones más recientes.</p>
      )}
      {participa && (
        <Link href={`/pautas/${pautaId}/seguimiento`}>
          <Button variante="contorno" tamano="sm">
            <CalendarClock className="w-4 h-4" />
            Registrar en la bitácora
          </Button>
        </Link>
      )}
    </div>
  );
}
