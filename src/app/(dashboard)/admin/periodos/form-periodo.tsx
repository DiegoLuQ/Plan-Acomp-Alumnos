'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { Loader2, Plus } from 'lucide-react';

import { Alerta, Button, Input, Label } from '@/components/ui';
import { crearPeriodo, type EstadoAccion } from './actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
      Crear año escolar
    </Button>
  );
}

export function FormPeriodo({ anioSugerido }: { anioSugerido: number }) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(crearPeriodo, {});

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Label htmlFor="anio" requerido>
          Año
        </Label>
        <Input
          id="anio"
          name="anio"
          type="number"
          min={2000}
          max={2100}
          defaultValue={anioSugerido}
          required
        />
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <Boton />
    </form>
  );
}
