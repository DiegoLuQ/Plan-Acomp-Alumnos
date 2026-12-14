'use client';

import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { Check, Loader2, X } from 'lucide-react';

import { Alerta, Button, Input, Label, Select } from '@/components/ui';
import { formatearRut, validarRut } from '@/lib/rut';
import { crearEstudiante, type EstadoAccion } from '../actions';

function Boton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending && <Loader2 className="w-4 h-4 animate-spin" />}
      Guardar estudiante
    </Button>
  );
}

export function FormEstudiante({
  cursos,
  anio,
}: {
  cursos: { id: string; nombre: string }[];
  anio: number;
}) {
  const [estado, accion] = useFormState<EstadoAccion, FormData>(crearEstudiante, {});
  const [rut, setRut] = useState('');

  // Validación en vivo del dígito verificador, para no esperar al servidor.
  const rutValido = rut.length > 2 ? validarRut(rut) : null;

  return (
    <form action={accion} className="space-y-5">
      <div>
        <Label htmlFor="rut" requerido>
          RUT
        </Label>
        <div className="relative">
          <Input
            id="rut"
            name="rut"
            value={rut}
            onChange={(e) => setRut(e.target.value)}
            onBlur={() => rutValido && setRut(formatearRut(rut))}
            placeholder="12.345.678-9"
            required
            className={
              rutValido === false ? 'border-red-400 focus-visible:ring-red-500 pr-9' : 'pr-9'
            }
          />
          {rutValido !== null && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              {rutValido ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <X className="w-4 h-4 text-red-500" />
              )}
            </span>
          )}
        </div>
        {rutValido === false && (
          <p className="text-xs text-red-600 mt-1">
            El dígito verificador no corresponde al RUT ingresado.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="nombres" requerido>
            Nombres
          </Label>
          <Input id="nombres" name="nombres" required />
        </div>
        <div>
          <Label htmlFor="apellidos" requerido>
            Apellidos
          </Label>
          <Input id="apellidos" name="apellidos" required />
        </div>
      </div>

      <div>
        <Label htmlFor="fechaNacimiento">Fecha de nacimiento</Label>
        <Input id="fechaNacimiento" name="fechaNacimiento" type="date" />
      </div>

      <div className="pt-4 border-t border-slate-200">
        <h3 className="text-sm font-medium text-slate-900 mb-3">Matrícula {anio} (opcional)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="cursoId">Curso</Label>
            <Select id="cursoId" name="cursoId">
              <option value="">Sin matricular</option>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="numeroLista">N° de lista</Label>
            <Input id="numeroLista" name="numeroLista" type="number" min={1} max={99} />
          </div>
        </div>
      </div>

      {estado?.error && <Alerta tipo="error">{estado?.error}</Alerta>}
      {estado?.exito && <Alerta tipo="exito">{estado?.exito}</Alerta>}

      <div className="flex justify-end pt-2">
        <Boton />
      </div>
    </form>
  );
}
