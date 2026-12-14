'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { KeyRound, Loader2 } from 'lucide-react';

import { Alerta, Button, Input, Label } from '@/components/ui';
import { cambiarPassword, type EstadoCambioPassword } from './actions';

function BotonEnviar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
      Guardar contraseña
    </Button>
  );
}

export function FormPassword() {
  const [estado, accion] = useFormState<EstadoCambioPassword, FormData>(cambiarPassword, {});

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Label htmlFor="nueva" requerido>
          Contraseña nueva
        </Label>
        <Input
          id="nueva"
          name="nueva"
          type="password"
          autoComplete="new-password"
          required
          autoFocus
        />
        <p className="text-xs text-slate-500 mt-1">
          Mínimo 8 caracteres, con letras y números.
        </p>
      </div>

      <div>
        <Label htmlFor="confirmacion" requerido>
          Repita la contraseña nueva
        </Label>
        <Input
          id="confirmacion"
          name="confirmacion"
          type="password"
          autoComplete="new-password"
          required
        />
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}

      <BotonEnviar />
    </form>
  );
}
