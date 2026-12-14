'use client';

import { useState, useTransition } from 'react';
import { Check, Eye, EyeOff, Loader2, Pencil, Plus, Power, Trash2, X } from 'lucide-react';

import { Alerta, Badge, Button, Card, Input } from '@/components/ui';
import { cn, estiloDimension } from '@/lib/utils';
import {
  cambiarActivaEstrategia,
  cambiarOcultaEstrategia,
  crearEstrategia,
  eliminarEstrategia,
  personalizarEstrategia,
  renombrarEstrategia,
  type ResultadoEstrategia,
} from './actions';

export interface EstrategiaGestor {
  id: string;
  titulo: string;
  oficial: boolean;
  activa: boolean;
  oculta: boolean;
  /** Pautas de este colegio que la usan. */
  usos: number;
}

export interface DimensionGestor {
  id: string;
  codigo: string;
  nombre: string;
  color: string;
  estrategias: EstrategiaGestor[];
}

export function GestorEstrategias({ dimensiones }: { dimensiones: DimensionGestor[] }) {
  const [mensaje, setMensaje] = useState<ResultadoEstrategia>({});
  const [pendiente, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);

  const [editando, setEditando] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [nuevas, setNuevas] = useState<Record<string, string>>({});

  /** Ejecuta una acción y deja su resultado en el aviso superior. `clave` marca qué fila gira. */
  function ejecutar(clave: string, accion: () => Promise<ResultadoEstrategia>, alTerminar?: () => void) {
    setMensaje({});
    setEnCurso(clave);
    iniciar(async () => {
      const r = await accion();
      setMensaje(r);
      setEnCurso(null);
      if (!r.error) alTerminar?.();
    });
  }

  function agregar(dimensionId: string) {
    const titulo = (nuevas[dimensionId] ?? '').trim();
    if (!titulo) return;
    ejecutar(`nueva-${dimensionId}`, () => crearEstrategia(dimensionId, titulo), () =>
      setNuevas((prev) => ({ ...prev, [dimensionId]: '' })),
    );
  }

  function guardarEdicion(e: EstrategiaGestor) {
    // Una oficial no se modifica: se reemplaza por una copia propia del colegio.
    const accion = e.oficial ? personalizarEstrategia : renombrarEstrategia;
    ejecutar(e.id, () => accion(e.id, textoEdicion), () => setEditando(null));
  }

  function empezarEdicion(e: EstrategiaGestor) {
    setEditando(e.id);
    setTextoEdicion(e.titulo);
  }

  function eliminar(e: EstrategiaGestor) {
    const aviso =
      e.usos > 0
        ? `Esta estrategia está en ${e.usos} pauta(s). No se borrará: quedará desactivada y dejará de ofrecerse. ¿Continuar?`
        : '¿Eliminar esta estrategia del catálogo de su establecimiento?';
    if (!confirm(aviso)) return;
    ejecutar(e.id, () => eliminarEstrategia(e.id));
  }

  return (
    <div className="space-y-6">
      <Alerta tipo="info">
        Los cambios afectan solo a las pautas nuevas o a las que se editen después. Las pautas ya
        creadas conservan el texto de sus estrategias tal como se guardó.
      </Alerta>

      {mensaje.error && <Alerta tipo="error">{mensaje.error}</Alerta>}
      {mensaje.exito && <Alerta tipo="exito">{mensaje.exito}</Alerta>}

      {dimensiones.map((dim) => {
        const estilo = estiloDimension(dim.color);
        const disponibles = dim.estrategias.filter((e) => e.activa && !e.oculta).length;

        return (
          <Card key={dim.id} className={cn('border-l-4', estilo.borde)}>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
              <h2 className={cn('font-semibold', estilo.texto)}>{dim.nombre}</h2>
              <Badge className={cn('ml-auto', estilo.badge)}>{disponibles} disponibles</Badge>
            </div>

            <ul className="divide-y divide-slate-100">
              {dim.estrategias.map((e) => {
                const apagada = e.oculta || !e.activa;
                const girando = pendiente && enCurso === e.id;

                return (
                  <li key={e.id} className="px-5 py-3 flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      {editando === e.id ? (
                        <Input
                          value={textoEdicion}
                          onChange={(ev) => setTextoEdicion(ev.target.value)}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') {
                              ev.preventDefault();
                              guardarEdicion(e);
                            }
                            if (ev.key === 'Escape') setEditando(null);
                          }}
                          className="h-9 text-sm"
                          autoFocus
                        />
                      ) : (
                        <p
                          className={cn(
                            'text-sm leading-snug',
                            apagada ? 'text-slate-400 line-through' : 'text-slate-800',
                          )}
                        >
                          {e.titulo}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <Badge>{e.oficial ? 'Oficial' : 'Propia'}</Badge>
                        {e.oculta && (
                          <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Oculta</Badge>
                        )}
                        {!e.activa && (
                          <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Inactiva</Badge>
                        )}
                        {e.usos > 0 && <Badge>En {e.usos} pauta(s)</Badge>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {girando && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}

                      {editando === e.id ? (
                        <>
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            disabled={pendiente}
                            onClick={() => guardarEdicion(e)}
                            title="Guardar"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            onClick={() => setEditando(null)}
                            title="Cancelar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      ) : e.oficial ? (
                        <>
                          {!e.oculta && (
                            <Button
                              variante="fantasma"
                              tamano="sm"
                              disabled={pendiente}
                              onClick={() => empezarEdicion(e)}
                              title="Editar texto (crea una versión propia y oculta la oficial)"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            disabled={pendiente}
                            onClick={() => ejecutar(e.id, () => cambiarOcultaEstrategia(e.id, !e.oculta))}
                          >
                            {e.oculta ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            {e.oculta ? 'Mostrar' : 'Ocultar'}
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            disabled={pendiente}
                            onClick={() => empezarEdicion(e)}
                            title="Editar texto"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            disabled={pendiente}
                            onClick={() => ejecutar(e.id, () => cambiarActivaEstrategia(e.id, !e.activa))}
                            title={e.activa ? 'Desactivar' : 'Activar'}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {e.activa ? 'Desactivar' : 'Activar'}
                          </Button>
                          <Button
                            variante="fantasma"
                            tamano="sm"
                            disabled={pendiente}
                            onClick={() => eliminar(e)}
                            title="Eliminar"
                            className="text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="px-5 py-4 border-t border-slate-200 flex gap-2">
              <Input
                value={nuevas[dim.id] ?? ''}
                onChange={(ev) => setNuevas((prev) => ({ ...prev, [dim.id]: ev.target.value }))}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter') {
                    ev.preventDefault();
                    agregar(dim.id);
                  }
                }}
                placeholder="Nueva estrategia propia del establecimiento..."
                className="h-9 text-sm"
              />
              <Button
                variante="contorno"
                tamano="sm"
                className="h-9 shrink-0"
                disabled={pendiente || !(nuevas[dim.id] ?? '').trim()}
                onClick={() => agregar(dim.id)}
              >
                {pendiente && enCurso === `nueva-${dim.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Agregar
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
