import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta } from '@/components/ui';
import { exigirSesion, getPeriodoActivo, exigirEnPagina } from '@/lib/session';
import { DisenadorPauta } from '@/components/pautas/disenador-pauta';
import { OBJETIVO_GENERAL_POR_DEFECTO } from '@/components/pautas/tipos';
import { cargarCatalogosPauta } from '../datos';

export const metadata = { title: 'Crear pauta' };

export default async function CrearPautaPage({
  searchParams,
}: {
  searchParams: { estudiante?: string };
}) {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'pauta.crear');

  const periodo = await getPeriodoActivo();

  if (!periodo) {
    return (
      <Contenedor className="max-w-3xl">
        <EncabezadoPagina titulo="Crear pauta" />
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
        </Alerta>
      </Contenedor>
    );
  }

  if (periodo.cerrado) {
    return (
      <Contenedor className="max-w-3xl">
        <EncabezadoPagina titulo="Crear pauta" />
        <Alerta tipo="advertencia">
          El año {periodo.anio} está cerrado y no admite nuevas pautas. Cambie de año escolar en
          el selector superior.
        </Alerta>
      </Contenedor>
    );
  }

  const catalogos = await cargarCatalogosPauta();

  // Preselección al llegar desde la ficha del estudiante
  const preseleccionado =
    searchParams.estudiante &&
    catalogos.estudiantes.some((e) => e.id === searchParams.estudiante)
      ? searchParams.estudiante
      : '';

  return (
    <Contenedor className="max-w-3xl">
      <Link
        href="/pautas"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a pautas
      </Link>

      <EncabezadoPagina
        titulo="Nueva pauta de acompañamiento"
        descripcion={`Año escolar ${periodo.anio}. El borrador se guarda automáticamente cada 30 segundos.`}
      />

      {catalogos.estudiantes.length === 0 ? (
        <Alerta tipo="advertencia">
          No hay estudiantes con matrícula vigente en {periodo.anio}. Importe la nómina o
          matricule estudiantes antes de crear pautas.
        </Alerta>
      ) : (
        <DisenadorPauta
          modo="crear"
          anio={periodo.anio}
          estudiantes={catalogos.estudiantes}
          dimensiones={catalogos.dimensiones}
          responsables={catalogos.responsables}
          usuarios={catalogos.usuarios}
          datosIniciales={{
            estudianteId: preseleccionado,
            objetivoGeneral: OBJETIVO_GENERAL_POR_DEFECTO,
            promedioFinal: '',
            porcentajeAsistencia: '',
            asignaturasReprobadas: '0',
            riesgoRepitencia: false,
            estudianteRepite: false,
            promovidoSinCondiciones: false,
            coCreadorIds: [],
            estrategias: [],
          }}
        />
      )}
    </Contenedor>
  );
}
