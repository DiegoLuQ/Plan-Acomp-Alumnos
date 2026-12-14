'use client';

import { useState } from 'react';
import { Brain, BookOpen, School, ChevronDown, Plus, Check } from 'lucide-react';

import { cn, estiloDimension } from '@/lib/utils';
import { Button, Input } from '@/components/ui';
import type { DimensionConCatalogo, EstrategiaForm } from './tipos';

const ICONO: Record<string, React.ComponentType<{ className?: string }>> = {
  CONVIVENCIA: Brain,
  FORTALECIMIENTO: BookOpen,
  ASISTENCIA: School,
};

interface Props {
  dimensiones: DimensionConCatalogo[];
  estrategias: EstrategiaForm[];
  onAlternar: (dimensionId: string, base: { id: string; titulo: string }) => void;
  onAgregarPersonalizada: (dimensionId: string, titulo: string) => void;
  soloLectura?: boolean;
}

export function SelectorDimensiones({
  dimensiones,
  estrategias,
  onAlternar,
  onAgregarPersonalizada,
  soloLectura,
}: Props) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [textoPersonalizada, setTextoPersonalizada] = useState<Record<string, string>>({});

  const seleccionadasPorDimension = (dimensionId: string) =>
    estrategias.filter((e) => e.dimensionId === dimensionId).length;

  const estaSeleccionada = (baseId: string) =>
    estrategias.some((e) => e.estrategiaBaseId === baseId);

  function agregarPersonalizada(dimensionId: string) {
    const titulo = (textoPersonalizada[dimensionId] ?? '').trim();
    if (!titulo) return;
    onAgregarPersonalizada(dimensionId, titulo);
    setTextoPersonalizada((prev) => ({ ...prev, [dimensionId]: '' }));
  }

  return (
    <div className="space-y-3">
      {dimensiones.map((dim) => {
        const estilo = estiloDimension(dim.color);
        const Icono = ICONO[dim.codigo] ?? Brain;
        const cantidad = seleccionadasPorDimension(dim.id);
        const expandida = abierta === dim.id;

        return (
          <div key={dim.id}>
            <button
              type="button"
              onClick={() => setAbierta(expandida ? null : dim.id)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3.5 rounded-lg border-2 text-left transition-all',
                expandida ? estilo.botonActivo : estilo.boton,
              )}
            >
              <div
                className={cn(
                  'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-white',
                  estilo.texto,
                )}
              >
                <Icono className="w-4.5 h-4.5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-900 text-sm leading-snug">{dim.nombre}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {cantidad === 0
                    ? `${dim.catalogo.length} estrategias disponibles`
                    : `${cantidad} seleccionada(s) de ${dim.catalogo.length}`}
                </div>
              </div>

              {cantidad > 0 && (
                <span
                  className={cn(
                    'w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ring-1 ring-inset shrink-0',
                    estilo.badge,
                  )}
                >
                  {cantidad}
                </span>
              )}

              <ChevronDown
                className={cn(
                  'w-4 h-4 text-slate-400 transition-transform shrink-0',
                  expandida && 'rotate-180',
                )}
              />
            </button>

            {expandida && (
              <div className="mt-2 ml-4 pl-4 border-l-2 border-slate-200 space-y-1.5 py-1">
                {dim.catalogo.map((base) => {
                  const marcada = estaSeleccionada(base.id);
                  return (
                    <div
                      key={base.id}
                      role="checkbox"
                      aria-checked={marcada}
                      tabIndex={0}
                      onClick={() => !soloLectura && onAlternar(dim.id, base)}
                      onKeyDown={(e) => {
                        if ((e.key === ' ' || e.key === 'Enter') && !soloLectura) {
                          e.preventDefault();
                          onAlternar(dim.id, base);
                        }
                      }}
                      className={cn(
                        'flex items-start gap-3 px-3 py-2.5 rounded-md border cursor-pointer transition-colors select-none',
                        marcada
                          ? 'bg-white border-slate-300 shadow-sm'
                          : 'border-transparent hover:bg-slate-50',
                        soloLectura && 'cursor-not-allowed opacity-60',
                      )}
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded border shrink-0 mt-0.5 flex items-center justify-center transition-colors',
                          marcada ? 'bg-blue-800 border-blue-800' : 'border-slate-300 bg-white',
                        )}
                      >
                        {marcada && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
                      </span>
                      <span className="text-sm text-slate-700 leading-snug">{base.titulo}</span>
                    </div>
                  );
                })}

                {!soloLectura && (
                  <div className="flex gap-2 pt-2 px-3">
                    <Input
                      value={textoPersonalizada[dim.id] ?? ''}
                      onChange={(e) =>
                        setTextoPersonalizada((prev) => ({ ...prev, [dim.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          agregarPersonalizada(dim.id);
                        }
                      }}
                      placeholder="Agregar estrategia personalizada..."
                      className="h-9 text-sm"
                    />
                    <Button
                      type="button"
                      variante="contorno"
                      tamano="sm"
                      className="h-9 shrink-0"
                      onClick={() => agregarPersonalizada(dim.id)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
