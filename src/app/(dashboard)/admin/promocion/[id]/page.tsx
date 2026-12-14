import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, CheckCircle2 } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Card, CardContent } from '@/components/ui';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { formatearFecha } from '@/lib/utils';
import { TablaRevision } from './tabla-revision';

export const metadata = { title: 'Revisión de promoción' };

export default async function RevisionPromocionPage({ params }: { params: { id: string } }) {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'promocion.ejecutar');

  const proceso = await db.procesoPromocion.findFirst({
    where: { id: params.id },
    include: {
      periodoOrigen: { select: { anio: true } },
      periodoDestino: { select: { id: true, anio: true } },
      ejecutadoPor: { select: { persona: { select: { nombre: true } } } },
      detalles: {
        orderBy: [{ cursoOrigenTexto: 'asc' }, { estudiante: { apellidos: 'asc' } }],
        include: {
          estudiante: { select: { nombres: true, apellidos: true, rut: true } },
          matriculaOrigen: {
            select: {
              promedioFinal: true,
              porcentajeAsistencia: true,
              asignaturasReprobadas: true,
            },
          },
        },
      },
    },
  });

  if (!proceso) notFound();

  const cursosDestino = await db.curso.findMany({
    where: { periodoId: proceso.periodoDestino.id },
    orderBy: [{ nivel: 'asc' }, { letra: 'asc' }],
    select: { id: true, nombre: true },
  });

  const aplicado = proceso.estado === 'APLICADO';
  const porRevisar = proceso.detalles.filter((d) => d.requiereRevision).length;
  const pendientes = proceso.detalles.filter((d) => d.resultado === 'PENDIENTE').length;

  return (
    <Contenedor className="max-w-6xl">
      <Link
        href="/admin/promocion"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a promoción
      </Link>

      <EncabezadoPagina
        titulo={
          <span className="inline-flex items-center gap-2">
            Promoción {proceso.periodoOrigen.anio}
            <ArrowUpRight className="w-4 h-4 text-slate-400" />
            {proceso.periodoDestino.anio}
          </span>
        }
        descripcion={`Generado por ${proceso.ejecutadoPor.persona.nombre} el ${formatearFecha(proceso.generadoEn)}.`}
        acciones={
          aplicado ? (
            <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-600/20">
              <CheckCircle2 className="w-3 h-3 mr-1" />
              Aplicado el {formatearFecha(proceso.aplicadoEn)}
            </Badge>
          ) : null
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          { etiqueta: 'Estudiantes', valor: proceso.totalEstudiantes, color: 'text-slate-900' },
          { etiqueta: 'Promovidos', valor: proceso.totalPromovidos, color: 'text-emerald-700' },
          { etiqueta: 'Repiten', valor: proceso.totalRepitentes, color: 'text-red-700' },
          { etiqueta: 'Egresan', valor: proceso.totalEgresados, color: 'text-violet-700' },
        ].map((m) => (
          <Card key={m.etiqueta}>
            <CardContent className="py-3">
              <div className={`text-2xl font-semibold tabular-nums ${m.color}`}>{m.valor}</div>
              <div className="text-xs text-slate-500">{m.etiqueta}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {aplicado ? (
        <Alerta tipo="exito" className="mb-5">
          Este proceso ya fue aplicado. Las matrículas de {proceso.periodoDestino.anio} fueron
          creadas y {proceso.periodoDestino.anio} pasó a ser el año activo. Las pautas de{' '}
          {proceso.periodoOrigen.anio} continúan abiertas para su ejecución y seguimiento. Para
          corregir un caso puntual, edite su matrícula desde la ficha del estudiante.
        </Alerta>
      ) : (
        (porRevisar > 0 || pendientes > 0) && (
          <Alerta tipo="advertencia" className="mb-5">
            {porRevisar > 0 && (
              <>
                Hay <strong>{porRevisar} caso(s) marcado(s) para revisión</strong>. El Decreto 67
                (Art. 12) exige el análisis deliberativo del director junto al equipo docente.
                Confirme cada uno antes de aplicar.
              </>
            )}
            {pendientes > 0 && (
              <div className={porRevisar > 0 ? 'mt-1' : ''}>
                {pendientes} estudiante(s) sin resultado definido, generalmente por falta de datos
                de cierre académico.
              </div>
            )}
          </Alerta>
        )
      )}

      <TablaRevision
        procesoId={proceso.id}
        aplicado={aplicado}
        cursosDestino={cursosDestino}
        anioDestino={proceso.periodoDestino.anio}
        detalles={proceso.detalles.map((d) => ({
          id: d.id,
          nombre: `${d.estudiante.apellidos}, ${d.estudiante.nombres}`,
          rut: d.estudiante.rut,
          cursoOrigen: d.cursoOrigenTexto,
          cursoDestinoId: d.cursoDestinoId,
          resultado: d.resultado,
          motivo: d.motivoSugerencia,
          requiereRevision: d.requiereRevision,
          observacion: d.observacion,
          promedio: d.matriculaOrigen.promedioFinal,
          asistencia: d.matriculaOrigen.porcentajeAsistencia,
          reprobadas: d.matriculaOrigen.asignaturasReprobadas,
        }))}
      />
    </Contenedor>
  );
}
