'use client';

import { useEffect, useState, useTransition } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import type { Rol } from '@prisma/client';
import { Loader2, Pencil, Trash2 } from 'lucide-react';

import { Alerta, Button, Input, Label, Modal, Select } from '@/components/ui';
import { admiteVariosColegios, ETIQUETA_ROL } from '@/lib/permisos';
import { formatearRut, formatearRutParcial, validarRut } from '@/lib/rut';
import { editarUsuario, eliminarUsuario, type EstadoAccion } from './actions';

interface ColegioOpcion {
  id: string;
  nombre: string;
}

/** Mismo límite que `MAX_NOMBRE` en alta.ts (no se importa: ese módulo usa Prisma). */
const MAX_NOMBRE = 150;

export interface UsuarioEditable {
  id: string;
  nombre: string;
  rut: string;
  email: string;
  rol: Rol;
}

// ─────────────────────────────── Editar ───────────────────────────────

export function EditarUsuario({
  usuario,
  rolesAsignables,
  esYo,
  datosBloqueados,
  colegiosDisponibles,
  colegiosDeLaPersona,
}: {
  usuario: UsuarioEditable;
  rolesAsignables: Rol[];
  esYo: boolean;
  /** La persona trabaja en otro colegio: aquí solo se puede cambiar el rol. */
  datosBloqueados: boolean;
  /** Otros colegios que quien opera administra (los calcula el servidor). */
  colegiosDisponibles: ColegioOpcion[];
  /** Ids de los otros colegios donde la persona ya tiene cuenta. */
  colegiosDeLaPersona: string[];
}) {
  const [abierto, setAbierto] = useState(false);
  // Cambia en cada apertura para que el formulario parta limpio.
  const [apertura, setApertura] = useState(0);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setApertura((n) => n + 1);
          setAbierto(true);
        }}
        title="Editar usuario"
        className="p-1.5 rounded text-slate-400 hover:text-blue-800 hover:bg-blue-50 transition-colors"
      >
        <Pencil className="w-4 h-4" />
      </button>

      <Modal
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
        titulo={`Editar a ${usuario.nombre}`}
        cerrarAlClicFuera={false}
      >
        <FormEditar
          key={apertura}
          usuario={usuario}
          rolesAsignables={rolesAsignables}
          esYo={esYo}
          datosBloqueados={datosBloqueados}
          colegiosDisponibles={colegiosDisponibles}
          colegiosDeLaPersona={colegiosDeLaPersona}
          onListo={() => setAbierto(false)}
        />
      </Modal>
    </>
  );
}

function BotonGuardar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending && <Loader2 className="w-4 h-4 animate-spin" />}
      Guardar cambios
    </Button>
  );
}

