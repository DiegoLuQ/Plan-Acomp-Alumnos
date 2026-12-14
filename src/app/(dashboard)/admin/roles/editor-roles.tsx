'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import type { Rol } from '@prisma/client';
import { Check, Loader2, Lock, RotateCcw, Save, Users } from 'lucide-react';

import { Alerta, Badge, Button, Card, Label, Select } from '@/components/ui';
import { cn } from '@/lib/utils';
import {
  DESCRIPCION_ROL,
  ETIQUETA_ROL,
  GRUPOS_PERMISOS,
  esPermisoDelegable,
  type Permiso,
} from '@/lib/permisos';
import { guardarPermisosRol, restablecerPermisosRol, type ResultadoRoles } from './actions';

interface Props {
  rol: Rol;
  roles: Rol[];
  usuariosPorRol: Record<Rol, number>;
  permisosActuales: Permiso[];
  permisosPorDefecto: Permiso[];
  /** Si quien opera puede editar este rol (`rolesEditablesPor`); si no, modo lectura. */
  editable: boolean;
  personalizado: boolean;
}

export function EditorRoles({
  rol,
  roles,
  usuariosPorRol,
  permisosActuales,
  permisosPorDefecto,
  editable,
  personalizado,
}: Props) {
  const router = useRouter();
  const [marcados, setMarcados] = useState<Set<Permiso>>(new Set(permisosActuales));
  const [mensaje, setMensaje] = useState<ResultadoRoles>({});
  const [pendiente, iniciar] = useTransition();

  const hayCambios =
    marcados.size !== permisosActuales.length || permisosActuales.some((p) => !marcados.has(p));

  function alternar(permiso: Permiso) {
    setMensaje({});
    setMarcados((prev) => {
      const s = new Set(prev);
      if (s.has(permiso)) s.delete(permiso);
      else s.add(permiso);
      return s;
    });
  }

  function guardar() {
    iniciar(async () => {
      const r = await guardarPermisosRol(rol, [...marcados]);
      setMensaje(r);
      if (!r.error) router.refresh();
    });
  }

  function restablecer() {
    if (!confirm(`¿Volver ${ETIQUETA_ROL[rol]} a los permisos por defecto del sistema?`)) return;
    iniciar(async () => {
      const r = await restablecerPermisosRol(rol);
      setMensaje(r);
      if (!r.error) router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* ─────────── Selector de rol ─────────── */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="sm:w-72">
            <Label htmlFor="rol">Rol</Label>
            <Select
              id="rol"
              value={rol}
              onChange={(e) => router.push(`/admin/roles?rol=${e.target.value}`)}
              disabled={pendiente}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ETIQUETA_ROL[r]} ({usuariosPorRol[r]} usuario{usuariosPorRol[r] === 1 ? '' : 's'})
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {!editable ? (
              <Badge className="bg-slate-100 text-slate-700">
                <Lock className="w-3 h-3 mr-1" />
                Permisos fijos
              </Badge>
            ) : personalizado ? (
              <Badge className="bg-blue-50 text-blue-800 ring-blue-600/20">
                Personalizado en este colegio
              </Badge>
            ) : (
              <Badge>Valores por defecto</Badge>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Users className="w-3.5 h-3.5" />
              {usuariosPorRol[rol]} con este rol
            </span>
          </div>
        </div>
        <p className="text-sm text-slate-600 mt-3">{DESCRIPCION_ROL[rol]}</p>
      </Card>

      {!editable && (
        <Alerta tipo="info">
          {rol === 'ADMIN'
            ? 'Los permisos de Administrador solo los ajusta un superadministrador.'
            : `Los permisos de ${ETIQUETA_ROL[rol]} no se pueden modificar: así nadie puede quitarse el acceso a la administración por error.`}
        </Alerta>
      )}

      {mensaje.error && <Alerta tipo="error">{mensaje.error}</Alerta>}
      {mensaje.exito && <Alerta tipo="exito">{mensaje.exito}</Alerta>}

      {/* ─────────── Permisos por sección ─────────── */}
      {GRUPOS_PERMISOS.map(({ grupo, permisos }) => (
        <Card key={grupo}>
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 text-sm">{grupo}</h2>
            <span className="text-xs text-slate-500">
              {permisos.filter((p) => marcados.has(p.permiso)).length} de {permisos.length}
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {permisos.map(({ permiso, etiqueta, descripcion }) => {
              const activo = marcados.has(permiso);
              const bloqueado = !editable || !esPermisoDelegable(permiso, rol);
              const distintoDelDefecto = activo !== permisosPorDefecto.includes(permiso);
              return (
                <li key={permiso}>
                  <label
                    className={cn(
                      'flex items-start gap-3 px-5 py-3',
                      bloqueado ? 'cursor-default' : 'cursor-pointer hover:bg-slate-50',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={activo}
                      onChange={() => alternar(permiso)}
                      disabled={bloqueado || pendiente}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-800 focus:ring-blue-800 disabled:opacity-60"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn('text-sm', activo ? 'font-medium text-slate-900' : 'text-slate-600')}>
                          {etiqueta}
                        </span>
                        {editable && !esPermisoDelegable(permiso, rol) && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Lock className="w-3 h-3" />
                            Solo administración
                          </span>
                        )}
                        {editable && distintoDelDefecto && (
                          <span className="text-[11px] text-blue-700">
                            {activo ? 'agregado' : 'quitado'} respecto del valor por defecto
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{descripcion}</p>
                    </div>
                    {activo && bloqueado && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </label>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}

      {/* ─────────── Acciones ─────────── */}
      {editable && (
        <div className="sticky bottom-0 -mx-4 px-4 sm:-mx-6 sm:px-6 py-3 sm:py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            {hayCambios
              ? 'Hay cambios sin guardar.'
              : 'Los cambios rigen para todos los usuarios con este rol en este colegio.'}
          </span>
          <div className="flex items-center gap-2">
            {personalizado && (
              <Button variante="contorno" onClick={restablecer} disabled={pendiente}>
                <RotateCcw className="w-4 h-4" />
                Restablecer por defecto
              </Button>
            )}
            <Button onClick={guardar} disabled={pendiente || !hayCambios}>
              {pendiente ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar cambios
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
