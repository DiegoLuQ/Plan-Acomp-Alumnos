'use client';

import { useEffect, useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { EstadoEstrategia } from '@prisma/client';
import { Loader2, Plus } from 'lucide-react';

import { Alerta, Button, Label, Select, Textarea } from '@/components/ui';
import { ETIQUETA_ESTADO_ESTRATEGIA, fechaHoyChile } from '@/lib/utils';
import { registrarSeguimiento, type EstadoAccion } from './actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" tamano="sm" disabled={pending}>
      {pending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
      Registrar avance
    </Button>
  );
}

export function FormSeguimiento({
  estrategiaPautaId,
  estadoSugerido,
}: {
  estrategiaPautaId: string;
  estadoSugerido: EstadoEstrategia;
}) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(registrarSeguimiento, {});
  const [abierto, setAbierto] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Al guardar con éxito, limpiar y cerrar el formulario.
  useEffect(() => {
    if (estado?.exito) {
      formRef.current?.reset();
      setAbierto(false);
    }
  }, [estado?.exito]);

  if (!abierto) {
    return (
      <div className="flex items-center justify-between gap-3">
        {estado?.exito && <span className="text-xs text-emerald-700">{estado?.exito}</span>}
        <Button
          type="button"
          variante="contorno"
          tamano="sm"
          className="ml-auto"
          onClick={() => setAbierto(true)}
        >
          <Plus className="w-3.5 h-3.5" />
          Registrar avance
        </Button>
      </div>
    );
  }

  return (
    <form ref={formRef} action={accion} className="space-y-3">
      <input type="hidden" name="estrategiaPautaId" value={estrategiaPautaId} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`estado-${estrategiaPautaId}`} requerido>
            Estado de la estrategia
          </Label>
          <Select
            id={`estado-${estrategiaPautaId}`}
            name="estado"
            defaultValue={estadoSugerido}
            className="h-9 text-sm"
            required
          >
            {Object.values(EstadoEstrategia).map((e) => (
              <option key={e} value={e}>
                {ETIQUETA_ESTADO_ESTRATEGIA[e]}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor={`fecha-${estrategiaPautaId}`}>Fecha del registro</Label>
          <input
            id={`fecha-${estrategiaPautaId}`}
            name="fecha"
            type="date"
            defaultValue={fechaHoyChile()}
            className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm
                       focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800"
          />
        </div>
      </div>

      <div>
        <Label htmlFor={`obs-${estrategiaPautaId}`} requerido>
          Observación
        </Label>
        <Textarea
          id={`obs-${estrategiaPautaId}`}
          name="observacion"
          rows={2}
          placeholder="Describa el avance observado en este período..."
          className="text-sm"
          required
        />
      </div>


      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variante="fantasma" tamano="sm" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
        <Boton />
      </div>
    </form>
  );
}
