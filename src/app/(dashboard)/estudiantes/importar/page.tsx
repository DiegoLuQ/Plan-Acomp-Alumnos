import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Button, Card, CardContent } from '@/components/ui';
import { exigirSesion, getPeriodoActivo, exigirEnPagina } from '@/lib/session';
import { AsistenteImportacion } from './asistente';

export const metadata = { title: 'Importar estudiantes' };

export default async function ImportarPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'estudiante.importar');

  const periodo = await getPeriodoActivo();

  return (
    <Contenedor className="max-w-4xl">
      <Link
        href="/estudiantes"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a estudiantes
      </Link>

      <EncabezadoPagina
        titulo="Importar nómina"
        descripcion={`Carga masiva de estudiantes para el año ${periodo?.anio ?? ''}.`}
      />

      {!periodo ? (
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
        </Alerta>
      ) : periodo.cerrado ? (
        <Alerta tipo="advertencia">
          El año {periodo.anio} está cerrado y no admite nuevas importaciones.
        </Alerta>
      ) : (
        <>
          <Card className="mb-5">
            <CardContent className="text-sm text-slate-600 space-y-2">
              <p className="font-medium text-slate-900">Formato esperado</p>
              <p>
                La primera fila debe contener los encabezados. Se reconocen archivos{' '}
                <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.xlsx</code>,{' '}
                <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.xls</code> y{' '}
                <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.csv</code>.
              </p>
              <div className="overflow-x-auto mt-3">
                <table className="text-xs border border-slate-200 rounded">
                  <thead className="bg-slate-50">
                    <tr>
                      {['RUT', 'Nombres', 'Apellidos', 'Curso', 'N° Lista', 'Apoderado', 'RUT Apoderado', 'Email Apoderado'].map(
                        (h) => (
                          <th key={h} className="px-3 py-2 border-r border-slate-200 font-medium text-left">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="text-slate-500">
                      <td className="px-3 py-2 border-r border-t border-slate-200">21345678-9</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">Ana María</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">Pérez Soto</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">1°A</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">12</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">Rosa Soto</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">10123456-7</td>
                      <td className="px-3 py-2 border-t border-slate-200">rosa@correo.cl</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <ul className="list-disc list-inside space-y-1 pt-2 text-slate-600">
                <li>
                  <strong>Obligatorias:</strong> RUT, Nombres y Apellidos. El resto es opcional.
                </li>
                <li>
                  El RUT se valida con su dígito verificador y se usa como clave: reimportar el
                  mismo archivo <strong>actualiza</strong> los datos en vez de duplicar estudiantes.
                </li>
                <li>El curso debe coincidir con uno ya creado en el año escolar.</li>
              </ul>
            </CardContent>
          </Card>

          <AsistenteImportacion anio={periodo.anio} />
        </>
      )}
    </Contenedor>
  );
}
