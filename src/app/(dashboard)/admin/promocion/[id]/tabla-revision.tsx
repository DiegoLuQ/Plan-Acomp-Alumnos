'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ResultadoAcademico } from '@prisma/client';
import { AlertTriangle, CheckCircle2, Loader2, PlayCircle } from 'lucide-react';

import { Alerta, Badge, Button, Card, CardContent, Select } from '@/components/ui';
import { formatearRut } from '@/lib/rut';
import { COLOR_RESULTADO, ETIQUETA_RESULTADO, cn } from '@/lib/utils';
import { actualizarDetalle, aplicarProceso } from '../actions';

interface Detalle {
  id: string;
  nombre: string;
  rut: string;
  cursoOrigen: string;
  cursoDestinoId: string | null;
  resultado: ResultadoAcademico;
  motivo: string | null;
  requiereRevision: boolean;
  observacion: string | null;
  promedio: number | null;
  asistencia: number | null;
  reprobadas: number;
}

export function TablaRevision({
  procesoId,
  aplicado,
  cursosDestino,
  anioDestino,
  detalles,
}: {
  procesoId: string;
  aplicado: boolean;
  cursosDestino: { id: string; nombre: string }[];
  anioDestino: number;
  detalles: Detalle[];
}) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<'todos' | 'revision' | 'repite'>('todos');
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const [guardandoId, setGuardandoId] = useState<string | null>(null);

  const visibles = useMemo(() => {
    if (filtro === 'revision') return detalles.filter((d) => d.requiereRevision);
    if (filtro === 'repite') return detalles.filter((d) => d.resultado === 'REPITE');
    return detalles;
  }, [detalles, filtro]);

  const porRevisar = detalles.filter((d) => d.requiereRevision).length;
  const puedeAplicar =
    !aplicado &&
    porRevisar === 0 &&
    detalles.every((d) => d.resultado !== 'PENDIENTE');

  function cambiar(id: string, cambios: Parameters<typeof actualizarDetalle>[1]) {
    setGuardandoId(id);
    setError(null);
    iniciar(async () => {
      try {
        await actualizarDetalle(id, cambios);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error al guardar.');
      } finally {
        setGuardandoId(null);
      }
    });
  }

  function aplicar() {
    setError(null);
    setExito(null);
    iniciar(async () => {
      const r = await aplicarProceso(procesoId);
      if (r.error) {
        setError(r.error);
        return;
      }
      setExito(r.exito ?? 'Proceso aplicado.');
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex gap-1.5">
            {(
              [
                ['todos', `Todos (${detalles.length})`],
                ['revision', `Requieren revisión (${porRevisar})`],
                ['repite', `Repiten (${detalles.filter((d) => d.resultado === 'REPITE').length})`],
              ] as const
            ).map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setFiltro(valor)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                  filtro === valor
                    ? 'bg-blue-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                )}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          {!aplicado && (
            <Button className="sm:ml-auto" onClick={aplicar} disabled={pendiente || !puedeAplicar}>
              {pendiente ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PlayCircle className="w-4 h-4" />
              )}
              Aplicar promoción
            </Button>
          )}
        </CardContent>
      </Card>

      {error && <Alerta tipo="error">{error}</Alerta>}
      {exito && <Alerta tipo="exito">{exito}</Alerta>}

      {!aplicado && !puedeAplicar && porRevisar === 0 && (
        <Alerta tipo="advertencia">
          Algunos estudiantes siguen en estado &quot;Pendiente&quot;. Asigne un resultado a cada
          uno para poder aplicar el proceso.
        </Alerta>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                <th className="px-4 py-3">Estudiante</th>
                <th className="px-4 py-3">Curso {new Date().getFullYear()}</th>
                <th className="px-4 py-3 text-right">Prom.</th>
                <th className="px-4 py-3 text-right">Asist.</th>
                <th className="px-4 py-3 text-right">Repr.</th>
                <th className="px-4 py-3">Resultado</th>
                <th className="px-4 py-3">Curso {anioDestino}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibles.map((d) => (
                <tr
                  key={d.id}
                  className={cn(
                    d.requiereRevision && 'bg-amber-50/50',
                    guardandoId === d.id && 'opacity-50',
                  )}
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-start gap-1.5">
                      {d.requiereRevision && (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-slate-900">{d.nombre}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {formatearRut(d.rut)}
                        </div>
                        {d.motivo && (
                          <div className="text-[11px] text-slate-500 mt-0.5 max-w-md">
                            {d.motivo}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{d.cursoOrigen}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                    {d.promedio?.toFixed(1) ?? '—'}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-2.5 text-right tabular-nums',
                      d.asistencia != null && d.asistencia < 85
                        ? 'text-red-700 font-medium'
                        : 'text-slate-600',
                    )}
                  >
                    {d.asistencia != null ? `${d.asistencia.toFixed(1)}%` : '—'}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-2.5 text-right tabular-nums',
                      d.reprobadas > 0 ? 'text-red-700 font-medium' : 'text-slate-600',
                    )}
                  >
                    {d.reprobadas}
                  </td>
                  <td className="px-4 py-2.5">
                    {aplicado ? (
                      <Badge className={COLOR_RESULTADO[d.resultado]}>
                        {ETIQUETA_RESULTADO[d.resultado]}
                      </Badge>
                    ) : (
                      <Select
                        value={d.resultado}
                        onChange={(e) =>
                          cambiar(d.id, { resultado: e.target.value as ResultadoAcademico })
                        }
                        disabled={pendiente}
                        className="h-8 text-xs w-44"
                      >
                        {Object.values(ResultadoAcademico).map((r) => (
                          <option key={r} value={r}>
                            {ETIQUETA_RESULTADO[r]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    {aplicado ? (
                      <span className="text-slate-600">
                        {cursosDestino.find((c) => c.id === d.cursoDestinoId)?.nombre ?? '—'}
                      </span>
                    ) : (
                      <Select
                        value={d.cursoDestinoId ?? ''}
                        onChange={(e) =>
                          cambiar(d.id, { cursoDestinoId: e.target.value || null })
                        }
                        disabled={
                          pendiente ||
                          d.resultado === 'EGRESADO' ||
                          d.resultado === 'RETIRADO'
                        }
                        className="h-8 text-xs w-28"
                      >
                        <option value="">Sin curso</option>
                        {cursosDestino.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {visibles.length === 0 && (
          <div className="px-5 py-10 text-center">
            <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No hay casos en este filtro.</p>
          </div>
        )}
      </Card>
    </div>
  );
}
