import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card } from '@/components/ui';
import { getContexto } from '@/lib/session';
import { alcancePautas, puedeRegistrarSeguimiento } from '../../permisos-pauta';
import { puede } from '@/lib/permisos';
import {
  COLOR_ESTADO_ESTRATEGIA,
  ETIQUETA_ESTADO_ESTRATEGIA,
  estiloDimension,
  formatearFechaHora,
} from '@/lib/utils';
import { FormSeguimiento } from './form-seguimiento';

export const metadata = { title: 'Bitácora de seguimiento' };

export default async function SeguimientoPage({ params }: { params: { id: string } }) {
  const { sesion, db } = await getContexto();

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: params.id, deletedAt: null, ...alcancePautas(sesion) },
    include: {
      periodo: { select: { anio: true, cerrado: true } },
      estudiante: { select: { nombres: true, apellidos: true } },
      coCreadores: { select: { usuarioId: true } },
      estrategiasSeleccionadas: {
        orderBy: { orden: 'asc' },
        include: {
          dimension: { select: { codigo: true, color: true } },
          seguimientos: {
            orderBy: { fecha: 'desc' },
            include: { evaluador: { select: { persona: { select: { nombre: true } } } } },
          },
        },
      },
    },
  });

  if (!pauta) notFound();

  const puedeRegistrar =
    puede(sesion, 'seguimiento.registrar') &&
    !pauta.periodo.cerrado &&
    pauta.estado !== 'ARCHIVADA' &&
    puedeRegistrarSeguimiento(pauta, sesion.usuarioId, sesion.rol);

  return (
    <Contenedor className="max-w-4xl">
      <Link
        href={`/pautas/${pauta.id}`}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a la pauta
      </Link>

      <EncabezadoPagina
        titulo="Bitácora de seguimiento"
        descripcion={`${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres} · ${pauta.cursoTexto} · ${pauta.periodo.anio}`}
      />

      {pauta.periodo.cerrado && (
        <Alerta tipo="advertencia" className="mb-6">
          El año {pauta.periodo.anio} está cerrado. La bitácora es de solo lectura.
        </Alerta>
      )}

      {(pauta.estado === 'BORRADOR' || pauta.estado === 'ELABORADA') && (
        <Alerta tipo="advertencia" className="mb-6">
          La bitácora se habilita cuando la pauta pasa a estado <strong>En proceso</strong> (al subir
          la pauta y carta de compromiso firmadas).
        </Alerta>
      )}

      {pauta.estrategiasSeleccionadas.length === 0 ? (
        <Alerta tipo="advertencia">
          Esta pauta no tiene estrategias. Agregue estrategias antes de registrar seguimiento.
        </Alerta>
      ) : (
        <div className="space-y-5">
          {pauta.estrategiasSeleccionadas.map((e) => {
            const estilo = estiloDimension(e.dimension.color);
            const ultimo = e.seguimientos[0];

            return (
              <Card key={e.id} className={`border-l-4 ${estilo.borde}`}>
                <div className="px-5 py-4 border-b border-slate-200">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Badge className={`${estilo.badge} mb-1.5`}>{e.dimension.codigo}</Badge>
                      <p className="text-sm font-medium text-slate-900 leading-snug">{e.titulo}</p>
                    </div>
                    {ultimo && (
                      <Badge className={COLOR_ESTADO_ESTRATEGIA[ultimo.estado]}>
                        {ETIQUETA_ESTADO_ESTRATEGIA[ultimo.estado]}
                      </Badge>
                    )}
                  </div>
                </div>

                {e.seguimientos.length > 0 && (
                  <ul className="divide-y divide-slate-100">
                    {e.seguimientos.map((s) => (
                      <li key={s.id} className="px-5 py-3.5">
                        <div className="flex items-start justify-between gap-3 mb-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge className={COLOR_ESTADO_ESTRATEGIA[s.estado]}>
                              {ETIQUETA_ESTADO_ESTRATEGIA[s.estado]}
                            </Badge>
                            <span className="text-xs text-slate-500">
                              {formatearFechaHora(s.fecha)} · {s.evaluador.persona.nombre}
                            </span>
                          </div>

                        </div>

                        <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                          {s.observacion}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                {puedeRegistrar && (
                  <div className="px-5 py-4 bg-slate-50 border-t border-slate-200">
                    <FormSeguimiento
                      estrategiaPautaId={e.id}
                      estadoSugerido={ultimo?.estado ?? 'PENDIENTE'}
                    />
                  </div>
                )}

                {!puedeRegistrar && e.seguimientos.length === 0 && (
                  <div className="px-5 py-4 text-sm text-slate-500">
                    Sin registros en la bitácora.
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </Contenedor>
  );
}
