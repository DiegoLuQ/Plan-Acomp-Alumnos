'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

import { ETIQUETA_ROL } from '@/lib/permisos';
import { cn } from '@/lib/utils';
import type { UsuarioOpcion } from './tipos';

/** Minúscula y sin acentos, para que "jose" encuentre a "José". */
function normalizar(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function etiquetaRol(rol: string): string {
  return ETIQUETA_ROL[rol as keyof typeof ETIQUETA_ROL] ?? rol;
}

/**
 * Selector múltiple con búsqueda. Los elegidos se muestran como etiquetas
 * removibles y la lista desplegable solo ofrece a los que faltan, así escala
 * a decenas de usuarios sin ocupar la pantalla.
 */
export function SelectorCoCreadores({
  usuarios,
  seleccionados,
  onChange,
  deshabilitado,
}: {
  usuarios: UsuarioOpcion[];
  seleccionados: string[];
  onChange: (ids: string[]) => void;
  deshabilitado?: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [resaltado, setResaltado] = useState(0);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  const porId = useMemo(() => new Map(usuarios.map((u) => [u.id, u])), [usuarios]);
  const elegidos = seleccionados.map((id) => porId.get(id)).filter((u): u is UsuarioOpcion => !!u);

  const opciones = useMemo(() => {
    const q = normalizar(busqueda.trim());
    return usuarios.filter(
      (u) =>
        !seleccionados.includes(u.id) &&
        (!q || normalizar(u.nombre).includes(q) || normalizar(etiquetaRol(u.rol)).includes(q)),
    );
  }, [usuarios, seleccionados, busqueda]);

  // Cerrar al hacer clic fuera
  useEffect(() => {
    if (!abierto) return;
    function alClicFuera(e: MouseEvent) {
      if (!contenedorRef.current?.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener('mousedown', alClicFuera);
    return () => document.removeEventListener('mousedown', alClicFuera);
  }, [abierto]);

  useEffect(() => setResaltado(0), [busqueda]);

  // Mantener visible la opción resaltada al navegar con el teclado
  useEffect(() => {
    listaRef.current?.children[resaltado]?.scrollIntoView({ block: 'nearest' });
  }, [resaltado]);

  function agregar(id: string) {
    onChange([...seleccionados, id]);
    setBusqueda('');
    inputRef.current?.focus();
  }

  function quitar(id: string) {
    onChange(seleccionados.filter((s) => s !== id));
  }

  function alTeclear(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setAbierto(true);
      setResaltado((r) => Math.min(r + 1, opciones.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setResaltado((r) => Math.max(r - 1, 0));
    } else if (e.key === 'Enter') {
      // Evita enviar el formulario de la pauta
      e.preventDefault();
      if (abierto && opciones[resaltado]) agregar(opciones[resaltado].id);
    } else if (e.key === 'Escape') {
      setAbierto(false);
    } else if (e.key === 'Backspace' && !busqueda && seleccionados.length > 0) {
      quitar(seleccionados[seleccionados.length - 1]);
    }
  }

  if (usuarios.length === 0) {
    return <p className="text-sm text-slate-500">No hay otros usuarios en el establecimiento.</p>;
  }

  return (
    <div ref={contenedorRef} className="relative">
      <div
        onClick={() => {
          if (deshabilitado) return;
          setAbierto(true);
          inputRef.current?.focus();
        }}
        className={cn(
          'flex flex-wrap items-center gap-1.5 min-h-10 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm',
          'focus-within:ring-2 focus-within:ring-blue-800 focus-within:border-blue-800',
          deshabilitado ? 'cursor-not-allowed bg-slate-50 opacity-60' : 'cursor-text',
        )}
      >
        {elegidos.map((u) => (
          <span
            key={u.id}
            className="inline-flex items-center gap-1 rounded bg-blue-50 text-blue-900 ring-1 ring-inset ring-blue-800/20 pl-2 pr-1 py-0.5 text-xs font-medium"
          >
            {u.nombre}
            {!deshabilitado && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  quitar(u.id);
                }}
                className="rounded p-0.5 hover:bg-blue-100"
                aria-label={`Quitar a ${u.nombre}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </span>
        ))}

        <div className="flex flex-1 items-center gap-1.5 min-w-[10rem]">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setAbierto(true);
            }}
            onFocus={() => setAbierto(true)}
            onKeyDown={alTeclear}
            disabled={deshabilitado}
            placeholder={elegidos.length === 0 ? 'Buscar por nombre o rol…' : 'Agregar otro…'}
            className="flex-1 bg-transparent outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
            role="combobox"
            aria-expanded={abierto}
            aria-autocomplete="list"
          />
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </div>
      </div>

      {abierto && !deshabilitado && (
        <ul
          ref={listaRef}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg"
        >
          {opciones.length === 0 ? (
            <li className="px-3 py-2 text-sm text-slate-500">
              {busqueda ? 'Sin coincidencias.' : 'Ya agregó a todos los usuarios.'}
            </li>
          ) : (
            opciones.map((u, i) => (
              <li
                key={u.id}
                role="option"
                aria-selected={i === resaltado}
                // mousedown para que el clic no le quite el foco al input antes de agregar
                onMouseDown={(e) => {
                  e.preventDefault();
                  agregar(u.id);
                }}
                onMouseEnter={() => setResaltado(i)}
                className={cn(
                  'flex items-center justify-between gap-3 px-3 py-1.5 text-sm cursor-pointer',
                  i === resaltado ? 'bg-slate-100' : 'bg-white',
                )}
              >
                <span className="text-slate-900">{u.nombre}</span>
                <span className="text-xs text-slate-500 shrink-0">{etiquetaRol(u.rol)}</span>
              </li>
            ))
          )}
        </ul>
      )}

      <p className="text-xs text-slate-500 mt-1">
        {elegidos.length === 0
          ? 'Opcional. Los co-creadores también podrán editar esta pauta.'
          : `${elegidos.length} co-creador(es). También podrán editar esta pauta.`}
      </p>
    </div>
  );
}
