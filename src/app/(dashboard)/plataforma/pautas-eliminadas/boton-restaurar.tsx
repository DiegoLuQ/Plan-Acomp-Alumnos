'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui';
import { restaurarPauta } from './actions';

export function BotonRestaurarPauta({
  pautaId,
  estudiante,
}: {
  pautaId: string;
  estudiante: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function manejarRestaurar() {
    if (!confirm(`¿Restaurar la pauta de ${estudiante}? Volverá a aparecer en los listados.`)) {
      return;
    }
    setError(null);
    iniciar(async () => {
      const res = await restaurarPauta(pautaId);
      if (res.error) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variante="contorno"
        tamano="sm"
        onClick={manejarRestaurar}
        disabled={pendiente}
      >
        {pendiente ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <RotateCcw className="w-3.5 h-3.5" />
        )}
        Restaurar
      </Button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
    </div>
  );
}
