'use client';

import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import type { Rol } from '@prisma/client';
import { Loader2, Plus } from 'lucide-react';

import { Alerta, Button, Input, Label, Select } from '@/components/ui';
import { admiteVariosColegios, ETIQUETA_ROL } from '@/lib/permisos';
import { formatearRutParcial, validarRut } from '@/lib/rut';
import { crearUsuario, type EstadoAccion } from './actions';

/** Mismo límite que `MAX_NOMBRE` en alta.ts (no se importa: ese módulo usa Prisma). */
const MAX_NOMBRE = 150;

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
      Crear usuario
    </Button>
  );
}

/**
 * El listado de roles lo decide el servidor (`rolesAsignablesPor`): un ADMIN no
 * ve la opción SUPERADMIN. Es solo la mitad visual de la regla — el action la
 * vuelve a verificar, porque la UI nunca es la autorización.
 */
export function FormUsuario({
  rolesAsignables,
  colegioActual,
  colegioIdObjetivo,
  otrosColegios,
}: {
  rolesAsignables: Rol[];
  colegioActual: string;
  colegioIdObjetivo?: string;
  /** Otros colegios que quien opera administra (los calcula el servidor). */
  otrosColegios: { id: string; nombre: string }[];
}) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(crearUsuario, {});
  const [rol, setRol] = useState<Rol>(rolesAsignables.includes('DOCENTE') ? 'DOCENTE' : rolesAsignables[0]);
  const eligeColegios = admiteVariosColegios(rol) && otrosColegios.length > 0;
  const [nombre, setNombre] = useState('');
  const [rut, setRut] = useState('');
  const [rutTocado, setRutTocado] = useState(false);

  const rutInvalido = rutTocado && rut.length > 0 && !validarRut(rut);

  return (
    <form action={accion} className="space-y-4">
      {colegioIdObjetivo && <input type="hidden" name="colegioId" value={colegioIdObjetivo} />}
      <div>
        <Label htmlFor="nombre" requerido>
          Nombre completo
        </Label>
        <Input
          id="nombre"
          name="nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={MAX_NOMBRE}
          required
        />
        <p className="text-xs text-slate-500 mt-1 text-right tabular-nums">
          {nombre.length}/{MAX_NOMBRE}
        </p>
      </div>

      <div>
        <Label htmlFor="rut" requerido>
          RUT
        </Label>
        <Input
          id="rut"
          name="rut"
          value={rut}
          onChange={(e) => setRut(formatearRutParcial(e.target.value))}
          onBlur={() => setRutTocado(true)}
          placeholder="11.111.111-1"
          inputMode="text"
          maxLength={12}
          aria-invalid={rutInvalido}
          className={rutInvalido ? 'border-red-400 focus-visible:ring-red-500' : undefined}
          required
        />
        {rutInvalido && (
          <p className="text-xs text-red-600 mt-1">
            RUT inválido: revise los números o el dígito verificador.
          </p>
        )}
      </div>

      <div>
        <Label htmlFor="email" requerido>
          Correo electrónico
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          placeholder="nombre@colegio.cl"
          pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
          title="Ingrese un correo con @ y dominio, por ejemplo nombre@colegio.cl"
          maxLength={150}
          required
        />
        <p className="text-xs text-slate-500 mt-1">
          Si la persona ya trabaja en otro establecimiento, use el mismo correo: se vincula su
          cuenta y conserva la contraseña que ya tiene.
        </p>
      </div>

      <div>
        <Label htmlFor="rol" requerido>
          Rol
        </Label>
        <Select
          id="rol"
          name="rol"
          value={rol}
          onChange={(e) => setRol(e.target.value as Rol)}
          required
        >
          {rolesAsignables.map((r) => (
            <option key={r} value={r}>
              {ETIQUETA_ROL[r]}
              {admiteVariosColegios(r) ? ' · puede estar en varios colegios' : ''}
            </option>
          ))}
        </Select>
      </div>

      {/* Solo se envía si el rol lo admite; al cambiar a otro rol los checkbox desaparecen. */}
      {eligeColegios && (
        <fieldset>
          <legend className="text-sm font-medium text-slate-700 mb-1.5">Establecimientos</legend>
          <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
            <label className="flex items-center gap-2 px-3 py-2 text-sm text-slate-500">
              <input type="checkbox" checked disabled className="rounded border-slate-300" />
              {colegioActual} <span className="text-xs">(actual)</span>
            </label>
            {otrosColegios.map((c) => (
              <label
                key={c.id}
                className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 cursor-pointer hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  name="colegiosAdicionales"
                  value={c.id}
                  className="rounded border-slate-300 text-blue-800 focus:ring-blue-800"
                />
                {c.nombre}
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Quedará con el mismo rol y la misma contraseña en cada colegio marcado. Solo aparecen
            los establecimientos que usted administra.
          </p>
        </fieldset>
      )}

      <div>
        <Label htmlFor="password">Contraseña inicial</Label>
        <Input
          id="password"
          name="password"
          type="text"
          placeholder="Mínimo 8 caracteres, con letras y números"
        />
        <p className="text-xs text-slate-500 mt-1">
          Deberá cambiarla en su primer ingreso. Déjela vacía si la persona ya tiene cuenta en
          otro establecimiento.
        </p>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <Boton />
    </form>
  );
}
