'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Clock,
  Film,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';

import {
  Alerta,
  Badge,
  Button,
  Card,
  CardContent,
  EstadoVacio,
  Input,
  Label,
  Textarea,
} from '@/components/ui';
import { fechaHoyChile, formatearFecha } from '@/lib/utils';
import { eliminarTutorial } from './actions';

export interface TutorialItem {
  id: string;
  titulo: string;
  descripcion: string;
  fecha: string;
  duracion: string;
  tamano: number;
  nombreArchivo: string;
}

const MAX_MB = 200;
const MAX_BYTES = MAX_MB * 1024 * 1024;

function formatearDuracionSegundos(segundos: number): string {
  if (!Number.isFinite(segundos) || segundos <= 0) return '';
  const total = Math.round(segundos);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatearTamano(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function GestorTutoriales({
  tutoriales,
  esSuperadmin,
}: {
  tutoriales: TutorialItem[];
  esSuperadmin: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const [mostrarForm, setMostrarForm] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState(() => fechaHoyChile());
  const [duracion, setDuracion] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [exitoForm, setExitoForm] = useState<string | null>(null);

  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [pendienteEliminar, iniciarEliminar] = useTransition();

  function alElegirVideo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setErrorForm(null);
    setExitoForm(null);
    setArchivo(file);

    if (!file) return;
    if (file.size > MAX_BYTES) {
      setErrorForm(`El video "${file.name}" pesa ${formatearTamano(file.size)} y supera el máximo de ${MAX_MB} MB.`);
      return;
    }

    // Detectar duración automáticamente leyendo los metadatos del video en el navegador.
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const fmt = formatearDuracionSegundos(video.duration);
      if (fmt) setDuracion(fmt);
      URL.revokeObjectURL(url);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
    };
    video.src = url;
  }

  async function alSubir(e: React.FormEvent) {
    e.preventDefault();
    setErrorForm(null);
    setExitoForm(null);

    if (!archivo) {
      setErrorForm('Seleccione un archivo de video.');
      return;
    }
    if (archivo.size > MAX_BYTES) {
      setErrorForm(`El video supera el máximo permitido de ${MAX_MB} MB.`);
      return;
    }

    const fd = new FormData();
    fd.set('titulo', titulo);
    fd.set('descripcion', descripcion);
    fd.set('fecha', fecha);
    fd.set('duracion', duracion);
    fd.set('video', archivo);

    setSubiendo(true);
    try {
      const res = await fetch('/api/tutoriales', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorForm(data.error ?? 'No se pudo subir el video.');
        return;
      }

      setTitulo('');
      setDescripcion('');
      setFecha(fechaHoyChile());
      setDuracion('');
      setArchivo(null);
      formRef.current?.reset();
      setMostrarForm(false);
      setExitoForm('Tutorial subido correctamente.');
      router.refresh();
    } catch {
      setErrorForm('Error de conexión al subir el video.');
    } finally {
      setSubiendo(false);
    }
  }

  function alEliminar(t: TutorialItem) {
    if (!confirm(`¿Eliminar el tutorial "${t.titulo}"? Se borrará el video del servidor.`)) return;
    setEliminandoId(t.id);
    setErrorForm(null);
    setExitoForm(null);
    iniciarEliminar(async () => {
      const res = await eliminarTutorial(t.id);
      setEliminandoId(null);
      if (res.error) {
        setErrorForm(res.error);
        return;
      }
      setExitoForm(res.exito ?? 'Tutorial eliminado.');
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {exitoForm && <Alerta tipo="exito">{exitoForm}</Alerta>}
      {errorForm && !mostrarForm && <Alerta tipo="error">{errorForm}</Alerta>}

      {/* ─────────── Sección exclusiva de Superadministrador ─────────── */}
      {esSuperadmin && (
        <Card>
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Administración de tutoriales</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sección exclusiva de Superadministrador para subir nuevos videos al servidor.
              </p>
            </div>
            <Button
              type="button"
              variante={mostrarForm ? 'contorno' : 'primario'}
              tamano="sm"
              onClick={() => {
                setMostrarForm((v) => !v);
                setErrorForm(null);
              }}
            >
              <Plus className="w-4 h-4" />
              {mostrarForm ? 'Cerrar formulario' : 'Subir tutorial'}
            </Button>
          </div>

          {mostrarForm && (
            <CardContent>
              <form ref={formRef} onSubmit={alSubir} className="space-y-4">
                {errorForm && <Alerta tipo="error">{errorForm}</Alerta>}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <Label htmlFor="video" requerido>
                      Archivo de video (MP4, WebM, OGV o MOV · máx. {MAX_MB} MB)
                    </Label>
                    <input
                      id="video"
                      type="file"
                      accept="video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.webm,.ogv,.mov,.m4v"
                      onChange={alElegirVideo}
                      disabled={subiendo}
                      required
                      className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-blue-800 hover:file:bg-blue-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Label htmlFor="titulo" requerido>
                      Título del tutorial
                    </Label>
                    <Input
                      id="titulo"
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ej: Cómo crear una pauta de acompañamiento"
                      maxLength={180}
                      disabled={subiendo}
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="fecha" requerido>
                      Fecha
                    </Label>
                    <Input
                      id="fecha"
                      type="date"
                      value={fecha}
                      onChange={(e) => setFecha(e.target.value)}
                      disabled={subiendo}
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="duracion" requerido>
                      Duración del video
                    </Label>
                    <Input
                      id="duracion"
                      value={duracion}
                      onChange={(e) => setDuracion(e.target.value)}
                      placeholder="Ej: 04:35"
                      maxLength={30}
                      disabled={subiendo}
                      required
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Se calcula automáticamente al elegir el video (puedes editarlo).
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <Label htmlFor="descripcion" requerido>
                      Descripción
                    </Label>
                    <Textarea
                      id="descripcion"
                      value={descripcion}
                      onChange={(e) => setDescripcion(e.target.value)}
                      placeholder="Explica brevemente qué aprenderán en este video..."
                      rows={3}
                      disabled={subiendo}
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variante="contorno"
                    onClick={() => setMostrarForm(false)}
                    disabled={subiendo}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={subiendo}>
                    {subiendo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Subiendo al servidor...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        Publicar tutorial
                      </>
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          )}
        </Card>
      )}

      {/* ─────────── Listado de videos para todos los roles ─────────── */}
      {tutoriales.length === 0 ? (
        <Card>
          <EstadoVacio
            icono={<Film className="w-10 h-10" />}
            titulo="Aún no hay tutoriales disponibles"
            descripcion={
              esSuperadmin
                ? 'Sube el primer video tutorial desde el botón "Subir tutorial".'
                : 'Cuando el equipo de plataforma publique videos tutoriales, aparecerán aquí.'
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {tutoriales.map((t) => (
            <Card key={t.id} className="overflow-hidden flex flex-col">
              <div className="bg-slate-950 aspect-video">
                <video
                  controls
                  preload="metadata"
                  className="w-full h-full object-contain"
                  src={`/api/tutoriales/${t.id}/video`}
                >
                  Tu navegador no soporta la reproducción de video.
                </video>
              </div>
              <CardContent className="flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-slate-900 leading-snug">{t.titulo}</h3>
                    <Badge className="bg-slate-100 text-slate-700 shrink-0">
                      <Clock className="w-3 h-3 mr-1" />
                      {t.duracion}
                    </Badge>
                  </div>
                  <p className="text-sm text-slate-600 mt-2 whitespace-pre-line leading-relaxed">
                    {t.descripcion}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatearFecha(t.fecha)}
                    </span>
                    <span>{formatearTamano(t.tamano)}</span>
                  </div>
                  {esSuperadmin && (
                    <Button
                      type="button"
                      variante="fantasma"
                      tamano="sm"
                      onClick={() => alEliminar(t)}
                      disabled={pendienteEliminar && eliminandoId === t.id}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      {pendienteEliminar && eliminandoId === t.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      Eliminar
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
