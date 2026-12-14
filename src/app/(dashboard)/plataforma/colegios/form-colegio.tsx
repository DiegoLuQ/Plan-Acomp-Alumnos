'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { useCallback, useEffect, useState } from 'react';
import { ImageOff, Loader2, Pencil, Plus, Save } from 'lucide-react';

import { Alerta, Button, Input, Label, Modal } from '@/components/ui';
import { crearColegio, editarColegio, type EstadoAccion } from './actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
      Crear establecimiento
    </Button>
  );
}

export function FormColegio({ anioSugerido }: { anioSugerido: number }) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(crearColegio, {});

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Label htmlFor="nombre" requerido>
          Nombre del establecimiento
        </Label>
        <Input id="nombre" name="nombre" placeholder="Colegio San Andrés" required />
      </div>

      <div>
        <Label htmlFor="rbd" requerido>
          RBD
        </Label>
        <Input id="rbd" name="rbd" inputMode="numeric" placeholder="54321" required />
        <p className="text-xs text-slate-500 mt-1">
          Rol Base de Datos del establecimiento. Debe ser único.
        </p>
      </div>

      <div>
        <Label htmlFor="anio" requerido>
          Año escolar inicial
        </Label>
        <Input
          id="anio"
          name="anio"
          type="number"
          inputMode="numeric"
          defaultValue={anioSugerido}
          required
        />
        <p className="text-xs text-slate-500 mt-1">
          Queda como año activo. Sin él no se pueden crear cursos ni pautas.
        </p>
      </div>

      <div>
        <Label htmlFor="logoUrl">URL del logo</Label>
        <Input
          id="logoUrl"
          name="logoUrl"
          type="url"
          inputMode="url"
          placeholder="https://www.colegio.cl/logo.png"
        />
        <p className="text-xs text-slate-500 mt-1">
          Opcional. Aparece en el encabezado de la pauta y de la carta de compromiso.
        </p>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <Boton />
    </form>
  );
}

function BotonGuardar() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
      Guardar cambios
    </Button>
  );
}

interface DatosColegio {
  id: string;
  nombre: string;
  rbd: string;
  logoUrl: string | null;
}

function FormEditarColegio({ colegio, onCerrar }: { colegio: DatosColegio; onCerrar: () => void }) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(editarColegio, {});
  const [logo, setLogo] = useState(colegio.logoUrl ?? '');
  const [logoRoto, setLogoRoto] = useState(false);

  useEffect(() => {
    if (estado?.exito) onCerrar();
  }, [estado, onCerrar]);

  return (
    <form action={accion} className="space-y-4">
      <input type="hidden" name="colegioId" value={colegio.id} />

      <div>
        <Label htmlFor={`nombre-${colegio.id}`} requerido>
          Nombre del establecimiento
        </Label>
        <Input id={`nombre-${colegio.id}`} name="nombre" defaultValue={colegio.nombre} required />
      </div>

      <div>
        <Label htmlFor={`rbd-${colegio.id}`} requerido>
          RBD
        </Label>
        <Input
          id={`rbd-${colegio.id}`}
          name="rbd"
          inputMode="numeric"
          defaultValue={colegio.rbd}
          required
        />
      </div>

      <div>
        <Label htmlFor={`logo-${colegio.id}`}>URL del logo</Label>
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 rounded border border-slate-200 flex items-center justify-center bg-slate-50">
            {logo && !logoRoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo}
                alt=""
                className="h-11 w-11 object-contain"
                onError={() => setLogoRoto(true)}
              />
            ) : (
              <ImageOff className="w-5 h-5 text-slate-300" />
            )}
          </div>
          <Input
            id={`logo-${colegio.id}`}
            name="logoUrl"
            type="url"
            inputMode="url"
            value={logo}
            onChange={(e) => {
              setLogo(e.target.value);
              setLogoRoto(false);
            }}
            placeholder="https://www.colegio.cl/logo.png"
          />
        </div>
        <p className="text-xs text-slate-500 mt-1">
          {logo && logoRoto
            ? 'No se pudo cargar la imagen: revise que la URL apunte directo al archivo.'
            : 'Aparece en el encabezado de la pauta y de la carta de compromiso. Déjelo vacío para quitarlo.'}
        </p>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variante="contorno" onClick={onCerrar}>
          Cancelar
        </Button>
        <BotonGuardar />
      </div>
    </form>
  );
}

/** Botón "Editar" de cada fila: abre el modal con nombre, RBD y logo. */
export function BotonEditarColegio({ colegio }: { colegio: DatosColegio }) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = useCallback(() => setAbierto(false), []);

  return (
    <>
      <Button type="button" variante="fantasma" tamano="sm" onClick={() => setAbierto(true)}>
        <Pencil className="w-4 h-4" />
        Editar
      </Button>
      <Modal abierto={abierto} onCerrar={cerrar} titulo={`Editar ${colegio.nombre}`}>
        {/* Se monta al abrir: cada apertura parte con los datos actuales y sin mensajes viejos. */}
        {abierto && <FormEditarColegio colegio={colegio} onCerrar={cerrar} />}
      </Modal>
    </>
  );
}
