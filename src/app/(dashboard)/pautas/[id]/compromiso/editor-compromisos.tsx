'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Save, Check, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { SeccionCompromiso } from '@prisma/client';

import { Button, Textarea } from '@/components/ui';
import { formatearRut } from '@/lib/rut';
import { formatearFecha } from '@/lib/utils';
import { BotonImprimir } from '@/components/pautas/boton-imprimir';
import { guardarCompromisosPauta, type CompromisoSeleccionInput } from './actions';

export interface CompromisoStateItem {
  id?: string;
  compromisoBaseId?: string | null;
  seccion: SeccionCompromiso;
  categoria: string | null;
  texto: string;
  asumido: boolean;
  orden: number;
}

interface Props {
  pautaId: string;
  colegioNombre: string;
  colegioLogoUrl: string | null;
  creadorNombre: string;
  estudianteNombre: string;
  estudianteRut: string;
  cursoTexto: string;
  anio: number;
  fechaInicio: Date | null;
  fechaTermino: Date | null;
  apoderadoNombre: string;
  apoderadoRut: string;
  parentesco: string;
  apoderadoTelefono: string;
  apoderadoEmail: string;
  compromisosIniciales: CompromisoStateItem[];
  otrosCompromisosIniciales: string;
  /** Si la pauta ya tiene compromisos y fechas en la base (no solo valores por defecto). */
  yaGuardado: boolean;
  soloLectura?: boolean;
}

/** Huella de lo editable, para saber si hay cambios sin guardar. */
function huella(compromisos: CompromisoStateItem[], otros: string, inicio: string, termino: string) {
  return JSON.stringify([compromisos.map((c) => c.asumido), otros.trim(), inicio, termino]);
}

