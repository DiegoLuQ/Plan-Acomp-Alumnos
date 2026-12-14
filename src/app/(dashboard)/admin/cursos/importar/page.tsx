import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Button, Card, CardContent } from '@/components/ui';
import { exigirSesion, getPeriodoActivo, exigirEnPagina } from '@/lib/session';
import { AsistenteImportacionCursos } from './asistente';

export const metadata = { title: 'Importar cursos · Administración' };

export default async function ImportarCursosPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'curso.gestionar');

  const periodo = await getPeriodoActivo();

  return (
    <Contenedor className="max-w-4xl">
      <Link
        href="/admin/cursos"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a cursos
      </Link>

      <EncabezadoPagina
        titulo="Importar cursos"
        descripcion="Carga masiva de cursos desde Excel."
        acciones={
          periodo ? (
            <a href="/admin/cursos/importar/plantilla">
              <Button variante="contorno">
                <Download className="w-4 h-4" />
                Descargar plantilla
              </Button>
            </a>
          ) : undefined
        }
      />

      {!periodo ? (
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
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
                      {['Año', 'Nivel', 'Letra', 'Profesor jefe'].map((h) => (
                        <th key={h} className="px-3 py-2 border-r border-slate-200 font-medium text-left">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="text-slate-500">
                      <td className="px-3 py-2 border-r border-t border-slate-200">{periodo.anio}</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">1° Básico</td>
                      <td className="px-3 py-2 border-r border-t border-slate-200">A</td>
                      <td className="px-3 py-2 border-t border-slate-200">docente@colegio.cl</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <ul className="list-disc list-inside space-y-1 pt-2 text-slate-600">
                <li>
                  <strong>Obligatorias:</strong> Nivel y Letra. Si el Año queda vacío se usa{' '}
                  {periodo.anio}.
                </li>
                <li>
                  Nivel acepta el nombre (<em>1° Básico</em>, <em>I° Medio</em>, <em>Kínder</em>) o
                  el código (<em>B1</em>, <em>M1</em>, <em>K</em>). La plantilla trae la lista completa.
                </li>
                <li>
                  Profesor jefe es opcional: correo, RUT o nombre completo de un docente o
                  especialista activo del colegio.
                </li>
                <li>
                  Si el curso ya existe en ese año <strong>no se duplica</strong>: solo se actualiza
                  su profesor jefe.
                </li>
              </ul>
            </CardContent>
          </Card>

          <AsistenteImportacionCursos />
        </>
      )}
    </Contenedor>
  );
}
