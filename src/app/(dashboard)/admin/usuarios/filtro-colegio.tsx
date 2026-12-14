'use client';

import { useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';

import { Select } from '@/components/ui';

export function FiltroColegioUsuarios({
  colegios,
  valorActual,
}: {
  colegios: { id: string; nombre: string }[];
  valorActual: string;
}) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-2">
      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
      <Select
        aria-label="Filtrar por establecimiento"
        value={valorActual}
        onChange={(e) => {
          const val = e.target.value;
          router.push(val ? `/admin/usuarios?colegio=${encodeURIComponent(val)}` : '/admin/usuarios');
        }}
        className="h-9 text-sm w-auto min-w-[14rem]"
      >
        <option value="todos">Todos los establecimientos</option>
        {colegios.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </Select>
    </div>
  );
}
