'use client';

import { useState } from 'react';
import type { Temporalidad } from '@prisma/client';
import { Check, ChevronDown, GripVertical, Pencil, Sparkles, X } from 'lucide-react';

import { cn, estiloDimension, ETIQUETA_TEMPORALIDAD } from '@/lib/utils';
import { Badge, Input, Label, Select, Textarea } from '@/components/ui';
import type { EstrategiaForm, ResponsableOpcion } from './tipos';

interface Props {
  estrategia: EstrategiaForm;
  colorDimension: string;
  nombreDimension: string;
  responsables: ResponsableOpcion[];
  onCambiar: (cambios: Partial<EstrategiaForm>) => void;
  onQuitar: () => void;
  /** Acordeón: el diseñador decide cuál está abierta. */
  expandida: boolean;
  onAlternar: () => void;
  soloLectura?: boolean;
}

export function CardEstrategia({
  estrategia,
  colorDimension,
  nombreDimension,
  responsables,
  onCambiar,
  onQuitar,
  expandida,
  onAlternar,
  soloLectura,
}: Props) {
  const estilo = estiloDimension(colorDimension);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(estrategia.titulo);

  // Corrige el texto solo en esta pauta: se conserva el vínculo al catálogo
  // (estrategiaBaseId), así que sigue contando en la reportería.
  function confirmarTexto() {
    const titulo = texto.trim();
    if (titulo) onCambiar({ titulo });
    else setTexto(estrategia.titulo);
    setEditando(false);
  }

  function alternarResponsable(id: string) {
    const actuales = estrategia.responsableIds;
    onCambiar({
      responsableIds: actuales.includes(id) ? actuales.filter((r) => r !== id) : [...actuales, id],
    });
  }

  // Resumen visible con la tarjeta cerrada, para no tener que abrirla.
  const nombresResponsables = [
    ...responsables.filter((r) => estrategia.responsableIds.includes(r.id)).map((r) => r.nombre),
    ...(estrategia.responsablesOtros.trim() ? [estrategia.responsablesOtros.trim()] : []),
  ];
  const temporalidad =
    estrategia.temporalidad === 'OTRO' && estrategia.temporalidadDetalle.trim()
      ? estrategia.temporalidadDetalle.trim()
      : ETIQUETA_TEMPORALIDAD[estrategia.temporalidad];

  return (
    <div className={cn('rounded-lg border border-slate-200 bg-white border-l-4', estilo.borde)}>
      <div
        className={cn(
          'px-4 py-3 flex items-start gap-3 cursor-pointer select-none',
          expandida && 'border-b border-slate-100',
        )}
        onClick={() => !editando && onAlternar()}
      >
        <GripVertical className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <Badge className={estilo.badge}>{nombreDimension}</Badge>
            {estrategia.esPersonalizada && (
              <Badge className="bg-violet-50 text-violet-800 ring-violet-600/20">
                <Sparkles className="w-3 h-3 mr-1" />
                Personalizada
              </Badge>
            )}
          </div>
          {editando ? (
            <Input
              onClick={(e) => e.stopPropagation()}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  confirmarTexto();
                }
                if (e.key === 'Escape') {
                  setTexto(estrategia.titulo);
                  setEditando(false);
                }
              }}
              className="h-9 text-sm"
              autoFocus
            />
          ) : (
            <p className="text-sm text-slate-900 leading-snug">{estrategia.titulo}</p>
          )}
          {!expandida && (
            <p className="text-xs text-slate-500 mt-1">
              {nombresResponsables.length > 0 ? (
                nombresResponsables.join(', ')
              ) : (
                <span className="text-amber-700">Sin responsables</span>
              )}
              {' · '}
              {temporalidad}
            </p>
          )}
        </div>

        {!soloLectura && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (editando) {
                confirmarTexto();
              } else {
                setTexto(estrategia.titulo);
                setEditando(true);
              }
            }}
            title={editando ? 'Aplicar texto' : 'Editar texto de la estrategia'}
            className="p-1 rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            {editando ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
          </button>
        )}

        {!soloLectura && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuitar();
            }}
            title="Quitar estrategia"
            className="p-1 rounded text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <ChevronDown
          className={cn(
            'w-4 h-4 text-slate-400 mt-1 shrink-0 transition-transform',
            expandida && 'rotate-180',
          )}
          aria-label={expandida ? 'Contraer' : 'Expandir'}
        />
      </div>

      {expandida && (
        <div className="px-4 py-3.5 space-y-4">
          <div>
            <Label>Responsables</Label>
            <div className="flex flex-wrap gap-1.5">
              {responsables.map((r) => {
                const activo = estrategia.responsableIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={soloLectura}
                    onClick={() => alternarResponsable(r.id)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium ring-1 ring-inset transition-colors',
                      activo
                        ? 'bg-blue-800 text-white ring-blue-800'
                        : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50',
                      soloLectura && 'cursor-not-allowed opacity-60',
                    )}
                  >
                    {r.nombre}
                  </button>
                );
              })}
            </div>
            <Input
              value={estrategia.responsablesOtros}
              onChange={(e) => onCambiar({ responsablesOtros: e.target.value })}
              placeholder="Otro responsable (opcional)"
              disabled={soloLectura}
              className="mt-2 h-9 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor={`temp-${estrategia.clave}`}>Temporalidad</Label>
              <Select
                id={`temp-${estrategia.clave}`}
                value={estrategia.temporalidad}
                onChange={(e) => onCambiar({ temporalidad: e.target.value as Temporalidad })}
                disabled={soloLectura}
                className="h-9 text-sm"
              >
                {(Object.keys(ETIQUETA_TEMPORALIDAD) as Temporalidad[]).map((t) => (
                  <option key={t} value={t}>
                    {ETIQUETA_TEMPORALIDAD[t]}
                  </option>
                ))}
              </Select>
            </div>

            {estrategia.temporalidad === 'OTRO' && (
              <div>
                <Label htmlFor={`tempd-${estrategia.clave}`}>Detalle</Label>
                <Input
                  id={`tempd-${estrategia.clave}`}
                  value={estrategia.temporalidadDetalle}
                  onChange={(e) => onCambiar({ temporalidadDetalle: e.target.value })}
                  placeholder="Ej: cada 3 semanas"
                  disabled={soloLectura}
                  className="h-9 text-sm"
                />
              </div>
            )}
          </div>

          <div>
            <Label htmlFor={`obs-${estrategia.clave}`}>Observación</Label>
            <Textarea
              id={`obs-${estrategia.clave}`}
              value={estrategia.observacion}
              onChange={(e) => onCambiar({ observacion: e.target.value })}
              placeholder="Detalles de aplicación de esta estrategia..."
              disabled={soloLectura}
              rows={2}
              className="text-sm"
            />
          </div>
        </div>
      )}
    </div>
  );
}
