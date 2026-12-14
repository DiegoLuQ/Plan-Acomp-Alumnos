'use client';

import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { Building2, Check, ChevronDown, Loader2 } from 'lucide-react';

import { Alerta } from '@/components/ui';
import { cambiarColegio, type EstadoCambioColegio } from '@/app/(dashboard)/actions';

interface Props {
  /** Establecimientos a los que esta persona puede entrar. */
  colegios: { id: string; nombre: string }[];
  colegioActivoId: string;
  nombreColegioActivo: string;
}

function OpcionColegio({ id, nombre, activo }: { id: string; nombre: string; activo: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      name="colegioId"
      value={id}
      disabled={pending || activo}
      className={[
        'w-full flex items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors',
        activo ? 'text-slate-900 font-medium' : 'text-slate-600 hover:bg-slate-50',
        pending ? 'opacity-60' : '',
      ].join(' ')}
    >
      {activo ? (
        <Check className="w-4 h-4 shrink-0 text-blue-800" />
      ) : pending ? (
        <Loader2 className="w-4 h-4 shrink-0 animate-spin text-slate-400" />
      ) : (
        <Building2 className="w-4 h-4 shrink-0 text-slate-400" />
      )}
      <span className="truncate">{nombre}</span>
    </button>
  );
}

/**
 * Alterna entre los establecimientos a los que la persona tiene acceso.
 *
 * Ya no pide contraseña: con identidad única la sesión está autenticada una
 * sola vez y el cambio solo mueve el contexto. Quién puede entrar a dónde lo
 * decide el servidor a partir de las membresías, no este componente.
 */
export function SelectorColegio({ colegios, colegioActivoId, nombreColegioActivo }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion] = useFormState<EstadoCambioColegio, FormData>(cambiarColegio, {});

  // Con un solo establecimiento no hay nada que elegir.
  if (colegios.length <= 1) {
    return <div className="text-sm font-medium text-slate-900 truncate">{nombreColegioActivo}</div>;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="flex items-center gap-1.5 -ml-2 px-2 py-1 rounded-md text-sm font-medium text-slate-900 hover:bg-slate-100 transition-colors max-w-full sm:max-w-[18rem]"
      >
        <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="truncate">{nombreColegioActivo}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {abierto && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAbierto(false)} />

          <div className="absolute left-0 top-full mt-1.5 z-20 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Cambiar de establecimiento
              </p>
            </div>

            <form action={accion} className="py-1 max-h-80 overflow-y-auto">
              {colegios.map((c) => (
                <OpcionColegio
                  key={c.id}
                  id={c.id}
                  nombre={c.nombre}
                  activo={c.id === colegioActivoId}
                />
              ))}
            </form>

            {estado?.error && (
              <div className="px-3 pb-3 pt-1">
                <Alerta tipo="error">{estado?.error}</Alerta>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
