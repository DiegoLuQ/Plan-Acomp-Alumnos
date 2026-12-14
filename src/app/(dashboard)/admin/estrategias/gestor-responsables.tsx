'use client';

import { useState, useTransition } from 'react';
import { Check, Eye, EyeOff, Loader2, Mail, Pencil, Plus, Power, Trash2, X } from 'lucide-react';

import { Alerta, Badge, Button, Card, Input } from '@/components/ui';
import { cn } from '@/lib/utils';
import {
  cambiarActivoResponsable,
  cambiarOcultoResponsable,
  crearResponsable,
  eliminarResponsable,
  guardarCorreoResponsable,
  personalizarResponsable,
  renombrarResponsable,
  type ResultadoEstrategia,
} from './actions';

export interface ResponsableGestor {
  id: string;
  nombre: string;
  oficial: boolean;
  activo: boolean;
  oculto: boolean;
  /** Estrategias de pautas de este colegio que lo tienen asignado. */
  usos: number;
  /** Su correo es el del profesor jefe del curso del estudiante: no se configura. */
  esProfesorJefe: boolean;
  /** Correo configurado por este colegio (null = sin correo). */
  email: string | null;
}

export function GestorResponsables({
  responsables,
  puedeEditarCorreo,
}: {
  responsables: ResponsableGestor[];
  /** Solo ADMIN / SUPERADMIN. */
  puedeEditarCorreo: boolean;
}) {
  const [mensaje, setMensaje] = useState<ResultadoEstrategia>({});
  const [pendiente, iniciar] = useTransition();
  const [enCurso, setEnCurso] = useState<string | null>(null);

  const [editando, setEditando] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [nuevo, setNuevo] = useState('');
  const [editandoCorreo, setEditandoCorreo] = useState<string | null>(null);
  const [textoCorreo, setTextoCorreo] = useState('');

  function empezarCorreo(r: ResponsableGestor) {
    setEditando(null);
    setEditandoCorreo(r.id);
    setTextoCorreo(r.email ?? '');
  }

  function guardarCorreo(r: ResponsableGestor) {
    ejecutar(r.id, () => guardarCorreoResponsable(r.id, textoCorreo), () => setEditandoCorreo(null));
  }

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

  function agregar() {
    const nombre = nuevo.trim();
    if (!nombre) return;
    ejecutar('nuevo', () => crearResponsable(nombre), () => setNuevo(''));
  }

  function guardarEdicion(r: ResponsableGestor) {
    // Un oficial no se modifica: se reemplaza por uno propio del colegio.
    const accion = r.oficial ? personalizarResponsable : renombrarResponsable;
    ejecutar(r.id, () => accion(r.id, textoEdicion), () => setEditando(null));
  }

  function empezarEdicion(r: ResponsableGestor) {
    setEditandoCorreo(null);
    setEditando(r.id);
    setTextoEdicion(r.nombre);
  }

  function eliminar(r: ResponsableGestor) {
    const aviso =
      r.usos > 0
        ? `"${r.nombre}" está asignado en ${r.usos} estrategia(s) de pautas. No se borrará: quedará desactivado y dejará de ofrecerse. ¿Continuar?`
        : `¿Eliminar "${r.nombre}" del catálogo de su establecimiento?`;
    if (!confirm(aviso)) return;
    ejecutar(r.id, () => eliminarResponsable(r.id));
  }

  const disponibles = responsables.filter((r) => r.activo && !r.oculto).length;

  return (
    <div className="space-y-6">
      <Alerta tipo="info">
        Son los responsables que se ofrecen en cada estrategia de una pauta. Los oficiales se pueden
        ocultar para su establecimiento; los propios se pueden editar o eliminar. Renombrar un
        responsable propio cambia el nombre también en las pautas que ya lo tienen asignado.
        Cada responsable tiene un correo propio de su establecimiento; el del Profesor Jefe se
        toma automáticamente del curso del estudiante.
      </Alerta>

      {mensaje.error && <Alerta tipo="error">{mensaje.error}</Alerta>}
      {mensaje.exito && <Alerta tipo="exito">{mensaje.exito}</Alerta>}

      <Card>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-3">
          <h2 className="font-semibold text-slate-900">Responsables</h2>
          <Badge className="ml-auto">{disponibles} disponibles</Badge>
        </div>

        <ul className="divide-y divide-slate-100">
          {responsables.map((r) => {
            const apagado = r.oculto || !r.activo;
            const girando = pendiente && enCurso === r.id;

            return (
              <li key={r.id} className="px-5 py-3 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  {editando === r.id ? (
                    <Input
                      value={textoEdicion}
                      onChange={(ev) => setTextoEdicion(ev.target.value)}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter') {
                          ev.preventDefault();
                          guardarEdicion(r);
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
                        apagado ? 'text-slate-400 line-through' : 'text-slate-800',
                      )}
                    >
                      {r.nombre}
                    </p>
                  )}

                  {/* ─── Correo ─── */}
                  {editandoCorreo === r.id ? (
                    <div className="flex items-center gap-1 mt-1.5">
                      <Input
                        type="email"
                        value={textoCorreo}
                        onChange={(ev) => setTextoCorreo(ev.target.value)}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter') {
                            ev.preventDefault();
                            guardarCorreo(r);
                          }
                          if (ev.key === 'Escape') setEditandoCorreo(null);
                        }}
                        placeholder="correo@colegio.cl (vacío para quitarlo)"
                        className="h-8 text-sm"
                        autoFocus
                      />
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => guardarCorreo(r)}
                        title="Guardar correo"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        onClick={() => setEditandoCorreo(null)}
                        title="Cancelar"
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <p className="flex items-center gap-1.5 mt-1 text-xs text-slate-500">
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      {r.esProfesorJefe ? (
                        <span>Correo del profesor jefe del curso del estudiante (automático)</span>
                      ) : r.email ? (
                        <span className="text-slate-700">{r.email}</span>
                      ) : (
                        <span className="italic">Sin correo</span>
                      )}
                      {puedeEditarCorreo && !r.esProfesorJefe && !apagado && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => empezarCorreo(r)}
                          className="ml-1 text-blue-700 hover:underline disabled:opacity-50"
                        >
                          {r.email ? 'Cambiar' : 'Agregar correo'}
                        </button>
                      )}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <Badge>{r.oficial ? 'Oficial' : 'Propio'}</Badge>
                    {r.oculto && (
                      <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Oculto</Badge>
                    )}
                    {!r.activo && (
                      <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">Inactivo</Badge>
                    )}
                    {r.usos > 0 && <Badge>En {r.usos} estrategia(s)</Badge>}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {girando && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}

                  {editando === r.id ? (
                    <>
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => guardarEdicion(r)}
                        title="Guardar"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                      <Button variante="fantasma" tamano="sm" onClick={() => setEditando(null)} title="Cancelar">
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  ) : r.oficial ? (
                    <>
                      {!r.oculto && (
                        <Button
                          variante="fantasma"
                          tamano="sm"
                          disabled={pendiente}
                          onClick={() => empezarEdicion(r)}
                          title="Editar nombre (crea un responsable propio y oculta el oficial)"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => ejecutar(r.id, () => cambiarOcultoResponsable(r.id, !r.oculto))}
                      >
                        {r.oculto ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {r.oculto ? 'Mostrar' : 'Ocultar'}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => empezarEdicion(r)}
                        title="Editar nombre"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => ejecutar(r.id, () => cambiarActivoResponsable(r.id, !r.activo))}
                        title={r.activo ? 'Desactivar' : 'Activar'}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {r.activo ? 'Desactivar' : 'Activar'}
                      </Button>
                      <Button
                        variante="fantasma"
                        tamano="sm"
                        disabled={pendiente}
                        onClick={() => eliminar(r)}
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
            value={nuevo}
            onChange={(ev) => setNuevo(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                agregar();
              }
            }}
            placeholder="Nuevo responsable propio (ej. Orientación, Asistente social)..."
            className="h-9 text-sm"
          />
          <Button
            variante="contorno"
            tamano="sm"
            className="h-9 shrink-0"
            disabled={pendiente || !nuevo.trim()}
            onClick={agregar}
          >
            {pendiente && enCurso === 'nuevo' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            Agregar
          </Button>
        </div>
      </Card>
    </div>
  );
}
