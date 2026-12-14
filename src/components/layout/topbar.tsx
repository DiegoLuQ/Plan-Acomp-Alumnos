'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { KeyRound, LogOut, Lock, Menu } from 'lucide-react';

import { Select } from '@/components/ui';
import { ETIQUETA_ROL } from '@/lib/permisos';
import type { Rol } from '@prisma/client';
import { cambiarPeriodo } from '@/app/(dashboard)/actions';
import { cerrarSesion } from '@/app/(auth)/login/actions';
import { SelectorColegio } from './selector-colegio';

export interface TopbarProps {
  /** Abre el cajón del menú (solo visible bajo `lg`). */
  onAbrirMenu: () => void;
  nombre: string;
  rol: Rol;
  colegioActivoId: string;
  nombreColegio: string;
  /** Establecimientos donde esta persona tiene cuenta habilitada. */
  colegios: { id: string; nombre: string }[];
  periodos: { id: string; anio: number; cerrado: boolean }[];
  periodoActivoId?: string;
}

export function Topbar({
  onAbrirMenu,
  nombre,
  rol,
  colegioActivoId,
  nombreColegio,
  colegios,
  periodos,
  periodoActivoId,
}: TopbarProps) {
  const router = useRouter();
  const [pendiente, iniciarTransicion] = useTransition();

  const periodoActual = periodos.find((p) => p.id === periodoActivoId);

  function alCambiarPeriodo(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    iniciarTransicion(async () => {
      await cambiarPeriodo(id);
      router.refresh();
    });
  }

  return (
    <header className="app-header h-16 shrink-0 border-b border-slate-200 bg-white flex items-center justify-between px-3 sm:px-6 gap-2 sm:gap-4">
      <button
        type="button"
        onClick={onAbrirMenu}
        aria-label="Abrir menú"
        aria-controls="menu-principal"
        className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 shrink-0"
      >
        <Menu className="w-5 h-5" />
      </button>

      <div className="min-w-0 flex-1">
        <SelectorColegio
          colegios={colegios}
          colegioActivoId={colegioActivoId}
          nombreColegioActivo={nombreColegio}
        />
        {periodoActual?.cerrado && (
          <div className="flex items-center gap-1 text-[11px] text-amber-700">
            <Lock className="w-3 h-3" />
            Año cerrado — solo lectura
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {periodos.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="periodo" className="hidden md:inline text-xs text-slate-500 font-medium">
              Año escolar
            </label>
            <Select
              id="periodo"
              aria-label="Año escolar"
              className="h-9 w-24 sm:w-28 text-sm"
              value={periodoActivoId}
              onChange={alCambiarPeriodo}
              disabled={pendiente}
            >
              {periodos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.anio}
                  {p.cerrado ? ' (cerrado)' : ''}
                </option>
              ))}
            </Select>
          </div>
        )}

        <div className="hidden sm:block h-8 w-px bg-slate-200" />

        <div className="flex items-center gap-1 sm:gap-3">
          <div className="text-right hidden md:block">
            <div className="text-sm font-medium text-slate-900 leading-tight">{nombre}</div>
            <div className="text-[11px] text-slate-500 leading-tight">{ETIQUETA_ROL[rol]}</div>
          </div>
          <Link
            href="/cambiar-password"
            title="Cambiar contraseña"
            className="p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <KeyRound className="w-4 h-4" />
          </Link>

          <form action={cerrarSesion}>
            <button
              type="submit"
              title="Cerrar sesión"
              className="p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
