import * as React from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─────────────────────────────── Button ───────────────────────────────

type Variante = 'primario' | 'secundario' | 'contorno' | 'fantasma' | 'peligro';
type Tamano = 'sm' | 'md' | 'lg';

const VARIANTES: Record<Variante, string> = {
  primario: 'bg-blue-800 text-white hover:bg-blue-900 focus-visible:ring-blue-800',
  secundario: 'bg-slate-100 text-slate-900 hover:bg-slate-200 focus-visible:ring-slate-400',
  contorno: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:ring-slate-400',
  fantasma: 'text-slate-700 hover:bg-slate-100 focus-visible:ring-slate-400',
  peligro: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600',
};

const TAMANOS: Record<Tamano, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-6 text-sm',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamano?: Tamano;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variante = 'primario', tamano = 'md', ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANTES[variante],
        TAMANOS[tamano],
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

// ─────────────────────────────── Input ───────────────────────────────

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm',
        'placeholder:text-slate-400',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:border-blue-800',
        'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

// ────────────────────────────── Textarea ──────────────────────────────

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'flex min-h-[80px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm',
      'placeholder:text-slate-400',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:border-blue-800',
      'disabled:cursor-not-allowed disabled:bg-slate-50',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

// ─────────────────────────────── Select ───────────────────────────────

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:border-blue-800',
      'disabled:cursor-not-allowed disabled:bg-slate-50',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';

// ────────────────────────────── Checkbox ──────────────────────────────

export interface CheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  etiqueta: string;
  descripcion?: string;
}

/** Casilla con su etiqueta y una ayuda opcional debajo. */
export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, etiqueta, descripcion, id, ...props }, ref) => (
    <div className={cn('flex gap-2.5', className)}>
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-800 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 leading-tight">
          {etiqueta}
        </label>
        {descripcion && <p className="text-xs text-slate-500 mt-0.5">{descripcion}</p>}
      </div>
    </div>
  ),
);
Checkbox.displayName = 'Checkbox';

// ─────────────────────────────── Label ───────────────────────────────

export function Label({
  className,
  children,
  requerido,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { requerido?: boolean }) {
  return (
    <label className={cn('block text-sm font-medium text-slate-700 mb-1.5', className)} {...props}>
      {children}
      {requerido && <span className="text-red-600 ml-0.5">*</span>}
    </label>
  );
}

// ─────────────────────────────── Card ───────────────────────────────

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-lg border border-slate-200 bg-white shadow-sm', className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4 border-b border-slate-200', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('font-semibold text-slate-900', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 py-4', className)} {...props} />;
}

// ─────────────────────────────── Badge ───────────────────────────────

export function Badge({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset',
        'bg-slate-100 text-slate-700 ring-slate-600/20',
        className,
      )}
      {...props}
    />
  );
}

// ────────────────────────────── Mensajes ──────────────────────────────

// ─────────────────────────────── BarraAvance ───────────────────────────────

/**
 * Barra de porcentaje (0–100). Verde al 100%, azul en curso. `compacta` es la
 * versión para tablas: barra delgada con el número al lado.
 */
export function BarraAvance({
  porcentaje,
  compacta = false,
  className,
}: {
  porcentaje: number;
  compacta?: boolean;
  className?: string;
}) {
  const valor = Math.max(0, Math.min(100, Math.round(porcentaje)));
  const color = valor >= 100 ? 'bg-emerald-600' : 'bg-blue-700';
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        role="progressbar"
        aria-valuenow={valor}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cn('flex-1 bg-slate-100 rounded-full overflow-hidden', compacta ? 'h-1.5 min-w-[3rem]' : 'h-2')}
      >
        <div className={cn('h-full rounded-full', color)} style={{ width: `${valor}%` }} />
      </div>
      <span
        className={cn(
          'tabular-nums font-medium shrink-0',
          compacta ? 'text-xs text-slate-600 w-9 text-right' : 'text-sm text-slate-900',
        )}
      >
        {valor}%
      </span>
    </div>
  );
}

export function Alerta({
  tipo = 'info',
  children,
  className,
}: {
  tipo?: 'info' | 'exito' | 'error' | 'advertencia';
  children: React.ReactNode;
  className?: string;
}) {
  const estilos = {
    info: 'bg-blue-50 text-blue-900 border-blue-200',
    exito: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    error: 'bg-red-50 text-red-900 border-red-200',
    advertencia: 'bg-amber-50 text-amber-900 border-amber-200',
  };

  return (
    <div className={cn('rounded-md border px-4 py-3 text-sm', estilos[tipo], className)}>
      {children}
    </div>
  );
}

