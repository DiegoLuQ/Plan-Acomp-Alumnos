'use client';

import { useEffect, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';

import { Alerta, Button, Input, Label, Select } from '@/components/ui';
import { elegirColegio, iniciarSesion, type EstadoLogin } from './actions';

function BotonEnviar({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </Button>
  );
}

/**
 * Segundo paso: la contraseña ya fue validada y calzó en más de un
 * establecimiento. Solo se elige el colegio; el servidor se apoya en la cookie
 * de pre-autenticación, no en la clave.
 */
function PasoColegio({
  opciones,
  onVolver,
}: {
  opciones: { id: string; nombre: string }[];
  onVolver: (error?: string) => void;
}) {
  const [estado, accion] = useFormState<EstadoLogin, FormData>(elegirColegio, {});

  useEffect(() => {
    if (estado?.reiniciar) onVolver(estado.error);
  }, [estado, onVolver]);

  const lista = estado?.opcionesColegio ?? opciones;

  return (
    <form action={accion} className="space-y-4">
      <Alerta tipo="info">Tiene acceso a más de un establecimiento. Indique en cuál desea ingresar.</Alerta>

      <div>
        <Label htmlFor="colegioId" requerido>
          Establecimiento
        </Label>
        <Select id="colegioId" name="colegioId" required autoFocus>
          {lista.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Select>
      </div>

      {estado?.error && !estado.reiniciar && <Alerta tipo="error">{estado.error}</Alerta>}

      <BotonEnviar>Ingresar</BotonEnviar>

      <button
        type="button"
        onClick={() => onVolver()}
        className="w-full text-sm text-gray-500 hover:text-gray-700"
      >
        Usar otra cuenta
      </button>
    </form>
  );
}

export function FormLogin() {
  const [estado, accion] = useFormState<EstadoLogin, FormData>(iniciarSesion, {});
  // Estado del paso 1 cuyo selector de colegio se descartó (volver o expiración).
  const [descartado, setDescartado] = useState<EstadoLogin | null>(null);
  const [errorPaso2, setErrorPaso2] = useState<string>();

  if (estado?.opcionesColegio && descartado !== estado) {
    return (
      <PasoColegio
        opciones={estado.opcionesColegio}
        onVolver={(error) => {
          setErrorPaso2(error);
          setDescartado(estado);
        }}
      />
    );
  }

  const error = descartado === estado ? errorPaso2 : estado?.error;

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Label htmlFor="email" requerido>
          Correo electrónico
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nombre@colegio.cl"
          required
          autoFocus
        />
      </div>

      <div>
        <Label htmlFor="password" requerido>
          Contraseña
        </Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>

      {error && <Alerta tipo="error">{error}</Alerta>}

      <BotonEnviar>Ingresar</BotonEnviar>
    </form>
  );
}
