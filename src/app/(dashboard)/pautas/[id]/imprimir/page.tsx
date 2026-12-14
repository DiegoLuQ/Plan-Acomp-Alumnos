import { notFound } from 'next/navigation';

import { getContexto } from '@/lib/session';
import { alcancePautas } from '../../permisos-pauta';
import { formatearRut } from '@/lib/rut';
import { ETIQUETA_ESTADO_PAUTA, ETIQUETA_TEMPORALIDAD, formatearFecha } from '@/lib/utils';
import { BotonImprimir } from '@/components/pautas/boton-imprimir';

export const metadata = { title: 'Pauta de Acompañamiento — Impresión' };

/**
 * El PDF se arma con html2pdf (html2canvas), que no siempre resuelve las
 * clases de color de Tailwind con opacidad ni las sombras: los colores del
 * documento van en hexadecimal y por `style`.
 */
const AZUL = '#1e3a8a';

const COLOR_DIMENSION: Record<string, { fuerte: string; suave: string; borde: string }> = {
  blue: { fuerte: '#1d4ed8', suave: '#eff6ff', borde: '#bfdbfe' },
  amber: { fuerte: '#b45309', suave: '#fffbeb', borde: '#fde68a' },
  indigo: { fuerte: '#4338ca', suave: '#eef2ff', borde: '#c7d2fe' },
};

