import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta } from '@/components/ui';
import { getContexto, getPeriodoActivo, exigirEnPagina } from '@/lib/session';
import { DisenadorPauta } from '@/components/pautas/disenador-pauta';
import { puedeEditar, soloParticipante, tieneFirmasSubidas } from '../../permisos-pauta';
import { cargarCatalogosPauta } from '../../datos';

export const metadata = { title: 'Editar pauta' };

export default async function EditarPautaPage({ params }: { params: { id: string } }) {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'pauta.editar');

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: params.id, deletedAt: null, ...soloParticipante(sesion.usuarioId) },
    include: {
      periodo: { select: { anio: true, cerrado: true } },
      estudiante: { select: { id: true, rut: true, nombres: true, apellidos: true } },
      coCreadores: { select: { usuarioId: true } },
      documentos: { select: { tipo: true } },
      estrategiasSeleccionadas: {
        orderBy: { orden: 'asc' },
        include: {
          responsables: { select: { responsableId: true, responsable: { select: { nombre: true } } } },
        },
      },
    },
  });

  if (!pauta) notFound();

  if (!puedeEditar(pauta, sesion.usuarioId, sesion.rol)) {
    const bloqueadaPorFirmas =
      pauta.estado === 'EN_PROCESO' || pauta.estado === 'FINALIZADA' || tieneFirmasSubidas(pauta);
    return (
      <Contenedor className="max-w-3xl">
        <EncabezadoPagina titulo="Editar pauta" />
        <Alerta tipo={bloqueadaPorFirmas ? 'advertencia' : 'error'}>
          {bloqueadaPorFirmas
            ? 'Esta pauta ya se encuentra firmada / en proceso y su contenido no puede modificarse. Puede registrar avances en la bitácora de seguimiento.'
            : 'Solo el creador, los co-creadores o un administrador pueden editar esta pauta.'}
        </Alerta>
      </Contenedor>
    );
  }

  if (pauta.periodo.cerrado || pauta.estado === 'ARCHIVADA') {
    return (
      <Contenedor className="max-w-3xl">
        <EncabezadoPagina titulo="Editar pauta" />
        <Alerta tipo="advertencia">
          El año {pauta.periodo.anio} está cerrado. La pauta quedó en modo de solo lectura.
        </Alerta>
      </Contenedor>
    );
  }

  const periodo = await getPeriodoActivo();
  const catalogos = await cargarCatalogosPauta();

  // El estudiante de la pauta puede ya no estar en la lista de matriculados
  // vigentes (por ejemplo si se retiró): se añade para que la ficha se muestre.
  const estudiantes = catalogos.estudiantes.some((e) => e.id === pauta.estudianteId)
    ? catalogos.estudiantes
    : [
        {
          id: pauta.estudiante.id,
          rut: pauta.estudiante.rut,
          nombres: pauta.estudiante.nombres,
          apellidos: pauta.estudiante.apellidos,
          cursoTexto: pauta.cursoTexto,
          promedioFinal: null,
          porcentajeAsistencia: null,
        },
        ...catalogos.estudiantes,
      ];

  // Un responsable que ya está en la pauta pero luego se ocultó o desactivó no
  // viene en el catálogo: se agrega para que siga visible y se pueda quitar.
  const enCatalogo = new Set(catalogos.responsables.map((r) => r.id));
  const responsables = [...catalogos.responsables];
  for (const e of pauta.estrategiasSeleccionadas) {
    for (const r of e.responsables) {
      if (!enCatalogo.has(r.responsableId)) {
        enCatalogo.add(r.responsableId);
        responsables.push({ id: r.responsableId, nombre: r.responsable.nombre });
      }
    }
  }

  return (
    <Contenedor className="max-w-3xl">
      <Link
        href={`/pautas/${pauta.id}`}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a la pauta
      </Link>

      <EncabezadoPagina
        titulo="Editar pauta"
        descripcion={`${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres} · ${pauta.cursoTexto} · ${pauta.periodo.anio}`}
      />

      <DisenadorPauta
        modo="editar"
        anio={periodo?.anio ?? pauta.periodo.anio}
        estudiantes={estudiantes}
        dimensiones={catalogos.dimensiones}
        responsables={responsables}
        usuarios={catalogos.usuarios}
        pautaId={pauta.id}
        versionInicial={pauta.version}
        datosIniciales={{
          estudianteId: pauta.estudianteId,
          objetivoGeneral: pauta.objetivoGeneral,
          promedioFinal: pauta.promedioFinal?.toString() ?? '',
          porcentajeAsistencia: pauta.porcentajeAsistencia?.toString() ?? '',
          asignaturasReprobadas: pauta.asignaturasReprobadas.toString(),
          riesgoRepitencia: pauta.riesgoRepitencia,
          estudianteRepite: pauta.estudianteRepite,
          promovidoSinCondiciones: pauta.promovidoSinCondiciones,
          coCreadorIds: pauta.coCreadores.map((c) => c.usuarioId),
          estrategias: pauta.estrategiasSeleccionadas.map((e) => ({
            id: e.id,
            clave: e.id,
            estrategiaBaseId: e.estrategiaBaseId,
            dimensionId: e.dimensionId,
            titulo: e.titulo,
            esPersonalizada: e.esPersonalizada,
            responsableIds: e.responsables.map((r) => r.responsableId),
            responsablesOtros: e.responsablesOtros ?? '',
            temporalidad: e.temporalidad,
            temporalidadDetalle: e.temporalidadDetalle ?? '',
            observacion: e.observacion ?? '',
          })),
        }}
      />
    </Contenedor>
  );
}
