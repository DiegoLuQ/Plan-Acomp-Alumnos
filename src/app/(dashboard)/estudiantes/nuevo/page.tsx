import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Card, CardContent } from '@/components/ui';
import { getContexto, getPeriodoActivo, exigirEnPagina } from '@/lib/session';
import { FormEstudiante } from './form-estudiante';

export const metadata = { title: 'Nuevo estudiante' };

export default async function NuevoEstudiantePage() {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'estudiante.gestionar');

  const periodo = await getPeriodoActivo();

  const cursos = periodo
    ? await db.curso.findMany({
        where: { periodoId: periodo.id },
        orderBy: [{ nivel: 'asc' }, { letra: 'asc' }],
        select: { id: true, nombre: true },
      })
    : [];

  return (
    <Contenedor className="max-w-2xl">
      <Link
        href="/estudiantes"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a estudiantes
      </Link>

      <EncabezadoPagina titulo="Nuevo estudiante" />

      {!periodo ? (
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
        </Alerta>
      ) : (
        <Card>
          <CardContent>
            <FormEstudiante cursos={cursos} anio={periodo.anio} />
          </CardContent>
        </Card>
      )}
    </Contenedor>
  );
}
