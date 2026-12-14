'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Loader2,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';

import { Alerta, Badge, Button, Card, CardContent, Input, Label, Select, Textarea } from '@/components/ui';
import { cn } from '@/lib/utils';
import { formatearRut } from '@/lib/rut';
import { crearPauta, guardarPauta } from '@/app/(dashboard)/pautas/actions';
import { SelectorDimensiones } from './selector-dimensiones';
import { SelectorCoCreadores } from './selector-co-creadores';
import { CardEstrategia } from './card-estrategia';
import {
  OBJETIVO_GENERAL_POR_DEFECTO,
  type DatosFormPauta,
  type DimensionConCatalogo,
  type EstrategiaForm,
  type EstudianteOpcion,
  type ResponsableOpcion,
  type UsuarioOpcion,
} from './tipos';

const INTERVALO_AUTOGUARDADO = 30_000;

interface Props {
  modo: 'crear' | 'editar';
  anio: number;
  estudiantes: EstudianteOpcion[];
  dimensiones: DimensionConCatalogo[];
  responsables: ResponsableOpcion[];
  usuarios: UsuarioOpcion[];
  pautaId?: string;
  versionInicial?: number;
  datosIniciales: DatosFormPauta;
  soloLectura?: boolean;
}

type EstadoGuardado =
  | { tipo: 'limpio' }
  | { tipo: 'pendiente' }
  | { tipo: 'guardando' }
  | { tipo: 'guardado'; cuando: Date }
  | { tipo: 'error'; mensaje: string };

