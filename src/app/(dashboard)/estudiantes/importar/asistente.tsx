'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Loader2, Upload } from 'lucide-react';

import { Alerta, Badge, Button, Card, CardContent } from '@/components/ui';
import { formatearRut } from '@/lib/rut';
import {
  analizarArchivo,
  importarEstudiantes,
  type ResultadoAnalisis,
  type ResultadoImportacion,
} from './actions';

type Paso = 'seleccion' | 'revision' | 'listo';

export function AsistenteImportacion({ anio }: { anio: number }) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>('seleccion');
  const [analisis, setAnalisis] = useState<ResultadoAnalisis | null>(null);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function alAnalizar(formData: FormData) {
    setError(null);
    iniciar(async () => {
      const r = await analizarArchivo(formData);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAnalisis(r);
      setPaso('revision');
    });
  }

  function alImportar() {
    if (!analisis?.filas) return;
    setError(null);
    iniciar(async () => {
      const r = await importarEstudiantes(JSON.stringify(analisis.filas));
      if (r.error) {
        setError(r.error);
        return;
      }
      setResultado(r);
      setPaso('listo');
      router.refresh();
    });
  }

  // ─────────────────────────── Paso 3: resultado ───────────────────────────
  if (paso === 'listo' && resultado) {
    return (
      <Card>
        <CardContent className="text-center py-10">
          <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto mb-4" />
          <h3 className="font-semibold text-slate-900 text-lg">Importación completada</h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-7 max-w-lg mx-auto">
            {[
              { etiqueta: 'Creados', valor: resultado.creados ?? 0 },
              { etiqueta: 'Actualizados', valor: resultado.actualizados ?? 0 },
              { etiqueta: 'Matriculados', valor: resultado.matriculados ?? 0 },
              { etiqueta: 'Apoderados', valor: resultado.apoderadosVinculados ?? 0 },
            ].map((m) => (
              <div key={m.etiqueta} className="bg-slate-50 rounded-lg py-3">
                <div className="text-2xl font-semibold text-slate-900 tabular-nums">{m.valor}</div>
                <div className="text-xs text-slate-500">{m.etiqueta}</div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-3 mt-8">
            <Button variante="contorno" onClick={() => { setPaso('seleccion'); setAnalisis(null); setResultado(null); }}>
              Importar otro archivo
            </Button>
            <Button onClick={() => router.push('/estudiantes')}>Ver estudiantes</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  // ─────────────────────────── Paso 2: revisión ───────────────────────────
  if (paso === 'revision' && analisis?.filas && analisis.resumen) {
    const { resumen, filas } = analisis;
    const conError = filas.filter((f) => f.errores.length > 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { etiqueta: 'Filas válidas', valor: resumen.validas, color: 'text-emerald-700' },
            { etiqueta: 'Con errores', valor: resumen.conError, color: 'text-red-700' },
            { etiqueta: 'Nuevos', valor: resumen.nuevos, color: 'text-blue-700' },
            { etiqueta: 'A actualizar', valor: resumen.actualizados, color: 'text-amber-700' },
          ].map((m) => (
            <Card key={m.etiqueta}>
              <CardContent className="py-3">
                <div className={`text-2xl font-semibold tabular-nums ${m.color}`}>{m.valor}</div>
                <div className="text-xs text-slate-500">{m.etiqueta}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        {resumen.conError > 0 && (
          <Alerta tipo="advertencia">
            {resumen.conError} fila(s) tienen errores y <strong>no se importarán</strong>. Corrija
            el archivo y vuelva a cargarlo si desea incluirlas.
          </Alerta>
        )}

        {conError.length > 0 && (
          <Card>
            <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600" />
              <h3 className="font-medium text-slate-900 text-sm">Filas con problemas</h3>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 sticky top-0">
                  <tr className="text-left text-xs font-medium text-slate-500 uppercase">
                    <th className="px-4 py-2">Línea</th>
                    <th className="px-4 py-2">RUT</th>
                    <th className="px-4 py-2">Nombre</th>
                    <th className="px-4 py-2">Problemas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {conError.slice(0, 100).map((f) => (
                    <tr key={f.linea} className="bg-red-50/40">
                      <td className="px-4 py-2 tabular-nums text-slate-500">{f.linea}</td>
                      <td className="px-4 py-2 tabular-nums">{f.rut || '—'}</td>
                      <td className="px-4 py-2">
                        {f.apellidos}, {f.nombres}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1">
                          {f.errores.map((e, i) => (
                            <Badge key={i} className="bg-red-50 text-red-800 ring-red-600/20">
                              {e}
                            </Badge>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {resumen.validas > 0 && (
          <Card>
            <div className="px-5 py-3 border-b border-slate-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <h3 className="font-medium text-slate-900 text-sm">
                Se importarán {resumen.validas} estudiante(s)
              </h3>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 sticky top-0">
                  <tr className="text-left text-xs font-medium text-slate-500 uppercase">
                    <th className="px-4 py-2">RUT</th>
                    <th className="px-4 py-2">Estudiante</th>
                    <th className="px-4 py-2">Curso</th>
                    <th className="px-4 py-2">Apoderado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filas
                    .filter((f) => f.errores.length === 0)
                    .slice(0, 100)
                    .map((f) => (
                      <tr key={f.linea}>
                        <td className="px-4 py-2 tabular-nums">{formatearRut(f.rut)}</td>
                        <td className="px-4 py-2">
                          {f.apellidos}, {f.nombres}
                        </td>
                        <td className="px-4 py-2 text-slate-600">{f.curso || '—'}</td>
                        <td className="px-4 py-2 text-slate-600">{f.apoderadoNombre || '—'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {error && <Alerta tipo="error">{error}</Alerta>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            variante="contorno"
            onClick={() => {
              setPaso('seleccion');
              setAnalisis(null);
            }}
            disabled={pendiente}
          >
            Elegir otro archivo
          </Button>
          <Button onClick={alImportar} disabled={pendiente || resumen.validas === 0}>
            {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
            Confirmar e importar {resumen.validas} estudiante(s)
          </Button>
        </div>
      </div>
    );
  }

  // ─────────────────────────── Paso 1: selección ───────────────────────────
  return (
    <Card>
      <form action={alAnalizar}>
        <CardContent className="py-10 text-center">
          <FileSpreadsheet className="w-11 h-11 text-slate-300 mx-auto mb-4" />
          <h3 className="font-medium text-slate-900">Seleccione el archivo de nómina</h3>
          <p className="text-sm text-slate-500 mt-1 mb-6">
            Se analizará sin guardar nada: podrá revisar el resultado antes de confirmar.
          </p>

          <input
            type="file"
            name="archivo"
            accept=".xlsx,.xls,.csv"
            required
            className="block mx-auto text-sm text-slate-600 max-w-sm
                       file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0
                       file:text-sm file:font-medium file:bg-slate-100 file:text-slate-700
                       hover:file:bg-slate-200 file:cursor-pointer"
          />

          {error && (
            <div className="mt-5 max-w-lg mx-auto text-left">
              <Alerta tipo="error">{error}</Alerta>
            </div>
          )}

          <Button type="submit" className="mt-6" disabled={pendiente}>
            {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Analizar archivo para {anio}
          </Button>
        </CardContent>
      </form>
    </Card>
  );
}