function FormEditar({
  usuario,
  rolesAsignables,
  esYo,
  datosBloqueados,
  colegiosDisponibles,
  colegiosDeLaPersona,
  onListo,
}: {
  usuario: UsuarioEditable;
  rolesAsignables: Rol[];
  esYo: boolean;
  datosBloqueados: boolean;
  colegiosDisponibles: ColegioOpcion[];
  colegiosDeLaPersona: string[];
  onListo: () => void;
}) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(editarUsuario, {});
  const [nombre, setNombre] = useState(usuario.nombre);
  const [rut, setRut] = useState(formatearRut(usuario.rut));
  const rutInvalido = rut.length > 0 && !validarRut(rut);
  const [rol, setRol] = useState<Rol>(usuario.rol);
  // Los checkbox solo aparecen si el rol elegido admite varios colegios; si no,
  // no se envía `gestionaColegios` y el servidor no toca las demás membresías.
  const eligeColegios = !esYo && admiteVariosColegios(rol) && colegiosDisponibles.length > 0;

  // Si el rol actual no está entre los asignables (p. ej. SUPERADMIN visto por
  // un SUPERADMIN), igual debe aparecer como opción seleccionada.
  const roles = rolesAsignables.includes(usuario.rol) ? rolesAsignables : [usuario.rol, ...rolesAsignables];

  useEffect(() => {
    if (estado?.exito) onListo();
  }, [estado?.exito, onListo]);

  const soloLectura = datosBloqueados ? 'bg-slate-50 text-slate-500' : undefined;

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="usuarioId" value={usuario.id} />

      {datosBloqueados && (
        <Alerta tipo="info">
          Esta persona también trabaja en otro establecimiento. Aquí solo puede cambiar su rol: sus
          datos personales y su contraseña los cambia ella misma o un superadministrador.
        </Alerta>
      )}

      <div>
        <Label htmlFor="editar-nombre" requerido>
          Nombre completo
        </Label>
        <Input
          id="editar-nombre"
          name="nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={MAX_NOMBRE}
          readOnly={datosBloqueados}
          className={soloLectura}
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="editar-rut" requerido>
            RUT
          </Label>
          <Input
            id="editar-rut"
            name="rut"
            value={rut}
            onChange={(e) => setRut(formatearRutParcial(e.target.value))}
            maxLength={12}
            readOnly={datosBloqueados}
            aria-invalid={rutInvalido}
            className={rutInvalido ? 'border-red-400' : soloLectura}
            required
          />
          {rutInvalido && <p className="text-xs text-red-600 mt-1">RUT inválido.</p>}
        </div>
        <div>
          <Label htmlFor="editar-rol" requerido>
            Rol
          </Label>
          <Select
            id="editar-rol"
            name="rol"
            value={rol}
            onChange={(e) => setRol(e.target.value as Rol)}
            disabled={esYo}
            title={esYo ? 'No puede cambiar su propio rol' : undefined}
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {ETIQUETA_ROL[r]}
                {admiteVariosColegios(r) ? ' · varios colegios' : ''}
              </option>
            ))}
          </Select>
          {/* Un select deshabilitado no se envía: se manda el rol actual aparte. */}
          {esYo && <input type="hidden" name="rol" value={usuario.rol} />}
        </div>
      </div>

      <div>
        <Label htmlFor="editar-email" requerido>
          Correo electrónico
        </Label>
        <Input
          id="editar-email"
          name="email"
          type="email"
          defaultValue={usuario.email}
          pattern="[^\s@]+@[^\s@]+\.[^\s@]+"
          title="Ingrese un correo con @ y dominio, por ejemplo nombre@colegio.cl"
          maxLength={150}
          readOnly={datosBloqueados}
          className={soloLectura}
          required
        />
      </div>

      {eligeColegios && (
        <fieldset>
          <input type="hidden" name="gestionaColegios" value="1" />
          <legend className="text-sm font-medium text-slate-700 mb-1.5">
            También trabaja en
          </legend>
          <div className="rounded-md border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-y-auto">
            {colegiosDisponibles.map((c) => (
              <label
                key={c.id}
                className="flex items-center gap-2 px-3 py-2 text-sm text-slate-700 cursor-pointer hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  name="colegiosAdicionales"
                  value={c.id}
                  defaultChecked={colegiosDeLaPersona.includes(c.id)}
                  className="rounded border-slate-300 text-blue-800 focus:ring-blue-800"
                />
                {c.nombre}
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Al marcar un colegio queda con el rol elegido arriba y su misma contraseña. Al desmarcarlo
            pierde el acceso allí, pero se conserva lo que haya registrado. Solo aparecen los
            colegios que usted administra.
          </p>
        </fieldset>
      )}

      {!esYo && !admiteVariosColegios(rol) && colegiosDisponibles.length > 0 && (
        <p className="text-xs text-slate-500">
          Para asignarlo a otros colegios, elija el rol Administrador o Directivo.
        </p>
      )}

      {!datosBloqueados && !esYo && (
        <div>
          <Label htmlFor="editar-password">Nueva contraseña provisoria</Label>
          <Input
            id="editar-password"
            name="password"
            type="text"
            autoComplete="off"
            placeholder="Déjela vacía para no cambiarla"
          />
          <p className="text-xs text-slate-500 mt-1">
            Mínimo 8 caracteres, con letras y números. Deberá cambiarla en su próximo ingreso.
          </p>
        </div>
      )}

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variante="contorno" onClick={onListo}>
          Cancelar
        </Button>
        <BotonGuardar />
      </div>
    </form>
  );
}

// ─────────────────────────────── Eliminar ───────────────────────────────

export function EliminarUsuario({
  usuarioId,
  nombre,
  otrosColegios,
}: {
  usuarioId: string;
  nombre: string;
  /** Otros establecimientos donde la persona sigue trabajando. */
  otrosColegios: string[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function eliminar() {
    setError(null);
    iniciar(async () => {
      const r = await eliminarUsuario(usuarioId);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAbierto(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAbierto(true);
        }}
        title="Eliminar usuario"
        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <Modal
        abierto={abierto}
        onCerrar={() => !pendiente && setAbierto(false)}
        titulo="Eliminar usuario"
        acciones={
          <>
            <Button variante="contorno" onClick={() => setAbierto(false)} disabled={pendiente}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={eliminar} disabled={pendiente}>
              {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
              Eliminar
            </Button>
          </>
        }
      >
        <p>
          ¿Eliminar a <strong>{nombre}</strong> de este establecimiento?
        </p>
        <Alerta tipo="advertencia">
          Se borrará de la base de datos junto con su ficha de persona
          {otrosColegios.length > 0 ? (
            <>, salvo que conserva su cuenta en {otrosColegios.join(', ')}</>
          ) : null}
          . Si era profesor jefe de algún curso, el curso queda sin profesor jefe.
        </Alerta>
        <p className="text-xs text-slate-500">
          Excepción: si creó pautas, registró seguimientos o ejecutó una promoción, no se puede
          borrar sin perder esos registros. En ese caso solo pierde el acceso y su autoría se
          conserva.
        </p>
        {error && <Alerta tipo="error">{error}</Alerta>}
      </Modal>
    </>
  );
}
