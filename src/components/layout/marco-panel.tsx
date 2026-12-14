'use client';

import { useCallback, useState } from 'react';

import type { Permiso } from '@/lib/permisos';
import { COOKIE_SIDEBAR } from './preferencias';
import { Sidebar } from './sidebar';
import { Topbar, type TopbarProps } from './topbar';

/**
 * Estructura del panel: sidebar + encabezado + contenido.
 *
 * Desde `lg` (≥1024 px) el sidebar queda fijo a la izquierda. En tablet y
 * celular se oculta y se abre como cajón desde el botón de menú del
 * encabezado; el estado de apertura vive aquí porque lo comparten ambos.
 *
 * En escritorio el sidebar además se colapsa a una franja de íconos (botón al
 * pie). La preferencia se guarda en una cookie y el layout la lee en el
 * servidor. Con el sidebar colapsado, `Contenedor` quita su ancho máximo (vía
 * `data-sidebar` + `group/panel`) para que cada módulo use todo el ancho.
 */
export function MarcoPanel({
  permisos,
  topbar,
  colapsadoInicial = false,
  children,
}: {
  permisos: Permiso[];
  colapsadoInicial?: boolean;
  topbar: Omit<TopbarProps, 'onAbrirMenu'>;
  children: React.ReactNode;
}) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const cerrarMenu = useCallback(() => setMenuAbierto(false), []);
  const [colapsado, setColapsado] = useState(colapsadoInicial);

  function alternarColapso() {
    const nuevo = !colapsado;
    setColapsado(nuevo);
    document.cookie = `${COOKIE_SIDEBAR}=${nuevo ? '1' : '0'}; path=/; max-age=31536000; SameSite=Lax`;
  }

  return (
    <div
      data-sidebar={colapsado ? 'colapsado' : 'expandido'}
      className="group/panel flex h-[100dvh] overflow-hidden bg-slate-50 print:block print:h-auto print:overflow-visible print:bg-white"
    >
      <Sidebar
        permisos={permisos}
        abierto={menuAbierto}
        onCerrar={cerrarMenu}
        colapsado={colapsado}
        onAlternarColapso={alternarColapso}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar {...topbar} onAbrirMenu={() => setMenuAbierto(true)} />
        <main className="flex-1 overflow-y-auto print:overflow-visible">{children}</main>
      </div>
    </div>
  );
}