export default async function ImprimirPautaPage({ params }: { params: { id: string } }) {
  const { db, sesion } = await getContexto();

  const [pauta, colegio] = await Promise.all([
    db.pautaAcompanamiento.findFirst({
      where: { id: params.id, deletedAt: null, ...alcancePautas(sesion) },
      include: {
        periodo: { select: { anio: true } },
        estudiante: {
          select: {
            rut: true,
            nombres: true,
            apellidos: true,
            apoderados: {
              where: { esTitular: true, apoderado: { deletedAt: null } },
              select: { parentesco: true, apoderado: { select: { nombre: true, rut: true } } },
              take: 1,
            },
          },
        },
        creador: { select: { persona: { select: { nombre: true } } } },
        coCreadores: {
          include: { usuario: { select: { persona: { select: { nombre: true } } } } },
        },
        estrategiasSeleccionadas: {
          orderBy: [{ dimension: { orden: 'asc' } }, { orden: 'asc' }],
          include: {
            dimension: { select: { nombre: true, orden: true, color: true } },
            responsables: { include: { responsable: { select: { nombre: true } } } },
          },
        },
      },
    }),
    db.colegio.findFirst({
      where: { id: sesion.colegioId },
      select: { nombre: true, rbd: true, logoUrl: true },
    }),
  ]);

  if (!pauta) notFound();

  // Profesor jefe del curso del estudiante en el año de la pauta, para la firma.
  const matricula = await db.matricula.findFirst({
    where: { estudianteId: pauta.estudianteId, periodoId: pauta.periodoId },
    select: {
      curso: { select: { profesorJefe: { select: { persona: { select: { nombre: true } } } } } },
    },
  });
  const profesorJefe = matricula?.curso.profesorJefe?.persona.nombre ?? '';
  const titular = pauta.estudiante.apoderados[0];

  // Agrupar por dimensión respetando el orden oficial
  const porDimension = new Map<
    string,
    { color: string; estrategias: typeof pauta.estrategiasSeleccionadas }
  >();
  for (const e of pauta.estrategiasSeleccionadas) {
    const grupo = porDimension.get(e.dimension.nombre) ?? {
      color: e.dimension.color,
      estrategias: [],
    };
    grupo.estrategias.push(e);
    porDimension.set(e.dimension.nombre, grupo);
  }

  const fechaDocumento = formatearFecha(pauta.fechaFinalizacion ?? pauta.createdAt);
  const iniciales = (colegio?.nombre ?? '')
    .split(/\s+/)
    .filter((p) => p.length > 2)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <div className="bg-slate-100 min-h-screen px-2 py-3 sm:px-4 sm:py-8 print:bg-white print:p-0">
      <BotonImprimir
        urlPdf={`/api/pautas/${pauta.id}/pdf`}
        tituloDocumento={`Pauta_Acompanamiento_${pauta.estudiante.apellidos}_${pauta.estudiante.nombres}`.replace(
          /[^a-zA-Z0-9]/g,
          '_',
        )}
      />

      {/* En pantallas angostas la hoja A4 conserva su diseño y se desplaza en horizontal. */}
      <div className="overflow-x-auto print:overflow-visible">
      <div
        className="print-area mx-auto bg-white max-w-[210mm] min-w-[640px] print:min-w-0 px-6 sm:px-10 py-8 print:p-0 text-slate-800"
        style={{ fontSize: '11px', lineHeight: 1.45 }}
      >
        {/* ─────────── Encabezado institucional ─────────── */}
        <header
          className="flex items-center gap-4 pb-4"
          style={{ borderBottom: `3px solid ${AZUL}` }}
        >
          {colegio?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={colegio.logoUrl}
              alt=""
              className="h-16 w-16 object-contain shrink-0"
              crossOrigin="anonymous"
            />
          ) : (
            <div
              className="h-14 w-14 rounded-full flex items-center justify-center shrink-0 text-white font-bold"
              style={{ backgroundColor: AZUL, fontSize: '18px' }}
            >
              {iniciales}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div
              className="font-bold uppercase tracking-wide text-slate-900"
              style={{ fontSize: '15px' }}
            >
              {colegio?.nombre}
            </div>
            <div className="text-slate-500" style={{ fontSize: '10px' }}>
              RBD {colegio?.rbd} · Unidad Técnico Pedagógica
            </div>
          </div>

          {/* Grilla y no <table>: el CSS de impresión fuerza las tablas al 100% de ancho. */}
          <div
            className="shrink-0 grid gap-x-2 text-right"
            style={{ fontSize: '10px', gridTemplateColumns: 'auto auto' }}
          >
            <span className="text-slate-500">Año escolar</span>
            <span className="font-semibold text-slate-900">{pauta.periodo.anio}</span>
            <span className="text-slate-500">Fecha</span>
            <span className="font-semibold text-slate-900">{fechaDocumento}</span>
            <span className="text-slate-500">Estado</span>
            <span className="font-semibold text-slate-900">{ETIQUETA_ESTADO_PAUTA[pauta.estado]}</span>
          </div>
        </header>

        {/* ─────────── Título ─────────── */}
        <div className="text-center mt-5 mb-6">
          <h1
            className="font-bold uppercase tracking-wider"
            style={{ fontSize: '17px', color: AZUL }}
          >
            Pauta de Acompañamiento Pedagógico
          </h1>
          <p className="text-slate-500 mt-0.5" style={{ fontSize: '10px' }}>
            Decreto Exento N° 67/2018 · Evaluación, calificación y promoción escolar
          </p>
        </div>

        {/* ─────────── I. Identificación ─────────── */}
        <Seccion numero="I" titulo="Identificación del estudiante">
          <div className="grid grid-cols-4 gap-2">
            <Dato
              etiqueta="Nombre completo"
              valor={`${pauta.estudiante.nombres} ${pauta.estudiante.apellidos}`}
              ancho={2}
            />
            <Dato etiqueta="RUT" valor={formatearRut(pauta.estudiante.rut)} />
            <Dato etiqueta="Curso" valor={pauta.cursoTexto} />
            <Dato
              etiqueta="Apoderado(a) titular"
              valor={
                titular
                  ? `${titular.apoderado.nombre}${titular.parentesco ? ` (${titular.parentesco})` : ''}`
                  : '—'
              }
              ancho={2}
            />
            <Dato etiqueta="Elaborada por" valor={pauta.creador.persona.nombre} ancho={2} />
          </div>
        </Seccion>

        {/* ─────────── II. Situación académica ─────────── */}
        <Seccion numero="II" titulo="Situación académica">
          <div className="grid grid-cols-3 gap-2 mb-2">
            <Indicador etiqueta="Promedio final" valor={pauta.promedioFinal?.toFixed(1) ?? '—'} />
            <Indicador
              etiqueta="Asistencia"
              valor={
                pauta.porcentajeAsistencia != null
                  ? `${pauta.porcentajeAsistencia.toFixed(1)}%`
                  : '—'
              }
            />
            <Indicador
              etiqueta="Asignaturas reprobadas"
              valor={String(pauta.asignaturasReprobadas)}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Marca etiqueta="Riesgo de repitencia" activa={pauta.riesgoRepitencia} />
            <Marca etiqueta="Estudiante repite" activa={pauta.estudianteRepite} />
            <Marca etiqueta="Promovido sin condiciones" activa={pauta.promovidoSinCondiciones} />
          </div>
        </Seccion>

        {/* ─────────── III. Objetivo ─────────── */}
        <Seccion numero="III" titulo="Objetivo general del acompañamiento">
          <div
            className="rounded-md px-4 py-3 whitespace-pre-wrap text-slate-800"
            style={{ backgroundColor: '#f8fafc', borderLeft: `4px solid ${AZUL}`, lineHeight: 1.6 }}
          >
            {pauta.objetivoGeneral || '—'}
          </div>
        </Seccion>

        {/* ─────────── IV. Estrategias ─────────── */}
        <Seccion numero="IV" titulo="Estrategias de acompañamiento" sinCorte>
          {porDimension.size === 0 ? (
            <p className="text-slate-500">Sin estrategias registradas.</p>
          ) : (
            <div className="space-y-4">
              {Array.from(porDimension.entries()).map(([nombreDimension, grupo]) => {
                const color = COLOR_DIMENSION[grupo.color] ?? COLOR_DIMENSION.blue;
                return (
                  <div key={nombreDimension}>
                    <div
                      className="print-unir-siguiente rounded-t-md px-3 py-1.5 font-semibold text-white flex justify-between"
                      style={{ backgroundColor: color.fuerte, fontSize: '11px' }}
                    >
                      <span>{nombreDimension}</span>
                      <span style={{ opacity: 0.85 }}>
                        {grupo.estrategias.length} estrategia(s)
                      </span>
                    </div>
                    <div
                      className="rounded-b-md overflow-hidden"
                      style={{ border: `1px solid ${color.borde}`, borderTop: 'none' }}
                    >
                      {grupo.estrategias.map((e, i) => {
                        const responsables = [
                          ...e.responsables.map((r) => r.responsable.nombre),
                          ...(e.responsablesOtros ? [e.responsablesOtros] : []),
                        ];
                        return (
                          <div
                            key={e.id}
                            className="print-evitar-corte flex gap-3 px-3 py-2.5"
                            style={{
                              backgroundColor: i % 2 === 1 ? color.suave : '#ffffff',
                              borderTop: i > 0 ? `1px solid ${color.borde}` : undefined,
                            }}
                          >
                            <div
                              className="h-5 w-5 rounded-full flex items-center justify-center shrink-0 font-bold text-white"
                              style={{ backgroundColor: color.fuerte, fontSize: '9.5px' }}
                            >
                              {i + 1}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div
                                className="font-semibold text-slate-900"
                                style={{ lineHeight: 1.4 }}
                              >
                                {e.titulo}
                              </div>
                              <div
                                className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5"
                                style={{ fontSize: '10px' }}
                              >
                                <span>
                                  <span className="text-slate-500">Responsables: </span>
                                  {responsables.length > 0 ? (
                                    responsables.map((r) => (
                                      <span
                                        key={r}
                                        className="inline-block rounded px-1.5 mr-1 font-medium"
                                        style={{
                                          backgroundColor: color.suave,
                                          border: `1px solid ${color.borde}`,
                                          color: color.fuerte,
                                        }}
                                      >
                                        {r}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-slate-400">Sin asignar</span>
                                  )}
                                </span>
                                <span>
                                  <span className="text-slate-500">Temporalidad: </span>
                                  <span className="font-medium text-slate-800">
                                    {e.temporalidad === 'OTRO' && e.temporalidadDetalle
                                      ? e.temporalidadDetalle
                                      : ETIQUETA_TEMPORALIDAD[e.temporalidad]}
                                  </span>
                                </span>
                              </div>
                              {e.observacion && (
                                <div
                                  className="mt-1.5 text-slate-700"
                                  style={{ fontSize: '10px', lineHeight: 1.5 }}
                                >
                                  <span className="text-slate-500">Observación: </span>
                                  {e.observacion}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Seccion>

        {/* ─────────── Firmas ─────────── */}
        {/* Va unida al bloque anterior: si no cabe, se lleva la última estrategia a la
            hoja siguiente en vez de quedar sola. Y repite la identificación para que la
            hoja de firmas no pueda separarse del documento sin que se note. */}
        <section className="mt-8 print-evitar-corte print-unir-anterior">
          <p
            className="text-slate-500 text-center mb-2"
            style={{ fontSize: '9px', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}
          >
            Pauta de Acompañamiento Pedagógico {pauta.periodo.anio} ·{' '}
            {pauta.estudiante.nombres} {pauta.estudiante.apellidos} · RUT{' '}
            {formatearRut(pauta.estudiante.rut)} · {pauta.cursoTexto}
          </p>
          <div className="grid grid-cols-3 gap-10 text-center" style={{ fontSize: '10px' }}>
            {[
              { rol: 'Profesor(a) jefe', nombre: profesorJefe },
              { rol: 'Jefe(a) de UTP', nombre: '' },
              { rol: 'Apoderado(a)', nombre: titular?.apoderado.nombre ?? '' },
            ].map((f) => (
              <div key={f.rol}>
                <div className="h-14" style={{ borderBottom: '1px solid #334155' }} />
                <div className="mt-1.5 font-semibold text-slate-800">{f.rol}</div>
                <div className="text-slate-500" style={{ minHeight: '14px' }}>
                  {f.nombre || 'Nombre y firma'}
                </div>
              </div>
            ))}
          </div>

          {pauta.coCreadores.length > 0 && (
            <p className="text-slate-500 mt-5 text-center" style={{ fontSize: '9.5px' }}>
              Elaborada en conjunto con:{' '}
              {pauta.coCreadores.map((c) => c.usuario.persona.nombre).join(', ')}.
            </p>
          )}
        </section>

        {/* En el PDF el pie (con número de página) lo pone Chrome en cada hoja. */}
        <footer
          className="print:hidden mt-8 pt-2 flex justify-between text-slate-400"
          style={{ borderTop: '1px solid #e2e8f0', fontSize: '9px' }}
        >
          <span>
            {colegio?.nombre} · Pauta de Acompañamiento Pedagógico {pauta.periodo.anio}
          </span>
          <span>Documento generado el {formatearFecha(new Date())}</span>
        </footer>
      </div>
      </div>
    </div>
  );
}

// ─────────────────────────── Piezas del documento ───────────────────────────

function Seccion({
  numero,
  titulo,
  children,
  sinCorte,
}: {
  numero: string;
  titulo: string;
  children: React.ReactNode;
  /** Las secciones largas pueden cortarse entre páginas; las cortas no. */
  sinCorte?: boolean;
}) {
  return (
    <section className={sinCorte ? 'mb-5' : 'mb-5 print-evitar-corte'}>
      <div className="print-unir-siguiente flex items-center gap-2 mb-2.5">
        <span
          className="h-6 min-w-6 px-1.5 rounded flex items-center justify-center font-bold text-white"
          style={{ backgroundColor: AZUL, fontSize: '10px' }}
        >
          {numero}
        </span>
        <h2
          className="font-bold uppercase tracking-wide text-slate-900"
          style={{ fontSize: '11.5px' }}
        >
          {titulo}
        </h2>
        <div className="flex-1" style={{ borderBottom: '1px solid #cbd5e1' }} />
      </div>
      {children}
    </section>
  );
}

function Dato({ etiqueta, valor, ancho = 1 }: { etiqueta: string; valor: string; ancho?: 1 | 2 }) {
  return (
    <div
      className={`rounded-md px-3 py-2 ${ancho === 2 ? 'col-span-2' : ''}`}
      style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
    >
      <div className="uppercase tracking-wide text-slate-500" style={{ fontSize: '8.5px' }}>
        {etiqueta}
      </div>
      <div className="font-semibold text-slate-900 mt-0.5" style={{ fontSize: '11.5px' }}>
        {valor}
      </div>
    </div>
  );
}

function Indicador({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-md px-3 py-2.5 text-center" style={{ border: '1px solid #e2e8f0' }}>
      <div className="font-bold" style={{ fontSize: '20px', color: AZUL, lineHeight: 1.1 }}>
        {valor}
      </div>
      <div className="text-slate-500 mt-1" style={{ fontSize: '9.5px' }}>
        {etiqueta}
      </div>
    </div>
  );
}

function Marca({ etiqueta, activa }: { etiqueta: string; activa: boolean }) {
  return (
    <div
      className="rounded-md px-3 py-1.5 flex items-center gap-2"
      style={{
        border: `1px solid ${activa ? '#93c5fd' : '#e2e8f0'}`,
        backgroundColor: activa ? '#eff6ff' : '#ffffff',
      }}
    >
      <span
        className="h-4 w-4 rounded flex items-center justify-center shrink-0 font-bold text-white"
        style={{
          backgroundColor: activa ? AZUL : '#ffffff',
          border: `1px solid ${activa ? AZUL : '#94a3b8'}`,
          fontSize: '10px',
        }}
      >
        {activa ? '✓' : ''}
      </span>
      <span
        className={activa ? 'font-semibold text-slate-900' : 'text-slate-500'}
        style={{ fontSize: '10.5px' }}
      >
        {etiqueta}
      </span>
      <span
        className="ml-auto font-semibold"
        style={{ fontSize: '10px', color: activa ? AZUL : '#94a3b8' }}
      >
        {activa ? 'Sí' : 'No'}
      </span>
    </div>
  );
}