export function EditorCompromisosPauta({
  pautaId,
  colegioNombre,
  colegioLogoUrl,
  creadorNombre,
  estudianteNombre,
  estudianteRut,
  cursoTexto,
  anio,
  fechaInicio,
  fechaTermino,
  apoderadoNombre,
  apoderadoRut,
  parentesco,
  apoderadoTelefono,
  apoderadoEmail,
  compromisosIniciales,
  otrosCompromisosIniciales,
  yaGuardado,
  soloLectura = false,
}: Props) {
  const [compromisos, setCompromisos] = useState<CompromisoStateItem[]>(compromisosIniciales);
  const [otros, setOtros] = useState(otrosCompromisosIniciales);
  const [fInicioStr, setFInicioStr] = useState(
    fechaInicio ? new Date(fechaInicio).toISOString().split('T')[0] : `${anio}-03-01`,
  );
  const [fTerminoStr, setFTerminoStr] = useState(
    fechaTermino ? new Date(fechaTermino).toISOString().split('T')[0] : `${anio}-12-31`,
  );
  const [guardadoExitosisimo, setGuardadoExitosisimo] = useState(false);
  const [ultimoGuardado, setUltimoGuardado] = useState(() =>
    yaGuardado ? huella(compromisos, otros, fInicioStr, fTerminoStr) : '',
  );
  const sinGuardar = huella(compromisos, otros, fInicioStr, fTerminoStr) !== ultimoGuardado;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const estItems = compromisos.filter((c) => c.seccion === 'ESTABLECIMIENTO');
  const famItems = compromisos.filter((c) => c.seccion === 'FAMILIA');

  // Categorías de la familia preservando el orden
  const categoriasFam = Array.from(new Set(famItems.map((f) => f.categoria).filter(Boolean))) as string[];

  function alternarCompromiso(idxGlobal: number) {
    if (soloLectura) return;
    setCompromisos((prev) =>
      prev.map((c, i) => (i === idxGlobal ? { ...c, asumido: !c.asumido } : c)),
    );
    setGuardadoExitosisimo(false);
  }

  function alternarTodos(valor: boolean) {
    if (soloLectura) return;
    setCompromisos((prev) => prev.map((c) => ({ ...c, asumido: valor })));
    setGuardadoExitosisimo(false);
  }

  /** Guarda lo marcado en pantalla. Devuelve si quedó guardado. */
  async function guardar(): Promise<boolean> {
    setErrorMsg(null);
    setGuardadoExitosisimo(false);

    // Mismas reglas que el servidor, para avisar antes de enviar.
    if (!fInicioStr) {
      setErrorMsg('Ingrese la fecha de inicio completa.');
      return false;
    }
    if (!fTerminoStr) {
      setErrorMsg('Ingrese la fecha de término completa.');
      return false;
    }
    if (fTerminoStr < fInicioStr) {
      setErrorMsg('La fecha de término no puede ser anterior a la de inicio.');
      return false;
    }

    const payload: CompromisoSeleccionInput[] = compromisos.map((c, i) => ({
      compromisoBaseId: c.compromisoBaseId,
      seccion: c.seccion,
      categoria: c.categoria,
      texto: c.texto,
      asumido: c.asumido,
      orden: i,
    }));

    const r = await guardarCompromisosPauta(pautaId, payload, otros, fInicioStr || null, fTerminoStr || null);
    if (r.error) {
      setErrorMsg(r.error);
      return false;
    }

    setUltimoGuardado(huella(compromisos, otros, fInicioStr, fTerminoStr));
    setGuardadoExitosisimo(true);
    setTimeout(() => setGuardadoExitosisimo(false), 4000);
    return true;
  }

  function alGuardar() {
    startTransition(async () => {
      await guardar();
    });
  }

  return (
    <div className="bg-slate-100 min-h-screen px-2 py-3 sm:px-4 sm:py-8 print:bg-white print:p-0">
      {/* El PDF lo imprime el servidor desde lo GUARDADO: por eso se guarda antes de descargar. */}
      <BotonImprimir
        tituloDocumento={`Anexo_7_Carta_Compromiso_${estudianteNombre.replace(/[^a-zA-Z0-9]/g, '_')}`}
        urlPdf={`/api/pautas/${pautaId}/compromiso/pdf`}
        antesDeDescargar={soloLectura ? undefined : guardar}
      />

      {/* Barra superior de guardado (Oculta en impresión) */}
      {!soloLectura && (
        <div className="no-print max-w-[210mm] mx-auto mb-4 bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-medium text-slate-700">
              Seleccione los compromisos asumidos para este estudiante.
            </span>
            <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-200 sm:pl-3">
              <button
                type="button"
                onClick={() => alternarTodos(true)}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium underline"
              >
                Marcar todos
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={() => alternarTodos(false)}
                className="text-xs text-slate-500 hover:text-slate-700 font-medium underline"
              >
                Desmarcar todos
              </button>
            </div>
            {sinGuardar && !guardadoExitosisimo && !isPending && (
              <span className="text-xs text-amber-700 font-medium flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" />
                Cambios sin guardar
              </span>
            )}
            {guardadoExitosisimo && (
              <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Guardado: la pauta quedó elaborada.
              </span>
            )}
            {/* Siguiente paso del flujo: firmar e ingresar los PDF en el detalle de la pauta. */}
            {!sinGuardar && ultimoGuardado && (
              <Link
                href={`/pautas/${pautaId}`}
                className="text-xs text-blue-700 hover:text-blue-900 font-medium underline"
              >
                Subir documentos firmados →
              </Link>
            )}
            {errorMsg && (
              <span className="text-xs text-red-600 font-medium flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" />
                {errorMsg}
              </span>
            )}
          </div>

          <Button type="button" onClick={alGuardar} disabled={isPending}>
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Guardar compromisos
          </Button>
        </div>
      )}

      {/* Hoja oficial imprimible. En pantallas angostas conserva su diseño y se desplaza en horizontal. */}
      <div className="overflow-x-auto print:overflow-visible">
      <div className="print-area mx-auto bg-white shadow-lg print:shadow-none max-w-[210mm] min-w-[640px] print:min-w-0 pt-3 px-6 pb-6 print:p-0 text-slate-900 leading-tight">
        {/* ─────────── Encabezado ─────────── */}
        <header className="flex items-center gap-4 border-b-2 border-slate-800 pb-3 mb-4">
          {/* El logo va a la izquierda; un espacio igual a la derecha mantiene el título centrado. */}
          {colegioLogoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={colegioLogoUrl}
              alt=""
              className="h-14 w-14 object-contain shrink-0"
              crossOrigin="anonymous"
            />
          )}
          <div className="flex-1 text-center">
            <h1 className="text-base font-bold uppercase tracking-wide text-blue-900 print:text-slate-900">
              ANEXO 7: CARTA DE COMPROMISO FAMILIA - COLEGIO
            </h1>
            <p className="text-[11px] font-medium text-slate-700 mt-0.5">
              Plan de Acompañamiento Pedagógico - Decreto N° 67/2018
            </p>
            <p className="text-[10px] text-slate-500 italic mt-0.5">
              Acuerdo formal de colaboración para el éxito académico del estudiante
            </p>
          </div>
          {colegioLogoUrl && <div className="w-14 shrink-0" />}
        </header>

        {/* ─────────── Preámbulo ─────────── */}
        <p className="text-[10px] text-slate-700 mb-4 text-justify leading-snug">
          En el marco del Decreto N° 67/2018 del Ministerio de Educación, que establece normas sobre evaluación, calificación y promoción escolar, y reconociendo que el éxito académico de los estudiantes requiere del trabajo conjunto entre el colegio y la familia, las partes firmantes acuerdan establecer los siguientes compromisos para apoyar el proceso de acompañamiento pedagógico del estudiante identificado.
        </p>

        {/* ─────────── 1. Identificación de las Partes ─────────── */}
        <section className="mb-4 print-evitar-corte">
          <h2 className="text-[11px] font-bold uppercase tracking-wide bg-blue-800 text-white print:bg-slate-800 px-3 py-1 mb-1">
            1. IDENTIFICACIÓN DE LAS PARTES
          </h2>
          <table className="w-full table-fixed text-[10.5px] border-collapse border border-slate-300">
            <colgroup>
              <col className="w-[26%]" />
              <col className="w-[39%]" />
              <col className="w-[12%]" />
              <col className="w-[23%]" />
            </colgroup>
            <tbody>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Establecimiento:
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle break-words" colSpan={3}>
                  {colegioNombre}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Representado por (Nombre y cargo):
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle break-words" colSpan={3}>
                  {creadorNombre} (Profesor/a Jefe / Equipo de Acompañamiento)
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Nombre del estudiante:
                </td>
                <td className="border border-slate-300 px-2 py-1 font-medium align-middle break-words">
                  {estudianteNombre}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold text-right align-middle">
                  RUN:
                </td>
                <td className="border border-slate-300 px-2 py-1 font-medium align-middle whitespace-nowrap">
                  {formatearRut(estudianteRut)}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Curso:
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle break-words" colSpan={3}>
                  {cursoTexto} · Año escolar {anio}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Nombre del apoderado/a:
                </td>
                <td className="border border-slate-300 px-2 py-1 font-medium align-middle break-words">
                  {apoderadoNombre || '____________________'}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold text-right align-middle">
                  RUN:
                </td>
                <td className="border border-slate-300 px-2 py-1 font-medium align-middle whitespace-nowrap">
                  {apoderadoRut ? formatearRut(apoderadoRut) : '__________________'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Parentesco:
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle break-words">
                  {parentesco}
                </td>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold text-right align-middle">
                  Teléfono:
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle whitespace-nowrap">
                  {apoderadoTelefono || '__________________'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-50 px-2 py-1 font-semibold align-middle">
                  Correo electrónico:
                </td>
                <td className="border border-slate-300 px-2 py-1 align-middle break-all" colSpan={3}>
                  {apoderadoEmail || '____________________'}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* ─────────── 2. COMPROMISOS DEL ESTABLECIMIENTO EDUCACIONAL ─────────── */}
        <section className="mb-4 print-evitar-corte">
          <h2 className="text-[11px] font-bold uppercase tracking-wide bg-blue-800 text-white print:bg-slate-800 px-3 py-1 mb-1">
            2. COMPROMISOS DEL ESTABLECIMIENTO EDUCACIONAL
          </h2>
          <table className="w-full table-fixed text-[10px] border-collapse border border-slate-300">
            <colgroup>
              <col className="w-9" />
              <col className="w-[calc(100%-2.25rem)]" />
            </colgroup>
            <tbody>
              {estItems.map((item, index) => {
                const idxGlobal = compromisos.findIndex((c) => c === item);
                return (
                  <tr
                    key={item.id ?? index}
                    onClick={() => alternarCompromiso(idxGlobal)}
                    className={`cursor-pointer hover:bg-slate-50 ${item.asumido ? '' : 'print:hidden'}`}
                  >
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold text-center bg-slate-50 align-middle">
                      <span className="w-4 h-4 border border-slate-500 rounded-sm shrink-0 inline-flex items-center justify-center bg-white text-center font-bold text-[10px] leading-none">
                        {item.asumido ? '✓' : ''}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 align-middle break-words">
                      <span className={item.asumido ? 'text-slate-900 font-medium' : 'text-slate-500'}>
                        {item.texto}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!estItems.some((c) => c.asumido) && (
                <tr className="hidden print:table-row">
                  <td colSpan={2} className="border border-slate-300 px-2.5 py-1.5 italic text-slate-500">
                    Sin compromisos marcados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        {/* ─────────── 3. COMPROMISOS DE LA FAMILIA ─────────── */}
        {/* Es la sección más larga: puede seguir en la hoja siguiente, pero cada categoría va entera. */}
        <section className="mb-4">
          <h2 className="text-[11px] font-bold uppercase tracking-wide bg-blue-800 text-white print:bg-slate-800 px-3 py-1 mb-1">
            3. COMPROMISOS DE LA FAMILIA<span className="print:hidden"> (Marque los que asume)</span>
          </h2>
          {/* Al imprimir solo salen los compromisos marcados (y las categorías que tengan alguno). */}
          <div className="border border-slate-300 divide-y divide-slate-200 text-[10px]">
            {categoriasFam.map((cat) => {
              const catItems = famItems.filter((f) => f.categoria === cat);
              const algunoAsumido = catItems.some((f) => f.asumido);
              return (
                <div key={cat} className={`print-evitar-corte ${algunoAsumido ? '' : 'print:hidden'}`}>
                  <div className="print-unir-siguiente bg-slate-100 font-bold px-2.5 py-1 uppercase text-slate-800 border-b border-slate-200">
                    {cat}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {catItems.map((item, idx) => {
                      const idxGlobal = compromisos.findIndex((c) => c === item);
                      return (
                        <div
                          key={item.id ?? idx}
                          onClick={() => alternarCompromiso(idxGlobal)}
                          className={`flex items-start gap-2.5 px-3 py-1.5 cursor-pointer hover:bg-slate-50 select-none ${item.asumido ? '' : 'print:hidden'}`}
                        >
                          <span className="w-4 h-4 mt-0.5 border border-slate-500 rounded-sm shrink-0 inline-flex items-center justify-center bg-white text-center font-bold text-[10px] leading-none">
                            {item.asumido ? '✓' : ''}
                          </span>
                          <span className={item.asumido ? 'text-slate-900 font-medium' : 'text-slate-500'}>
                            {item.texto}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* OTROS COMPROMISOS: al imprimir, solo si se escribió algo. */}
            <div className={otros.trim() ? '' : 'print:hidden'}>
              <div className="bg-slate-100 font-bold px-2.5 py-1 uppercase text-slate-800 border-b border-slate-200">
                OTROS COMPROMISOS (especificar)
              </div>
              <div className="p-2.5">
                {!soloLectura && (
                  <Textarea
                    value={otros}
                    onChange={(e) => {
                      setOtros(e.target.value);
                      setGuardadoExitosisimo(false);
                    }}
                    placeholder="Escriba otros compromisos específicos acordados con la familia..."
                    rows={2}
                    className="text-xs no-print mb-1"
                  />
                )}
                <p className={`${soloLectura ? 'block' : 'hidden print:block'} text-slate-800 italic text-[10px] break-words whitespace-pre-wrap`}>
                  {otros || '____________________________________________________________________________________________________'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─────────── 4. VIGENCIA Y CONDICIONES ─────────── */}
        <section className="mb-4 print-evitar-corte">
          <h2 className="text-[11px] font-bold uppercase tracking-wide bg-blue-800 text-white print:bg-slate-800 px-3 py-1 mb-1">
            4. VIGENCIA Y CONDICIONES
          </h2>
          <div className="border border-slate-300 p-2 text-[10px] space-y-2">
            <p className="text-justify leading-snug">
              El presente compromiso tendrá vigencia desde la fecha de su firma hasta el término del año escolar en curso, pudiendo ser renovado o modificado de común acuerdo entre las partes. El incumplimiento de los compromisos aquí establecidos será abordado mediante entrevistas y acuerdos complementarios, siempre priorizando el bienestar y el éxito académico del estudiante.
            </p>
            <div className="flex gap-8 pt-1 font-semibold text-slate-800 flex-wrap items-center">
              <div className="flex items-center gap-2">
                <span>Fecha de inicio:</span>
                {!soloLectura ? (
                  <input
                    type="date"
                    value={fInicioStr}
                    onChange={(e) => {
                      setFInicioStr(e.target.value);
                      setGuardadoExitosisimo(false);
                    }}
                    className="no-print h-7 px-2 border border-slate-300 rounded text-[10px] font-normal"
                  />
                ) : null}
                <span className={soloLectura ? 'font-normal border-b border-slate-400 px-2' : 'hidden print:inline font-normal border-b border-slate-400 px-2'}>
                  {fInicioStr ? formatearFecha(fInicioStr) : (fechaInicio ? formatearFecha(fechaInicio) : `01/03/${anio}`)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span>Fecha de término:</span>
                {!soloLectura ? (
                  <input
                    type="date"
                    value={fTerminoStr}
                    onChange={(e) => {
                      setFTerminoStr(e.target.value);
                      setGuardadoExitosisimo(false);
                    }}
                    className="no-print h-7 px-2 border border-slate-300 rounded text-[10px] font-normal"
                  />
                ) : null}
                <span className={soloLectura ? 'font-normal border-b border-slate-400 px-2' : 'hidden print:inline font-normal border-b border-slate-400 px-2'}>
                  {fTerminoStr ? formatearFecha(fTerminoStr) : (fechaTermino ? formatearFecha(fechaTermino) : `31/12/${anio}`)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ─────────── 5. FIRMAS ─────────── */}
        {/* Unida a la sección 4: si no cabe, ambas pasan juntas a la hoja siguiente y
            las firmas nunca quedan solas. Repite la identificación del estudiante para
            que la hoja firmada no pueda separarse de la carta sin que se note. */}
        <section className="mt-5 print-evitar-corte print-unir-anterior">
          <h2 className="text-[11px] font-bold uppercase tracking-wide bg-blue-800 text-white print:bg-slate-800 px-3 py-1 mb-2">
            5. FIRMAS
          </h2>
          <p className="text-[9.5px] italic text-slate-600 mb-1 text-center">
            Declaramos haber leído, comprendido y aceptado los compromisos establecidos en el presente documento, comprometiéndonos a cumplirlos en beneficio del proceso educativo del estudiante.
          </p>
          <p className="text-[9px] text-slate-500 mb-4 text-center">
            Anexo 7 · {estudianteNombre} · RUN {formatearRut(estudianteRut)} · {cursoTexto} · Año escolar {anio}
          </p>

          <div className="grid grid-cols-2 gap-x-12 gap-y-8 text-center text-[10px] px-6">
            <div>
              <div className="border-b border-slate-800 h-10 mb-1" />
              <div className="font-bold text-slate-900">Firma Apoderado/a</div>
              <div className="text-[9px] text-slate-600">
                Nombre: {apoderadoNombre || '________________________________'}
              </div>
              <div className="text-[9px] text-slate-600">
                RUN: {apoderadoRut ? formatearRut(apoderadoRut) : '____________________'}
              </div>
            </div>

            <div>
              <div className="border-b border-slate-800 h-10 mb-1" />
              <div className="font-bold text-slate-900">Firma Profesor/a Jefe</div>
              <div className="text-[9px] text-slate-600">
                Nombre: {creadorNombre}
              </div>
            </div>

            <div className="col-span-2 w-1/2 justify-self-center">
              <div className="border-b border-slate-800 h-10 mb-1" />
              <div className="font-bold text-slate-900">Firma Representante del Establecimiento</div>
              <div className="text-[9px] text-slate-600">
                Nombre: ________________________________
              </div>
              <div className="text-[9px] text-slate-600">Cargo: ____________________</div>
            </div>
          </div>

          <div className="mt-6 text-[10px] text-slate-700 font-medium">
            Lugar y fecha:{' '}
            <span className="border-b border-slate-400 px-4">
              {colegioNombre}, {formatearFecha(new Date())}
            </span>
          </div>
        </section>

        {/* ─────────── Pie de Página ─────────── */}
        {/* En el PDF este texto va en el pie de cada hoja (lo pone Chrome); aquí solo se ve en pantalla. */}
        <footer className="print:hidden mt-6 pt-2 border-t border-slate-300 text-[8.5px] text-slate-500 flex justify-between italic">
          <span>
            {colegioNombre} · Este documento es de carácter oficial y debe ser archivado en la carpeta del estudiante según Decreto N° 67/2018.
          </span>
          {/* En el PDF el número de página real lo pone Chrome al pie de cada hoja. */}
          <span className="print:hidden">Página 1 de 1</span>
        </footer>
      </div>
      </div>
    </div>
  );
}
