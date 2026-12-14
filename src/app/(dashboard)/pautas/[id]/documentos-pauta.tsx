'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle, FileCheck2, FileText, Loader2, Lock, Trash2, Upload } from 'lucide-react';
import type { EstadoPauta, TipoDocumentoPauta } from '@prisma/client';

import { Alerta, Button, Card } from '@/components/ui';
import { formatearFecha } from '@/lib/utils';
import {
  CASILLEROS_DOCUMENTO,
  MAX_BYTES_DOCUMENTO,
  MAX_BYTES_SUBIDA_BRUTO,
  MAX_DOCUMENTOS_PAUTA,
  MAX_MB_DOCUMENTO,
  MAX_MB_SUBIDA_BRUTO,
} from '../permisos-pauta';
import { eliminarDocumentoPauta, type EstadoAccion } from './actions';

export interface DocumentoListado {
  id: string;
  tipo: TipoDocumentoPauta;
  nombreArchivo: string;
  tamano: number;
  createdAt: Date;
  subidoPor: string;
}

function formatearTamano(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Formulario de un casillero vacío: un solo PDF (se optimiza en servidor si supera 3 MB). */
function SubirCasillero({ pautaId, tipo }: { pautaId: string; tipo: TipoDocumentoPauta }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [avisoOptimizacion, setAvisoOptimizacion] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoAccion>({});
  const [subiendo, setSubiendo] = useState(false);

  function validar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setArchivo(file);
    setErrorLocal(null);
    setAvisoOptimizacion(null);
    setEstado({});
    if (!file) return;

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorLocal(`"${file.name}" no es un archivo PDF.`);
    } else if (file.size > MAX_BYTES_SUBIDA_BRUTO) {
      setErrorLocal(
        `"${file.name}" pesa ${formatearTamano(file.size)}. El máximo permitido antes de comprimir es ${MAX_MB_SUBIDA_BRUTO} MB.`,
      );
    } else if (file.size > MAX_BYTES_DOCUMENTO) {
      setAvisoOptimizacion(
        `Pesa ${formatearTamano(file.size)} (supera ${MAX_MB_DOCUMENTO} MB): se optimizará automáticamente al subir.`,
      );
    }
  }

  async function manejarEnvio(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo || errorLocal) return;

    const fd = new FormData();
    fd.set('tipo', tipo);
    fd.set('archivo', archivo);

    setSubiendo(true);
    setEstado({});
    try {
      const res = await fetch(`/api/pautas/${pautaId}/documentos`, {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEstado({ error: data.error ?? 'No se pudo subir el documento.' });
        return;
      }

      formRef.current?.reset();
      setArchivo(null);
      setAvisoOptimizacion(null);
      setEstado({ exito: data.exito ?? 'Documento subido.' });
      router.refresh();
    } catch {
      setEstado({ error: 'Error de conexión al subir el documento.' });
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={manejarEnvio} className="mt-2 space-y-2">
      <div className="flex flex-col gap-2">
        <label className="flex items-center justify-between gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50/70 px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors">
          <span className="truncate font-medium">
            {archivo ? archivo.name : 'Elegir archivo PDF...'}
          </span>
          {archivo && (
            <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
              {formatearTamano(archivo.size)}
            </span>
          )}
          <input
            type="file"
            name="archivo"
            accept="application/pdf,.pdf"
            onChange={validar}
            disabled={subiendo}
            className="sr-only"
          />
        </label>
        {archivo && (
          <Button
            type="submit"
            tamano="sm"
            className="w-full"
            disabled={subiendo || Boolean(errorLocal)}
          >
            {subiendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {subiendo ? 'Subiendo y optimizando...' : 'Subir documento'}
          </Button>
        )}
      </div>
      {avisoOptimizacion && !errorLocal && !estado.error && (
        <p className="text-[11px] text-blue-700">{avisoOptimizacion}</p>
      )}
      {errorLocal && <Alerta tipo="error">{errorLocal}</Alerta>}
      {estado.error && <Alerta tipo="error">{estado.error}</Alerta>}
      {estado.exito && <Alerta tipo="exito">{estado.exito}</Alerta>}
    </form>
  );
}

/**
 * Documentos firmados de la pauta, en tres casilleros: pauta firmada, carta de
 * compromiso firmada y cierre del plan. Con los tres (y todas las estrategias
 * cerradas) la pauta queda FINALIZADA. El cierre del plan solo se habilita
 * cuando no queda ninguna estrategia abierta.
 */
export function DocumentosPauta({
  pautaId,
  estado,
  documentos,
  puedeGestionar,
  estrategiasAbiertas,
}: {
  pautaId: string;
  estado: EstadoPauta;
  documentos: DocumentoListado[];
  puedeGestionar: boolean;
  /** Estrategias aún Pendientes o En proceso: bloquean el cierre del plan. */
  estrategiasAbiertas: number;
}) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [resultadoEliminar, setResultadoEliminar] = useState<EstadoAccion>({});
  const [eliminando, iniciarEliminar] = useTransition();

  const elaborada = estado === 'ELABORADA' || estado === 'FINALIZADA';

  function eliminar(id: string) {
    iniciarEliminar(async () => {
      setResultadoEliminar(await eliminarDocumentoPauta(id));
      setConfirmando(null);
    });
  }

  return (
    <Card>
      <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
        <FileCheck2 className="w-4 h-4 text-slate-400" />
        <h2 className="font-semibold text-slate-900">Documentos firmados</h2>
        <span className="ml-auto text-xs text-slate-500 tabular-nums">
          {documentos.length}/{MAX_DOCUMENTOS_PAUTA}
        </span>
      </div>

      <div className="p-5 space-y-4 text-sm">
        {!elaborada && (
          <Alerta tipo="advertencia">
            Primero guarde la{' '}
            <Link href={`/pautas/${pautaId}/compromiso`} className="font-medium underline">
              carta de compromiso
            </Link>
            : la pauta quedará <strong>Elaborada</strong>. Luego imprima la pauta y la carta, fírmelas y
            súbalas aquí en PDF.
          </Alerta>
        )}

        {elaborada && estado !== 'FINALIZADA' && (
          <p className="text-xs text-slate-600">
            La pauta queda <strong>finalizada</strong> al completar los tres documentos. Solo PDF, hasta{' '}
            {MAX_MB_DOCUMENTO} MB cada uno.
          </p>
        )}

        <ul className="space-y-3">
          {CASILLEROS_DOCUMENTO.map((c, i) => {
            const doc = documentos.find((d) => d.tipo === c.tipo);
            const bloqueadoCierre = c.tipo === 'CIERRE_PLAN' && estrategiasAbiertas > 0;

            return (
              <li key={c.tipo} className="rounded-md border border-slate-200 px-3 py-2.5">
                <div className="flex items-start gap-2">
                  {doc ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : bloqueadoCierre ? (
                    <Lock className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800">
                      {i + 1}. {c.etiqueta}
                    </p>

                    {doc ? (
                      <div className="mt-1 flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <a
                            href={`/api/pautas/${pautaId}/documentos/${doc.id}`}
                            target="_blank"
                            rel="noopener"
                            className="block truncate text-xs font-medium text-blue-700 hover:underline"
                            title={doc.nombreArchivo}
                          >
                            {doc.nombreArchivo}
                          </a>
                          <div className="text-xs text-slate-500">
                            {formatearTamano(doc.tamano)} · {formatearFecha(doc.createdAt)} · {doc.subidoPor}
                          </div>
                        </div>
                        {puedeGestionar &&
                          (confirmando === doc.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                type="button"
                                variante="peligro"
                                tamano="sm"
                                disabled={eliminando}
                                onClick={() => eliminar(doc.id)}
                              >
                                {eliminando ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Eliminar'}
                              </Button>
                              <Button type="button" variante="fantasma" tamano="sm" onClick={() => setConfirmando(null)}>
                                No
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmando(doc.id)}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                              title="Eliminar documento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ))}
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {bloqueadoCierre
                            ? `Se habilita cuando todas las estrategias estén finalizadas (faltan ${estrategiasAbiertas}).`
                            : c.descripcion}
                        </p>
                        {puedeGestionar && elaborada && !bloqueadoCierre && (
                          <SubirCasillero pautaId={pautaId} tipo={c.tipo} />
                        )}
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {confirmando && estado === 'FINALIZADA' && (
          <p className="text-xs text-amber-700">
            Al eliminar un documento la pauta deja de estar finalizada y vuelve a <strong>Elaborada</strong>.
          </p>
        )}

        {resultadoEliminar.error && <Alerta tipo="error">{resultadoEliminar.error}</Alerta>}
        {resultadoEliminar.exito && <Alerta tipo="exito">{resultadoEliminar.exito}</Alerta>}
      </div>
    </Card>
  );
}
