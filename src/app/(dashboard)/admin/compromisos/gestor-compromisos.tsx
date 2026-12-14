'use client';

import { useState, useTransition } from 'react';
import { Plus, Trash2, Edit2, Check, X, Shield, Users } from 'lucide-react';
import type { SeccionCompromiso } from '@prisma/client';

import { Button, Input, Card, CardContent, Badge, Alerta } from '@/components/ui';
import {
  crearCompromisoCatalogo,
  actualizarCompromisoCatalogo,
  eliminarCompromisoCatalogo,
} from './actions';

export interface CompromisoItem {
  id: string;
  seccion: SeccionCompromiso;
  categoria: string | null;
  texto: string;
  orden: number;
  activo: boolean;
  colegioId: string | null;
}

export function GestorCompromisos({ itemsIniciales }: { itemsIniciales: CompromisoItem[] }) {
  const [items, setItems] = useState<CompromisoItem[]>(itemsIniciales);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [textoEdit, setTextoEdit] = useState('');
  const [catEdit, setCatEdit] = useState('');

  const [nuevoTextoEst, setNuevoTextoEst] = useState('');
  const [nuevoTextoFam, setNuevoTextoFam] = useState('');
  const [nuevaCatFam, setNuevaCatFam] = useState('APOYO ACADÉMICO');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const establecimientos = items.filter((i) => i.seccion === 'ESTABLECIMIENTO');
  const familia = items.filter((i) => i.seccion === 'FAMILIA');

  // Categorías presentes + comunes
  const categoriasFam = Array.from(
    new Set([
      'APOYO ACADÉMICO',
      'COMUNICACIÓN CON EL ESTABLECIMIENTO',
      'ASISTENCIA Y PUNTUALIDAD',
      'APOYO SOCIOEMOCIONAL',
      ...familia.map((f) => f.categoria).filter(Boolean),
    ]),
  ) as string[];

  function alAgregar(seccion: SeccionCompromiso) {
    setErrorMsg(null);
    const texto = seccion === 'ESTABLECIMIENTO' ? nuevoTextoEst.trim() : nuevoTextoFam.trim();
    const categoria = seccion === 'FAMILIA' ? nuevaCatFam.trim() : null;

    if (!texto) {
      setErrorMsg('Escriba el texto del compromiso.');
      return;
    }

    startTransition(async () => {
      const r = await crearCompromisoCatalogo({
        seccion,
        categoria,
        texto,
        orden: items.length,
      });

      if (r.error) {
        setErrorMsg(r.error);
        return;
      }

      if (r.id) {
        setItems((prev) => [
          ...prev,
          {
            id: r.id!,
            seccion,
            categoria,
            texto,
            orden: prev.length,
            activo: true,
            colegioId: 'local',
          },
        ]);
        if (seccion === 'ESTABLECIMIENTO') setNuevoTextoEst('');
        else setNuevoTextoFam('');
      }
    });
  }

  function alGuardarEditar(id: string) {
    if (!textoEdit.trim()) return;
    startTransition(async () => {
      const r = await actualizarCompromisoCatalogo(id, {
        texto: textoEdit,
        categoria: catEdit || null,
      });
      if (r.error) {
        setErrorMsg(r.error);
        return;
      }
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, texto: textoEdit, categoria: catEdit || null } : i)),
      );
      setEditandoId(null);
    });
  }

  function alAlternarEstado(item: CompromisoItem) {
    const nuevoEstado = !item.activo;
    startTransition(async () => {
      const r = await actualizarCompromisoCatalogo(item.id, { activo: nuevoEstado });
      if (r.error) {
        setErrorMsg(r.error);
        return;
      }
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, activo: nuevoEstado } : i)),
      );
    });
  }

  function alEliminar(id: string) {
    if (!confirm('¿Seguro que desea eliminar este ítem de compromiso?')) return;
    startTransition(async () => {
      const r = await eliminarCompromisoCatalogo(id);
      if (r.error) {
        setErrorMsg(r.error);
        return;
      }
      setItems((prev) => prev.filter((i) => i.id !== id));
    });
  }

  return (
    <div className="space-y-6">
      {errorMsg && <Alerta tipo="error">{errorMsg}</Alerta>}

      {/* ─────── 2. COMPROMISOS DEL ESTABLECIMIENTO ─────── */}
      <Card>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-800" />
            <h2 className="font-semibold text-slate-900">
              2. Compromisos del Establecimiento Educacional
            </h2>
          </div>
          <Badge className="bg-blue-50 text-blue-800">{establecimientos.length} ítems</Badge>
        </div>

        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={nuevoTextoEst}
              onChange={(e) => setNuevoTextoEst(e.target.value)}
              placeholder="Agregar nuevo compromiso del colegio..."
              className="h-10 text-sm"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  alAgregar('ESTABLECIMIENTO');
                }
              }}
            />
            <Button
              type="button"
              onClick={() => alAgregar('ESTABLECIMIENTO')}
              disabled={isPending || !nuevoTextoEst.trim()}
            >
              <Plus className="w-4 h-4" />
              Agregar
            </Button>
          </div>

          <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
            {establecimientos.map((item, idx) => (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50"
              >
                {editandoId === item.id ? (
                  <div className="flex-1 flex gap-2">
                    <Input
                      value={textoEdit}
                      onChange={(e) => setTextoEdit(e.target.value)}
                      className="h-9 text-sm"
                    />
                    <Button
                      tamano="sm"
                      onClick={() => alGuardarEditar(item.id)}
                      disabled={isPending}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variante="contorno"
                      tamano="sm"
                      onClick={() => setEditandoId(null)}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span className="text-xs font-semibold text-slate-400 mt-0.5">{idx + 1}.</span>
                      <span
                        className={`text-sm leading-snug ${
                          item.activo ? 'text-slate-800' : 'text-slate-400 line-through'
                        }`}
                      >
                        {item.texto}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => alAlternarEstado(item)}
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          item.activo
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {item.activo ? 'Activo' : 'Inactivo'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditandoId(item.id);
                          setTextoEdit(item.texto);
                          setCatEdit(item.categoria ?? '');
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700"
                        title="Editar"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => alEliminar(item.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ─────── 3. COMPROMISOS DE LA FAMILIA ─────── */}
      <Card>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-800" />
            <h2 className="font-semibold text-slate-900">
              3. Compromisos de la Familia (Por Categoría)
            </h2>
          </div>
          <Badge className="bg-blue-50 text-blue-800">{familia.length} ítems</Badge>
        </div>

        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={nuevaCatFam}
              onChange={(e) => setNuevaCatFam(e.target.value)}
              className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm sm:w-64"
            >
              {categoriasFam.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <Input
              value={nuevoTextoFam}
              onChange={(e) => setNuevoTextoFam(e.target.value)}
              placeholder="Agregar nuevo compromiso de la familia..."
              className="h-10 text-sm flex-1"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  alAgregar('FAMILIA');
                }
              }}
            />

            <Button
              type="button"
              onClick={() => alAgregar('FAMILIA')}
              disabled={isPending || !nuevoTextoFam.trim()}
            >
              <Plus className="w-4 h-4" />
              Agregar
            </Button>
          </div>

          <div className="space-y-4 pt-2">
            {categoriasFam.map((cat) => {
              const itemsCat = familia.filter((f) => f.categoria === cat);
              if (itemsCat.length === 0) return null;

              return (
                <div key={cat} className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="bg-slate-100 px-4 py-2 font-bold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-200">
                    {cat}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {itemsCat.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        {editandoId === item.id ? (
                          <div className="flex-1 flex gap-2">
                            <Input
                              value={catEdit}
                              onChange={(e) => setCatEdit(e.target.value)}
                              placeholder="Categoría"
                              className="h-9 text-sm w-48"
                            />
                            <Input
                              value={textoEdit}
                              onChange={(e) => setTextoEdit(e.target.value)}
                              className="h-9 text-sm flex-1"
                            />
                            <Button
                              tamano="sm"
                              onClick={() => alGuardarEditar(item.id)}
                              disabled={isPending}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variante="contorno"
                              tamano="sm"
                              onClick={() => setEditandoId(null)}
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <span
                              className={`text-sm leading-snug flex-1 ${
                                item.activo ? 'text-slate-800' : 'text-slate-400 line-through'
                              }`}
                            >
                              {item.texto}
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => alAlternarEstado(item)}
                                className={`text-xs px-2 py-0.5 rounded font-medium ${
                                  item.activo
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {item.activo ? 'Activo' : 'Inactivo'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoId(item.id);
                                  setTextoEdit(item.texto);
                                  setCatEdit(item.categoria ?? '');
                                }}
                                className="p-1 text-slate-400 hover:text-slate-700"
                                title="Editar"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => alEliminar(item.id)}
                                className="p-1 text-slate-400 hover:text-red-600"
                                title="Eliminar"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
