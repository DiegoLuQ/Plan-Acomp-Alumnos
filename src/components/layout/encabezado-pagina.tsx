import { cn } from '@/lib/utils';

export function EncabezadoPagina({
  titulo,
  descripcion,
  acciones,
  className,
}: {
  titulo: React.ReactNode;
  descripcion?: string;
  acciones?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 mb-5 sm:mb-6',
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="text-lg sm:text-xl font-semibold text-slate-900 break-words">{titulo}</h1>
        {descripcion && <p className="text-sm text-slate-500 mt-1">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{acciones}</div>}
    </div>
  );
}

export function Contenedor({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  // Con el sidebar colapsado se quita el ancho máximo (también el que pase la
  // página): el módulo usa todo el ancho disponible. Ver MarcoPanel.
  return (
    <div
      className={cn(
        'p-4 sm:p-6 max-w-7xl mx-auto',
        className,
        'group-data-[sidebar=colapsado]/panel:max-w-none',
      )}
    >
      {children}
    </div>
  );
}
