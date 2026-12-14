import { notFound } from 'next/navigation';

import { getContexto } from '@/lib/session';
import { puedeEditar, soloParticipante } from '../../permisos-pauta';
import { EditorCompromisosPauta, type CompromisoStateItem } from './editor-compromisos';

export const metadata = { title: 'Carta de Compromiso Familia - Colegio (Anexo 7)' };

export default async function CartaCompromisoPage({ params }: { params: { id: string } }) {
  const { db, sesion } = await getContexto();

  const [pauta, colegio, catalogo] = await Promise.all([
    db.pautaAcompanamiento.findFirst({
      where: { id: params.id, deletedAt: null, ...soloParticipante(sesion.usuarioId) },
      include: {
        periodo: { select: { anio: true, fechaInicio: true, fechaTermino: true, cerrado: true } },
        coCreadores: { select: { usuarioId: true } },
        documentos: { select: { tipo: true } },
        estudiante: {
          select: {
            rut: true,
            nombres: true,
            apellidos: true,
            apoderados: {
              where: { apoderado: { deletedAt: null } },
              orderBy: { esTitular: 'desc' },
              take: 1,
              include: {
                apoderado: {
                  select: {
                    rut: true,
                    nombre: true,
                    email: true,
                    telefono: true,
                  },
                },
              },
            },
          },
        },
        creador: { select: { persona: { select: { nombre: true } } } },
        compromisosSeleccionados: {
          orderBy: { orden: 'asc' },
        },
      },
    }),
    db.colegio.findFirst({
      where: { id: sesion.colegioId },
      select: { nombre: true, logoUrl: true },
    }),
    db.compromisoCatalogo.findMany({
      where: {
        activo: true,
        OR: [{ colegioId: sesion.colegioId }, { colegioId: null }],
      },
      orderBy: [{ seccion: 'asc' }, { orden: 'asc' }],
    }),
  ]);

  if (!pauta) notFound();

  const apoderadoRel = pauta.estudiante.apoderados[0];
  const apoderado = apoderadoRel?.apoderado;

  // Si la pauta ya tiene selecciones guardadas, usarlas; si no, inicializar desde el catálogo
  let compromisosIniciales: CompromisoStateItem[] = [];

  if (pauta.compromisosSeleccionados.length > 0) {
    compromisosIniciales = pauta.compromisosSeleccionados.map((c) => ({
      id: c.id,
      compromisoBaseId: c.compromisoBaseId,
      seccion: c.seccion,
      categoria: c.categoria,
      texto: c.texto,
      asumido: c.asumido,
      orden: c.orden,
    }));
  } else {
    compromisosIniciales = catalogo.map((cat, i) => ({
      compromisoBaseId: cat.id,
      seccion: cat.seccion,
      categoria: cat.categoria,
      texto: cat.texto,
      asumido: false,
      orden: i,
    }));
  }

  return (
    <EditorCompromisosPauta
      pautaId={pauta.id}
      colegioNombre={colegio?.nombre ?? '—'}
      colegioLogoUrl={colegio?.logoUrl ?? null}
      creadorNombre={pauta.creador.persona.nombre}
      estudianteNombre={`${pauta.estudiante.apellidos}, ${pauta.estudiante.nombres}`}
      estudianteRut={pauta.estudiante.rut}
      cursoTexto={pauta.cursoTexto}
      anio={pauta.periodo.anio}
      fechaInicio={pauta.compromisosFechaInicio ?? pauta.periodo.fechaInicio}
      fechaTermino={pauta.compromisosFechaTermino ?? pauta.periodo.fechaTermino}
      apoderadoNombre={apoderado?.nombre ?? ''}
      apoderadoRut={apoderado?.rut ?? ''}
      parentesco={apoderadoRel?.parentesco ?? 'Apoderado/a'}
      apoderadoTelefono={apoderado?.telefono ?? ''}
      apoderadoEmail={apoderado?.email ?? ''}
      compromisosIniciales={compromisosIniciales}
      otrosCompromisosIniciales={pauta.compromisosOtrosFamilia ?? ''}
      // Las fechas que muestra el formulario pueden ser un valor por defecto:
      // solo cuentan como guardadas si están en la pauta.
      yaGuardado={
        pauta.compromisosSeleccionados.length > 0 &&
        pauta.compromisosFechaInicio !== null &&
        pauta.compromisosFechaTermino !== null
      }
      soloLectura={
        !puedeEditar(pauta, sesion.usuarioId, sesion.rol) ||
        pauta.periodo.cerrado ||
        pauta.estado === 'ARCHIVADA'
      }
    />
  );
}
