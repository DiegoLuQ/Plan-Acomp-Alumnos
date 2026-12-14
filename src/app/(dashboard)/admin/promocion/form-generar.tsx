'use client';

import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { ArrowRight, Loader2 } from 'lucide-react';

import { Alerta, Button, Label, Select } from '@/components/ui';
import { generarProceso, type EstadoAccion } from './actions';

interface PeriodoOpcion {
  id: string;
  anio: number;
  cerrado: boolean;
  cursos: number;
  matriculas: number;
}

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
      Generar propuesta
    </Button>
  );
}

export function FormGenerar({ periodos }: { periodos: PeriodoOpcion[] }) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(generarProceso, {});

  // `periodos` viene ordenado de mayor a menor. El año que se cierra es el más
  // antiguo que siga abierto y tenga matrículas; sin ese dato, el más antiguo
  // abierto. Tomar el primero de la lista propondría el año futuro, que está vacío.
  const abiertos = periodos.filter((p) => !p.cerrado);
  const conMatriculas = abiertos.filter((p) => p.matriculas > 0);
  const sugerido = (conMatriculas.length > 0 ? conMatriculas : abiertos).at(-1);

  const [origenId, setOrigenId] = useState(sugerido?.id ?? '');

  const origen = periodos.find((p) => p.id === origenId);
  const candidatosDestino = origen ? periodos.filter((p) => p.anio > origen.anio) : [];
  const destino = candidatosDestino[candidatosDestino.length - 1];

  return (
    <form action={accion} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="periodoOrigenId" requerido>
            Año que se cierra
          </Label>
          <Select
            id="periodoOrigenId"
            name="periodoOrigenId"
            value={origenId}
            onChange={(e) => setOrigenId(e.target.value)}
            required
          >
            {periodos.map((p) => (
              <option key={p.id} value={p.id} disabled={p.cerrado}>
                {p.anio} {p.cerrado ? '(cerrado)' : `— ${p.matriculas} matrícula(s)`}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <Label htmlFor="periodoDestinoId" requerido>
            Año de destino
          </Label>
          <Select
            id="periodoDestinoId"
            name="periodoDestinoId"
            defaultValue={destino?.id}
            required
          >
            {candidatosDestino.length === 0 ? (
              <option value="">Sin años posteriores disponibles</option>
            ) : (
              candidatosDestino.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.anio} — {p.cursos} curso(s)
                </option>
              ))
            )}
          </Select>
        </div>
      </div>

      {candidatosDestino.length === 0 && origen && (
        <Alerta tipo="advertencia">
          No hay años posteriores a {origen.anio}. Cree el año de destino antes de continuar.
        </Alerta>
      )}

      {destino && destino.cursos === 0 && (
        <Alerta tipo="advertencia">
          El año {destino.anio} no tiene cursos creados. Créelos en{' '}
          <strong>Administración → Cursos</strong> antes de generar la promoción.
        </Alerta>
      )}

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}

      <div className="flex justify-end">
        <Boton />
      </div>
    </form>
  );
}