export function DisenadorPauta({
  modo,
  anio,
  estudiantes,
  dimensiones,
  responsables,
  usuarios,
  pautaId: pautaIdInicial,
  versionInicial = 1,
  datosIniciales,
  soloLectura = false,
}: Props) {
  const router = useRouter();

  const [datos, setDatos] = useState<DatosFormPauta>(datosIniciales);
  const [pautaId, setPautaId] = useState(pautaIdInicial);
  const [version, setVersion] = useState(versionInicial);
  const [estado, setEstado] = useState<EstadoGuardado>({ tipo: 'limpio' });
  const [conflicto, setConflicto] = useState(false);
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [continuando, iniciarContinuar] = useTransition();
  const OBJETIVO_POR_DEFECTO = OBJETIVO_GENERAL_POR_DEFECTO;
  const [editarObjetivoPersonalizado, setEditarObjetivoPersonalizado] = useState(
    () => Boolean(datosIniciales.objetivoGeneral && datosIniciales.objetivoGeneral.trim() !== OBJETIVO_POR_DEFECTO.trim())
  );

  // Referencias para el auto-guardado, que corre fuera del ciclo de render.
  const datosRef = useRef(datos);
  const versionRef = useRef(version);
  const pautaIdRef = useRef(pautaId);
  const guardandoRef = useRef(false);
  // Estudiante con que se abrió la pauta: para avisar si se cambia al editar.
  const estudianteOriginalRef = useRef(datos.estudianteId);
  // Acordeón del paso 3: a lo más una estrategia abierta, todas cerradas al inicio.
  const [estrategiaAbierta, setEstrategiaAbierta] = useState<string | null>(null);

  useEffect(() => { datosRef.current = datos; }, [datos]);
  useEffect(() => { versionRef.current = version; }, [version]);
  useEffect(() => { pautaIdRef.current = pautaId; }, [pautaId]);

  const actualizar = useCallback(
    (cambios: Partial<DatosFormPauta>) => {
      if (soloLectura) return;
      setDatos((prev) => ({ ...prev, ...cambios }));
      setEstado({ tipo: 'pendiente' });
    },
    [soloLectura],
  );

  // ─────────────────────────── Guardado ───────────────────────────

  const construirPayload = useCallback((d: DatosFormPauta) => {
    const aNumero = (s: string) => {
      const t = s.trim();
      if (!t) return null;
      const n = Number(t.replace(',', '.'));
      return Number.isFinite(n) ? n : null;
    };

    return JSON.stringify({
      estudianteId: d.estudianteId,
      objetivoGeneral: d.objetivoGeneral,
      promedioFinal: aNumero(d.promedioFinal),
      porcentajeAsistencia: aNumero(d.porcentajeAsistencia),
      asignaturasReprobadas: Number(d.asignaturasReprobadas) || 0,
      riesgoRepitencia: d.riesgoRepitencia,
      estudianteRepite: d.estudianteRepite,
      promovidoSinCondiciones: d.promovidoSinCondiciones,
      coCreadorIds: d.coCreadorIds,
      estrategias: d.estrategias.map((e, i) => ({
        id: e.id,
        estrategiaBaseId: e.estrategiaBaseId,
        dimensionId: e.dimensionId,
        titulo: e.titulo,
        esPersonalizada: e.esPersonalizada,
        responsableIds: e.responsableIds,
        responsablesOtros: e.responsablesOtros || null,
        temporalidad: e.temporalidad,
        temporalidadDetalle: e.temporalidadDetalle || null,
        observacion: e.observacion || null,
        orden: i,
      })),
    });
  }, []);

  const guardar = useCallback(
    /** Devuelve si quedó guardado. */
    async (silencioso: boolean): Promise<boolean> => {
      if (soloLectura || guardandoRef.current || conflicto) return false;

      const d = datosRef.current;
      if (!d.estudianteId) {
        if (!silencioso) setErrorGlobal('Seleccione un estudiante antes de guardar.');
        return false;
      }

      guardandoRef.current = true;
      setEstado({ tipo: 'guardando' });
      setErrorGlobal(null);

      try {
        const payload = construirPayload(d);
        const id = pautaIdRef.current;

        const r = id
          ? await guardarPauta(id, versionRef.current, payload)
          : await crearPauta(payload);

        if (r.conflicto) {
          setConflicto(true);
          setEstado({ tipo: 'error', mensaje: r.error ?? 'Conflicto de versión.' });
          return false;
        }
        if (r.error) {
          setEstado({ tipo: 'error', mensaje: r.error });
          if (!silencioso) setErrorGlobal(r.error);
          return false;
        }

        if (r.pautaId && !id) {
          setPautaId(r.pautaId);
          pautaIdRef.current = r.pautaId;
          // Cambia la URL a la de edición sin recargar, para que un refresh
          // no vuelva a crear una pauta nueva.
          window.history.replaceState(null, '', `/pautas/${r.pautaId}/editar`);
        }
        if (r.version) {
          setVersion(r.version);
          versionRef.current = r.version;
        }
        estudianteOriginalRef.current = d.estudianteId;
        setEstado({ tipo: 'guardado', cuando: new Date() });
        return true;
      } catch (e) {
        const mensaje = e instanceof Error ? e.message : 'Error al guardar.';
        setEstado({ tipo: 'error', mensaje });
        if (!silencioso) setErrorGlobal(mensaje);
        return false;
      } finally {
        guardandoRef.current = false;
      }
    },
    [soloLectura, conflicto, construirPayload],
  );

  // Auto-guardado cada 30 s, solo si hay cambios pendientes.
  useEffect(() => {
    if (soloLectura || conflicto) return;
    const t = setInterval(() => {
      if (estado.tipo === 'pendiente') void guardar(true);
    }, INTERVALO_AUTOGUARDADO);
    return () => clearInterval(t);
  }, [estado.tipo, guardar, soloLectura, conflicto]);

  // Aviso al cerrar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (estado.tipo !== 'pendiente') return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [estado.tipo]);

  // ─────────────────────────── Estrategias ───────────────────────────

  function alternarEstrategia(dimensionId: string, base: { id: string; titulo: string }) {
    const existe = datos.estrategias.find((e) => e.estrategiaBaseId === base.id);
    if (existe) {
      actualizar({ estrategias: datos.estrategias.filter((e) => e.clave !== existe.clave) });
    } else {
      const nueva: EstrategiaForm = {
        clave: `nueva-${crypto.randomUUID()}`,
        estrategiaBaseId: base.id,
        dimensionId,
        titulo: base.titulo,
        esPersonalizada: false,
        responsableIds: [],
        responsablesOtros: '',
        temporalidad: 'MENSUAL',
        temporalidadDetalle: '',
        observacion: '',
      };
      actualizar({ estrategias: [...datos.estrategias, nueva] });
    }
  }

  function agregarPersonalizada(dimensionId: string, titulo: string) {
    const nueva: EstrategiaForm = {
      clave: `nueva-${crypto.randomUUID()}`,
      estrategiaBaseId: null,
      dimensionId,
      titulo,
      esPersonalizada: true,
      responsableIds: [],
      responsablesOtros: '',
      temporalidad: 'MENSUAL',
      temporalidadDetalle: '',
      observacion: '',
    };
    actualizar({ estrategias: [...datos.estrategias, nueva] });
  }

  function cambiarEstrategia(clave: string, cambios: Partial<EstrategiaForm>) {
    actualizar({
      estrategias: datos.estrategias.map((e) => (e.clave === clave ? { ...e, ...cambios } : e)),
    });
  }

  function quitarEstrategia(clave: string) {
    actualizar({ estrategias: datos.estrategias.filter((e) => e.clave !== clave) });
  }

  // ─────────────────────────── Continuar a la carta ───────────────────────────

  /**
   * La pauta ya no se finaliza aquí. El flujo es: pauta → carta de compromiso
   * (al guardarla queda ELABORADA) → subir los PDF firmados (queda FINALIZADA).
   */
  function alContinuar() {
    iniciarContinuar(async () => {
      if (!(await guardar(false))) return;
      const id = pautaIdRef.current;
      if (!id) {
        setErrorGlobal('Guarde la pauta antes de continuar.');
        return;
      }
      router.push(`/pautas/${id}/compromiso`);
    });
  }

  // ─────────────────────────── Render ───────────────────────────

  const estudianteSeleccionado = estudiantes.find((e) => e.id === datos.estudianteId);

  const filtrados = busqueda.trim()
    ? estudiantes.filter((e) => {
        const t = busqueda.toLowerCase().replace(/[.\s-]/g, '');
        return (
          `${e.nombres} ${e.apellidos}`.toLowerCase().includes(busqueda.toLowerCase()) ||
          e.rut.replace(/[.\s-]/g, '').includes(t)
        );
      }).slice(0, 8)
    : [];

  const dimensionesPorId = new Map(dimensiones.map((d) => [d.id, d]));

  return (
    <div className="space-y-6">
      {conflicto && (
        <Alerta tipo="error">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium">Conflicto de edición</p>
              <p className="mt-1">
                Otro usuario guardó cambios en esta pauta mientras usted la editaba. Sus cambios
                no se guardaron para no sobrescribir los suyos. Recargue para ver la versión
                actual.
              </p>
              <Button
                variante="peligro"
                tamano="sm"
                className="mt-3"
                onClick={() => router.refresh()}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Recargar la pauta
              </Button>
            </div>
          </div>
        </Alerta>
      )}

      {errorGlobal && !conflicto && <Alerta tipo="error">{errorGlobal}</Alerta>}

      {/* ─────── Paso 1: estudiante y diagnóstico ─────── */}
      <Card>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-blue-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            1
          </span>
          <h2 className="font-semibold text-slate-900">Estudiante y situación académica</h2>
        </div>

        <CardContent className="space-y-5">
          {!estudianteSeleccionado ? (
            <div>
              <Label requerido>Buscar estudiante</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Nombre, apellido o RUT..."
                  className="pl-9"
                  autoFocus
                />
              </div>

              {filtrados.length > 0 && (
                <div className="mt-2 border border-slate-200 rounded-md divide-y divide-slate-100 overflow-hidden">
                  {filtrados.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => {
                        // Prellena con la matrícula del año; los campos siguen editables.
                        actualizar({
                          estudianteId: e.id,
                          promedioFinal: e.promedioFinal?.toString() ?? '',
                          porcentajeAsistencia: e.porcentajeAsistencia?.toString() ?? '',
                        });
                        setBusqueda('');
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="text-sm font-medium text-slate-900">
                        {e.apellidos}, {e.nombres}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatearRut(e.rut)} · {e.cursoTexto}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {busqueda.trim() && filtrados.length === 0 && (
                <p className="text-sm text-slate-500 mt-2">
                  Sin resultados. Solo aparecen estudiantes con matrícula vigente en {anio}.
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-md">
              <div className="w-9 h-9 rounded-full bg-blue-800 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                {estudianteSeleccionado?.nombres.charAt(0)}
                {estudianteSeleccionado?.apellidos.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-900">
                  {estudianteSeleccionado?.apellidos}, {estudianteSeleccionado?.nombres}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {estudianteSeleccionado && formatearRut(estudianteSeleccionado.rut)} ·{' '}
                  {estudianteSeleccionado?.cursoTexto} · {anio}
                </div>
              </div>
              {!soloLectura && (
                <Button
                  variante="fantasma"
                  tamano="sm"
                  onClick={() => actualizar({ estudianteId: '' })}
                >
                  Cambiar
                </Button>
              )}
            </div>
          )}

          {modo === 'editar' && datos.estudianteId !== estudianteOriginalRef.current && (
            <Alerta tipo="advertencia">
              {datos.estudianteId
                ? 'Al guardar, la pauta pasará a este estudiante con su curso actual.'
                : 'Busque y seleccione el estudiante al que pertenece esta pauta.'}
            </Alerta>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label htmlFor="objetivo" requerido className="mb-0">
                Objetivo general del acompañamiento
              </Label>
              {!soloLectura && (
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editarObjetivoPersonalizado}
                    onChange={(e) => {
                      const activar = e.target.checked;
                      setEditarObjetivoPersonalizado(activar);
                      if (!activar) {
                        actualizar({ objetivoGeneral: OBJETIVO_POR_DEFECTO });
                      }
                    }}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 cursor-pointer"
                  />
                  <span>Modificar objetivo</span>
                </label>
              )}
            </div>
            <Textarea
              id="objetivo"
              value={datos.objetivoGeneral}
              onChange={(e) => actualizar({ objetivoGeneral: e.target.value })}
              placeholder="Describa el propósito del acompañamiento para este estudiante..."
              rows={3}
              disabled={soloLectura || !editarObjetivoPersonalizado}
              className={cn(!editarObjetivoPersonalizado && !soloLectura && 'bg-slate-50 text-slate-700')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="promedio">Promedio final</Label>
              <Input
                id="promedio"
                value={datos.promedioFinal}
                onChange={(e) => actualizar({ promedioFinal: e.target.value })}
                placeholder="5.4"
                inputMode="decimal"
                disabled={soloLectura}
              />
            </div>
            <div>
              <Label htmlFor="asistencia">% de asistencia</Label>
              <Input
                id="asistencia"
                value={datos.porcentajeAsistencia}
                onChange={(e) => actualizar({ porcentajeAsistencia: e.target.value })}
                placeholder="87.5"
                inputMode="decimal"
                disabled={soloLectura}
              />
            </div>
            <div>
              <Label htmlFor="reprobadas">Asignaturas reprobadas</Label>
              <Input
                id="reprobadas"
                type="number"
                min={0}
                max={20}
                value={datos.asignaturasReprobadas}
                onChange={(e) => actualizar({ asignaturasReprobadas: e.target.value })}
                disabled={soloLectura}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={datos.riesgoRepitencia}
                onChange={(e) => actualizar({ riesgoRepitencia: e.target.checked })}
                disabled={soloLectura}
                className="w-4 h-4 rounded border-slate-300 text-blue-800 focus:ring-blue-800"
              />
              <span className="text-sm text-slate-700">En riesgo de repitencia</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={datos.estudianteRepite}
                onChange={(e) => actualizar({ estudianteRepite: e.target.checked })}
                disabled={soloLectura}
                className="w-4 h-4 rounded border-slate-300 text-blue-800 focus:ring-blue-800"
              />
              <span className="text-sm text-slate-700">Estudiante repite</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={datos.promovidoSinCondiciones}
                onChange={(e) => actualizar({ promovidoSinCondiciones: e.target.checked })}
                disabled={soloLectura}
                className="w-4 h-4 rounded border-slate-300 text-blue-800 focus:ring-blue-800"
              />
              <span className="text-sm text-slate-700">Promovido sin condiciones</span>
            </label>
          </div>

          <div>
            <Label>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Co-creadores
              </span>
            </Label>
            <SelectorCoCreadores
              usuarios={usuarios}
              seleccionados={datos.coCreadorIds}
              onChange={(coCreadorIds) => actualizar({ coCreadorIds })}
              deshabilitado={soloLectura}
            />
          </div>
        </CardContent>
      </Card>

      {/* ─────── Paso 2: dimensiones ─────── */}
      <Card>
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-blue-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
            2
          </span>
          <h2 className="font-semibold text-slate-900">Dimensiones y estrategias</h2>
        </div>
        <CardContent>
          <SelectorDimensiones
            dimensiones={dimensiones}
            estrategias={datos.estrategias}
            onAlternar={alternarEstrategia}
            onAgregarPersonalizada={agregarPersonalizada}
            soloLectura={soloLectura}
          />
        </CardContent>
      </Card>

      {/* ─────── Paso 3: configuración ─────── */}
      {datos.estrategias.length > 0 && (
        <Card>
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-blue-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
              3
            </span>
            <h2 className="font-semibold text-slate-900">Responsables y temporalidad</h2>
            <Badge className="ml-auto">{datos.estrategias.length}</Badge>
          </div>
          <CardContent className="space-y-3">
            {datos.estrategias.map((e) => {
              const dim = dimensionesPorId.get(e.dimensionId);
              return (
                <CardEstrategia
                  key={e.clave}
                  estrategia={e}
                  colorDimension={dim?.color ?? 'blue'}
                  nombreDimension={dim?.codigo ?? ''}
                  responsables={responsables}
                  onCambiar={(c) => cambiarEstrategia(e.clave, c)}
                  onQuitar={() => quitarEstrategia(e.clave)}
                  expandida={estrategiaAbierta === e.clave}
                  onAlternar={() =>
                    setEstrategiaAbierta((actual) => (actual === e.clave ? null : e.clave))
                  }
                  soloLectura={soloLectura}
                />
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* ─────── Barra de acciones ─────── */}
      {!soloLectura && (
        <div className="sticky bottom-0 -mx-4 px-4 sm:-mx-6 sm:px-6 py-3 sm:py-3.5 bg-white border-t border-slate-200 flex flex-col-reverse items-stretch sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
          <IndicadorGuardado estado={estado} />

          <div className="flex flex-wrap items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
            <Button
              variante="contorno"
              onClick={() => void guardar(false)}
              disabled={estado.tipo === 'guardando' || conflicto || !datos.estudianteId}
            >
              {estado.tipo === 'guardando' && <Loader2 className="w-4 h-4 animate-spin" />}
              Guardar borrador
            </Button>
            <Button
              onClick={alContinuar}
              disabled={
                continuando ||
                conflicto ||
                !datos.estudianteId ||
                datos.estrategias.length === 0 ||
                !datos.objetivoGeneral.trim()
              }
            >
              {continuando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
              Guardar y continuar a la carta
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function IndicadorGuardado({ estado }: { estado: EstadoGuardado }) {
  const base = 'flex items-center gap-1.5 text-xs';

  switch (estado.tipo) {
    case 'guardando':
      return (
        <span className={cn(base, 'text-slate-500')}>
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Guardando...
        </span>
      );
    case 'guardado':
      return (
        <span className={cn(base, 'text-emerald-700')}>
          <Cloud className="w-3.5 h-3.5" />
          Guardado a las{' '}
          {estado.cuando.toLocaleTimeString('es-CL', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'America/Santiago',
          })}
        </span>
      );
    case 'pendiente':
      return (
        <span className={cn(base, 'text-amber-700')}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Cambios sin guardar — se guardarán automáticamente
        </span>
      );
    case 'error':
      return (
        <span className={cn(base, 'text-red-700')}>
          <AlertTriangle className="w-3.5 h-3.5" />
          {estado.mensaje}
        </span>
      );
    default:
      return <span className={cn(base, 'text-slate-400')}>Sin cambios</span>;
  }
}
