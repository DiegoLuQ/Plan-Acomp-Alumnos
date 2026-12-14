import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  EstadoEstrategia,
  EstadoPauta,
  EstadoUsuario,
  EstadoEstudiante,
  ResultadoAcademico,
  Temporalidad,
} from '@prisma/client';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ZONA_HORARIA_CHILE = 'America/Santiago';

/** Devuelve la fecha actual en Chile en formato YYYY-MM-DD (para inputs de tipo date). */
export function fechaHoyChile(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA_CHILE }).format(new Date());
}

export function formatearFecha(fecha: Date | string | null | undefined): string {
  if (!fecha) return '—';

  // Si es un string en formato YYYY-MM-DD (solo fecha), evitar desfase de zona horaria
  if (typeof fecha === 'string') {
    const match = fecha.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match && (!fecha.includes('T') || fecha.endsWith('T00:00:00.000Z') || fecha.endsWith('T00:00:00Z'))) {
      const [, anio, mes, dia] = match;
      return `${dia}-${mes}-${anio}`;
    }
  }

  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '—';

  // Si las horas, minutos, segundos y ms en UTC son exactamente 0, proviene de un campo tipo DATE
  // que Prisma mapea a Date a medianoche UTC. Mostramos sus componentes UTC para no restar un día en Chile.
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) {
    const dia = String(d.getUTCDate()).padStart(2, '0');
    const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
    const anio = d.getUTCFullYear();
    return `${dia}-${mes}-${anio}`;
  }

  return d.toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: ZONA_HORARIA_CHILE,
  });
}

export function formatearFechaHora(fecha: Date | string | null | undefined): string {
  if (!fecha) return '—';
  const d = typeof fecha === 'string' ? new Date(fecha) : fecha;
  if (isNaN(d.getTime())) return '—';

  // Si proviene de un registro sin hora real (medianoche UTC pura)
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) {
    const dia = String(d.getUTCDate()).padStart(2, '0');
    const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
    const anio = d.getUTCFullYear();
    return `${dia}-${mes}-${anio}`;
  }

  return d.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZONA_HORARIA_CHILE,
  });
}

// ─────────────────────────── Etiquetas de enums ───────────────────────────

export const ETIQUETA_ESTADO_PAUTA: Record<EstadoPauta, string> = {
  BORRADOR: 'Borrador',
  EN_PROCESO: 'En proceso',
  ELABORADA: 'Elaborada',
  FINALIZADA: 'Finalizada',
  ARCHIVADA: 'Archivada',
};

export const COLOR_ESTADO_PAUTA: Record<EstadoPauta, string> = {
  BORRADOR: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  EN_PROCESO: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  ELABORADA: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  FINALIZADA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  ARCHIVADA: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

export const ETIQUETA_ESTADO_ESTRATEGIA: Record<EstadoEstrategia, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROCESO: 'En proceso',
  CUMPLIDA: 'Cumplida',
  NO_CUMPLIDA: 'No cumplida',
  DESCARTADA: 'Descartada',
};

export const COLOR_ESTADO_ESTRATEGIA: Record<EstadoEstrategia, string> = {
  PENDIENTE: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  EN_PROCESO: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  CUMPLIDA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  NO_CUMPLIDA: 'bg-red-50 text-red-800 ring-red-600/20',
  DESCARTADA: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
};

export const ETIQUETA_ESTADO_USUARIO: Record<EstadoUsuario, string> = {
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
  SUSPENDIDO: 'Suspendido',
  BLOQUEADO: 'Bloqueado',
};

export const ETIQUETA_ESTADO_ESTUDIANTE: Record<EstadoEstudiante, string> = {
  ACTIVO: 'Activo',
  RETIRADO: 'Retirado',
  TRASLADADO: 'Trasladado',
  EGRESADO: 'Egresado',
  SUSPENDIDO: 'Suspendido',
};

export const ETIQUETA_RESULTADO: Record<ResultadoAcademico, string> = {
  PENDIENTE: 'Pendiente',
  PROMOVIDO: 'Promovido',
  PROMOVIDO_CON_CONDICIONES: 'Promovido con condiciones',
  REPITE: 'Repite',
  RETIRADO: 'Retirado',
  EGRESADO: 'Egresado',
};

export const COLOR_RESULTADO: Record<ResultadoAcademico, string> = {
  PENDIENTE: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  PROMOVIDO: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  PROMOVIDO_CON_CONDICIONES: 'bg-teal-50 text-teal-800 ring-teal-600/20',
  REPITE: 'bg-red-50 text-red-800 ring-red-600/20',
  RETIRADO: 'bg-zinc-100 text-zinc-600 ring-zinc-500/20',
  EGRESADO: 'bg-violet-50 text-violet-800 ring-violet-600/20',
};

export const ETIQUETA_TEMPORALIDAD: Record<Temporalidad, string> = {
  SEMANAL: 'Semanal',
  QUINCENAL: 'Quincenal',
  MENSUAL: 'Mensual',
  BIMENSUAL: 'Bimensual',
  CADA_45_DIAS: 'Cada 45 días',
  SEMESTRAL: 'Semestral',
  ANUAL: 'Anual',
  OTRO: 'Otro',
};

/** Colores de cada dimensión, usados en botones, badges y bordes. */
export const ESTILO_DIMENSION: Record<
  string,
  { boton: string; botonActivo: string; badge: string; borde: string; texto: string }
> = {
  blue: {
    boton: 'border-blue-200 bg-blue-50/50 hover:bg-blue-50 hover:border-blue-300',
    botonActivo: 'border-blue-500 bg-blue-50 ring-2 ring-blue-500/20',
    badge: 'bg-blue-50 text-blue-800 ring-blue-600/20',
    borde: 'border-l-blue-500',
    texto: 'text-blue-700',
  },
  amber: {
    boton: 'border-amber-200 bg-amber-50/50 hover:bg-amber-50 hover:border-amber-300',
    botonActivo: 'border-amber-500 bg-amber-50 ring-2 ring-amber-500/20',
    badge: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    borde: 'border-l-amber-500',
    texto: 'text-amber-700',
  },
  indigo: {
    boton: 'border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50 hover:border-indigo-300',
    botonActivo: 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20',
    badge: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20',
    borde: 'border-l-indigo-500',
    texto: 'text-indigo-700',
  },
};

export function estiloDimension(color: string) {
  return ESTILO_DIMENSION[color] ?? ESTILO_DIMENSION.blue;
}
