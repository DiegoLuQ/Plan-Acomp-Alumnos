'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { EstadoPauta } from '@prisma/client';
import { Loader2 } from 'lucide-react';

import { Select } from '@/components/ui';
import { ETIQUETA_ESTADO_PAUTA } from '@/lib/utils';
import { cambiarEstadoPauta } from './actions';

const ESTADOS_DISPONIBLES: EstadoPauta[] = [
  'BORRADOR',
  'EN_PROCESO',
  'ELABORADA',
  'FINALIZADA',
  'ARCHIVADA',
];

export function SelectorEstadoPauta({
  pautaId,
  estadoActual,
}: {
  pautaId: string;
  estadoActual: EstadoPauta;
}) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoPauta>(estadoActual);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [pendiente, iniciar] = useTransition();

  function alCambiar(nuevo: EstadoPauta) {
    if (nuevo === estado) return;
    const anterior = estado;
    setEstado(nuevo);
    setMensaje(null);

    iniciar(async () => {
      const r = await cambiarEstadoPauta(pautaId, nuevo);
      if (r.error) {
        setEstado(anterior);
        setMensaje({ tipo: 'error', texto: r.error });
        return;
      }
      setMensaje({ tipo: 'ok', texto: r.exito ?? 'Estado actualizado.' });
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex items-center gap-1.5">
        <label htmlFor="estado-pauta" className="text-xs text-slate-500">
          Estado:
        </label>
        <Select
          id="estado-pauta"
          value={estado}
          onChange={(e) => alCambiar(e.target.value as EstadoPauta)}
          disabled={pendiente}
          className="h-8 text-xs w-auto min-w-[9rem]"
        >
          {ESTADOS_DISPONIBLES.map((op) => (
            <option key={op} value={op}>
              {ETIQUETA_ESTADO_PAUTA[op]}
            </option>
          ))}
        </Select>
        {pendiente && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
      </div>
      {mensaje && (
        <span
          className={
            mensaje.tipo === 'error'
              ? 'text-xs text-red-700'
              : 'text-xs text-emerald-700'
          }
        >
          {mensaje.texto}
        </span>
      )}
    </div>
  );
}
