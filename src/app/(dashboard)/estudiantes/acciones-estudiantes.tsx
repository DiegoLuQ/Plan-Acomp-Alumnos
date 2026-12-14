'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, DatabaseZap, Loader2, Trash2 } from 'lucide-react';

import { Alerta, Button, Input, Modal } from '@/components/ui';
import { eliminarEstudiante, eliminarTodosLosEstudiantes } from './actions';
import {
  analizarCentral,
  importarCentral,
  type ResultadoCentral,
  type ResumenCentral,
} from './central/actions';

// ─────────────────────── Importar desde la base central ───────────────────────

export function ImportarCentral() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [resumen, setResumen] = useState<ResumenCentral | null>(null);
  const [resultado, setResultado] = useState<ResultadoCentral | null>(null);
  const [pendiente, iniciar] = useTransition();

  function abrir() {
    setAbierto(true);
    setResumen(null);
    setResultado(null);
    iniciar(async () => setResumen(await analizarCentral()));
  }

  function importar() {
    iniciar(async () => {
      const r = await importarCentral();
      setResultado(r);
      if (!r.error) router.refresh();
    });
  }

  const cerrar = () => !pendiente && setAbierto(false);
  const aImportar = (resumen?.nuevos ?? 0) + (resumen?.actualizados ?? 0) + (resumen?.restaurados ?? 0);

  return (
    <>
      <Button variante="contorno" onClick={abrir}>
        <DatabaseZap className="w-4 h-4" />
        Traer desde base central
      </Button>

      <Modal
        abierto={abierto}
        onCerrar={cerrar}
        titulo="Importar estudiantes desde la base central"
        acciones={
          resultado && !resultado.error ? (
            <Button onClick={() => setAbierto(false)}>Cerrar</Button>
          ) : (
            <>
              <Button variante="contorno" onClick={cerrar} disabled={pendiente}>
                Cancelar
              </Button>
              {resumen && !resumen.error && (
                <Button onClick={importar} disabled={pendiente || aImportar === 0}>
                  {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
                  Importar {aImportar} estudiante(s)
                </Button>
              )}
            </>
          )
        }
      >
        {pendiente && !resumen && (
          <p className="flex items-center gap-2 text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Consultando la base central…
          </p>
        )}

        {resumen?.error && <Alerta tipo="error">{resumen.error}</Alerta>}

        {resumen && !resumen.error && !resultado && (
          <>
            <p>
              La base central tiene <strong>{resumen.total}</strong> alumno(s) de su establecimiento
              para {resumen.anio}.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>{resumen.nuevos}</strong> nuevo(s)
              </li>
              <li>
                <strong>{resumen.actualizados}</strong> ya existente(s): se actualizan nombre, curso,
                promedio y asistencia
              </li>
              {!!resumen.restaurados && (
                <li>
                  <strong>{resumen.restaurados}</strong> eliminado(s) antes: se restauran (sus pautas
                  no)
                </li>
              )}
              {!!resumen.retirados && (
                <li>
                  <strong>{resumen.retirados}</strong> ya no vigente(s): su matrícula queda retirada
                </li>
              )}
              {!!resumen.ignorados && (
                <li className="text-slate-500">
                  {resumen.ignorados} no vigente(s) que no se importan
                </li>
              )}
            </ul>
            {!!resumen.cursosNuevos?.length && (
              <p>
                Se crearán los cursos: <strong>{resumen.cursosNuevos.join(', ')}</strong>.
              </p>
            )}
            {!!resumen.conError?.length && (
              <Alerta tipo="advertencia">
                {resumen.conError.length} fila(s) se omiten por errores:{' '}
                {resumen.conError
                  .slice(0, 5)
                  .map((e) => `${e.rut || 'sin RUN'} (${e.motivo})`)
                  .join(', ')}
                {resumen.conError.length > 5 && '…'}
              </Alerta>
            )}
          </>
        )}

        {resultado?.error && <Alerta tipo="error">{resultado.error}</Alerta>}
        {resultado && !resultado.error && (
          <Alerta tipo="exito">
            Importación terminada: {resultado.creados} creado(s), {resultado.actualizados}{' '}
            actualizado(s)
            {!!resultado.restaurados && `, ${resultado.restaurados} restaurado(s)`}
            {!!resultado.retirados && `, ${resultado.retirados} retirado(s)`},{' '}
            {resultado.cursosCreados} curso(s) nuevo(s) y {resultado.apoderadosVinculados}{' '}
            apoderado(s) vinculado(s).
          </Alerta>
        )}
      </Modal>
    </>
  );
}

// ─────────────────────────── Eliminar todos ───────────────────────────

export function EliminarTodos({ cantidad }: { cantidad: number }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function eliminar() {
    setError(null);
    iniciar(async () => {
      const r = await eliminarTodosLosEstudiantes(texto);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        variante="contorno"
        className="text-red-700 border-red-200 hover:bg-red-50"
        onClick={() => {
          setAbierto(true);
          setTexto('');
          setError(null);
        }}
        disabled={cantidad === 0}
      >
        <Trash2 className="w-4 h-4" />
        Eliminar todos
      </Button>

      <Modal
        abierto={abierto}
        onCerrar={() => !pendiente && setAbierto(false)}
        titulo="Eliminar todos los estudiantes"
        acciones={
          <>
            <Button variante="contorno" onClick={() => setAbierto(false)} disabled={pendiente}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={eliminar} disabled={pendiente || texto.trim() !== 'ELIMINAR'}>
              {pendiente && <Loader2 className="w-4 h-4 animate-spin" />}
              Eliminar todos
            </Button>
          </>
        }
      >
        <Alerta tipo="error">
          <div className="flex gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Se eliminarán <strong>todos los estudiantes</strong> del establecimiento y{' '}
              <strong>todas sus pautas</strong>.
            </span>
          </div>
        </Alerta>
        <p>
          Si después vuelve a importar un estudiante, se restaura su ficha, pero sus pautas no.
        </p>
        <div>
          <label htmlFor="confirmar-eliminar" className="block mb-1.5">
            Escriba <strong>ELIMINAR</strong> para confirmar:
          </label>
          <Input
            id="confirmar-eliminar"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            autoComplete="off"
            autoFocus
          />
        </div>
        {error && <Alerta tipo="error">{error}</Alerta>}
      </Modal>
    </>
  );
}

// ─────────────────────────── Eliminar uno ───────────────────────────

export function BotonEliminarEstudiante({
  estudianteId,
  nombre,
  pautas,
}: {
  estudianteId: string;
  nombre: string;
  /** Pautas del año activo, solo para informar. */
  pautas: number;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function eliminar() {
    setError(null);
    iniciar(async () => {
      const r = await eliminarEstudiante(estudianteId);
      if (r.error) {
        setError(r.error);
        return;
      }
      setAbierto(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAbierto(true);
          setError(null);
        }}
        title="Eliminar estudiante"
        className="p-1.5 rounded text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <Modal
        abierto={abierto}
        onCerrar={() => !pendiente && setAbierto(false)}
        titulo="Eliminar estudiante"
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
          ¿Eliminar a <strong>{nombre}</strong>?
        </p>
        <Alerta tipo="advertencia">
          También se eliminarán <strong>todas sus pautas</strong>
          {pautas > 0 && ` (${pautas} en el año activo)`}.
        </Alerta>
        {error && <Alerta tipo="error">{error}</Alerta>}
      </Modal>
    </>
  );
}