export function EstadoVacio({
  titulo,
  descripcion,
  icono,
  accion,
}: {
  titulo: string;
  descripcion?: string;
  icono?: React.ReactNode;
  accion?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      {icono && <div className="mb-3 text-slate-300">{icono}</div>}
      <h3 className="text-sm font-medium text-slate-900">{titulo}</h3>
      {descripcion && <p className="mt-1 text-sm text-slate-500 max-w-sm">{descripcion}</p>}
      {accion && <div className="mt-5">{accion}</div>}
    </div>
  );
}

// ─────────────────────────────── Modal ───────────────────────────────

/**
 * Diálogo modal controlado. Sin hooks a propósito: este archivo no es
 * 'use client', así que solo puede usarse desde componentes cliente.
 */
export function Modal({
  abierto,
  onCerrar,
  titulo,
  children,
  acciones,
  className,
  cerrarAlClicFuera = true,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: React.ReactNode;
  children: React.ReactNode;
  acciones?: React.ReactNode;
  className?: string;
  /** Si es `false`, un clic en el fondo no cierra el modal (útil en formularios). */
  cerrarAlClicFuera?: boolean;
}) {
  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50"
      onClick={cerrarAlClicFuera ? onCerrar : undefined}
      onKeyDown={(e) => e.key === 'Escape' && onCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-lg bg-white shadow-xl',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <h2 className="font-semibold text-slate-900">{titulo}</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            title="Cerrar"
            className="-mr-1.5 -mt-0.5 p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-4 sm:px-5 py-4 text-sm text-slate-700 space-y-3">{children}</div>
        {acciones && (
          <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 flex flex-wrap justify-end gap-2">
            {acciones}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────── Paginacion ───────────────────────────────

/**
 * Paginación por enlaces (sirve en Server Components: cada página es una URL).
 * `hrefPagina` arma la URL de la página n conservando el resto de los filtros.
 */
export function Paginacion({
  pagina,
  totalPaginas,
  total,
  porPagina,
  hrefPagina,
  className,
}: {
  pagina: number;
  totalPaginas: number;
  total: number;
  porPagina: number;
  hrefPagina: (n: number) => string;
  className?: string;
}) {
  if (total === 0) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);

  // Ventana corta: primera, última y dos alrededor de la actual.
  const numeros = Array.from({ length: totalPaginas }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === totalPaginas || Math.abs(n - pagina) <= 1,
  );

  const base =
    'inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded text-xs tabular-nums transition-colors';

  return (
    <nav
      aria-label="Paginación"
      className={cn(
        'flex flex-col sm:flex-row items-center justify-between gap-2 px-5 py-3 border-t border-slate-100',
        className,
      )}
    >
      <span className="text-xs text-slate-500 tabular-nums">
        {desde}–{hasta} de {total}
      </span>
      {totalPaginas > 1 && (
        <div className="flex items-center gap-1">
          {pagina > 1 ? (
            <Link href={hrefPagina(pagina - 1)} className={cn(base, 'text-slate-600 hover:bg-slate-100')} scroll={false}>
              ‹ Anterior
            </Link>
          ) : (
            <span className={cn(base, 'text-slate-300')}>‹ Anterior</span>
          )}
          {numeros.map((n, i) => (
            <React.Fragment key={n}>
              {i > 0 && n - numeros[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
              {n === pagina ? (
                <span aria-current="page" className={cn(base, 'bg-blue-800 text-white font-medium')}>
                  {n}
                </span>
              ) : (
                <Link href={hrefPagina(n)} className={cn(base, 'text-slate-600 hover:bg-slate-100')} scroll={false}>
                  {n}
                </Link>
              )}
            </React.Fragment>
          ))}
          {pagina < totalPaginas ? (
            <Link href={hrefPagina(pagina + 1)} className={cn(base, 'text-slate-600 hover:bg-slate-100')} scroll={false}>
              Siguiente ›
            </Link>
          ) : (
            <span className={cn(base, 'text-slate-300')}>Siguiente ›</span>
          )}
        </div>
      )}
    </nav>
  );
}
