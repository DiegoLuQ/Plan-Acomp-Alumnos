'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Trash2 } from 'lucide-react';

import { Alerta, Button, Modal } from '@/components/ui';
import { eliminarPauta } from './actions';

export function BotonEliminarPauta({
  pautaId,
  estudiante,
}: {
  pautaId: string;
  estudiante: string;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function eliminar() {
    setError(null);
    iniciar(async () => {
      const r = await eliminarPauta(pautaId);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAbierto(true);
          setError(null);
        }}
        title="Eliminar pauta"
        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <Modal
        abierto={abierto}
        onCerrar={() => !pendiente && setAbierto(false)}
        titulo="Eliminar pauta"
        acciones={
          <>
            <Button variante="contorno" onClick={() => setAbierto(false)} disabled={pendiente}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={eliminar} disabled={pendiente}>
              {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
              Eliminar
            </Button>
          </>
        }
      >
        <p>
          ¿Eliminar la pauta de acompañamiento de <strong>{estudiante}</strong>?
        </p>
        <Alerta tipo="advertencia">
          La pauta y su bitácora de seguimiento dejarán de aparecer en el sistema. La eliminación
          queda en el registro de auditoría.
        </Alerta>
        {error && <Alerta tipo="error">{error}</Alerta>}
      </Modal>
    </>
  );
}
