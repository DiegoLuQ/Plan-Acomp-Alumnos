'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { Loader2, Plus } from 'lucide-react';

import { Alerta, Button, Input, Label, Select } from '@/components/ui';
import { NIVELES_CURSABLES, NOMBRE_NIVEL } from '@/lib/niveles';
import { crearCurso, type EstadoAccion } from './actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
      Crear curso
    </Button>
  );
}

export function FormCurso({
  periodos,
  periodoActivoId,
  docentes,
}: {
  periodos: { id: string; anio: number }[];
  periodoActivoId: string;
  docentes: { id: string; nombre: string }[];
}) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(crearCurso, {});

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Label htmlFor="periodoId" requerido>
          Año escolar
        </Label>
        <Select id="periodoId" name="periodoId" defaultValue={periodoActivoId} required>
          {periodos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.anio}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <Label htmlFor="nivel" requerido>
          Nivel
        </Label>
        <Select id="nivel" name="nivel" required>
          {NIVELES_CURSABLES.map((n) => (
            <option key={n} value={n}>
              {NOMBRE_NIVEL[n]}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <Label htmlFor="letra" requerido>
          Letra
        </Label>
        <Input
          id="letra"
          name="letra"
          maxLength={2}
          placeholder="A"
          className="uppercase"
          required
        />
      </div>

      <div>
        <Label htmlFor="profesorJefeId">Profesor jefe</Label>
        <Select id="profesorJefeId" name="profesorJefeId">
          <option value="">Sin asignar</option>
          {docentes.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre}
            </option>
          ))}
        </Select>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <Boton />
    </form>
  );
}
