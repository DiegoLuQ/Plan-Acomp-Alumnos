'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { Loader2, Save } from 'lucide-react';

import { Alerta, Button, Input, Label } from '@/components/ui';
import { guardarEstablecimiento, type EstadoAccion } from './actions';

interface Props {
  colegio: {
    nombre: string;
    rbd: string;
  };
}

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
      Guardar cambios
    </Button>
  );
}

export function FormEstablecimiento({ colegio }: Props) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(guardarEstablecimiento, {});

  return (
    <form action={accion} className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="nombre" requerido>
            Nombre
          </Label>
          <Input id="nombre" name="nombre" defaultValue={colegio.nombre} required />
        </div>

        <div>
          <Label htmlFor="rbd" requerido>
            RBD
          </Label>
          <Input id="rbd" name="rbd" inputMode="numeric" defaultValue={colegio.rbd} required />
        </div>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <Boton />
    </form>
  );
}
