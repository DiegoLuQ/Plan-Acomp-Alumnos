'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpenCheck,
  Building2,
  CalendarRange,
  ClipboardList,
  FileCheck,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings,
  ShieldCheck,
  School,
  Trash2,
  Users,
  UserCog,
  Video,
  Workflow,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import type { Permiso } from '@/lib/permisos';

interface Item {
  href: string;
  etiqueta: string;
  icono: React.ComponentType<{ className?: string }>;
  /** Sin permiso declarado, el ítem lo ve cualquier rol con acceso al panel. */
  permiso?: Permiso;
  exacto?: boolean;
}

interface Seccion {
  /** Sin título, la sección se dibuja sin encabezado (la primera). */
  titulo?: string;
  items: Item[];
}

/**
 * Estructura del menú. Cada ítem declara el permiso que lo habilita y el
 * sidebar filtra contra los permisos de la sesión; una sección desaparece
 * cuando ninguno de sus ítems queda visible.
 *
 * Esto es solo la mitad visual: cada página vuelve a exigir su permiso en el
 * servidor. Ocultar un enlace no es autorización.
 */
const SECCIONES: Seccion[] = [
  {
    items: [
      { href: '/', etiqueta: 'Inicio', icono: LayoutDashboard, exacto: true },
      { href: '/pautas', etiqueta: 'Pautas', icono: ClipboardList },
      // Sin permiso: todos ven el seguimiento; el alcance lo decide la página según el rol.
      { href: '/seguimiento', etiqueta: 'Seguimiento', icono: Activity },
      { href: '/estudiantes', etiqueta: 'Estudiantes', icono: GraduationCap },
      // Sin permiso: el flujograma es informativo y lo ven todos los roles del panel.
      { href: '/flujograma', etiqueta: 'Flujograma', icono: Workflow },
      // Sin permiso: todos los roles pueden ver los videos tutoriales.
      { href: '/tutoriales', etiqueta: 'Tutoriales', icono: Video },
    ],
  },
  {
    titulo: 'Administración',
    items: [
      { href: '/admin/usuarios', etiqueta: 'Usuarios', icono: UserCog, permiso: 'usuario.gestionar' },
      { href: '/admin/roles', etiqueta: 'Roles y permisos', icono: ShieldCheck, permiso: 'roles.gestionar' },
      { href: '/admin/apoderados', etiqueta: 'Apoderados', icono: Users, permiso: 'apoderado.gestionar' },
      { href: '/admin/cursos', etiqueta: 'Cursos', icono: School, permiso: 'curso.gestionar' },
      { href: '/admin/periodos', etiqueta: 'Años escolares', icono: CalendarRange, permiso: 'periodo.gestionar' },
      { href: '/admin/estrategias', etiqueta: 'Estrategias', icono: ListChecks, permiso: 'catalogo.gestionar' },
      { href: '/admin/compromisos', etiqueta: 'Plantilla Anexo 7', icono: FileCheck, permiso: 'colegio.configurar' },
      { href: '/admin/promocion', etiqueta: 'Promoción de año', icono: ArrowUpRight, permiso: 'promocion.ejecutar' },
      { href: '/admin/establecimiento', etiqueta: 'Establecimiento', icono: Settings, permiso: 'colegio.configurar' },
      { href: '/admin/auditoria', etiqueta: 'Auditoría', icono: ScrollText, permiso: 'auditoria.ver' },
    ],
  },
  {
    titulo: 'Plataforma',
    items: [
      {
        href: '/plataforma/colegios',
        etiqueta: 'Establecimientos',
        icono: Building2,
        permiso: 'colegio.crear',
      },
      {
        href: '/plataforma/pautas-eliminadas',
        etiqueta: 'Pautas eliminadas',
        icono: Trash2,
        permiso: 'plataforma.gestionar',
      },
    ],
  },
];

export function Sidebar({
  permisos,
  abierto = false,
  onCerrar,
  colapsado = false,
  onAlternarColapso,
}: {
  permisos: Permiso[];
  /** Solo bajo `lg`: el cajón móvil está desplegado. */
  abierto?: boolean;
  onCerrar?: () => void;
  /** Solo desde `lg`: franja de íconos. El cajón móvil siempre va completo. */
  colapsado?: boolean;
  onAlternarColapso?: () => void;
}) {
  /** Oculta textos solo en escritorio y solo si está colapsado. */
  const soloExpandido = colapsado ? 'lg:hidden' : '';
  const pathname = usePathname();

  // Al navegar (o al pasar a escritorio) el cajón se cierra solo.
  useEffect(() => {
    onCerrar?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Con el cajón abierto: Escape lo cierra.
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar?.();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [abierto, onCerrar]);

  const visible = (item: Item) => !item.permiso || permisos.includes(item.permiso);

  const esActivo = (item: Item) =>
    item.exacto
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const renderItem = (item: Item) => {
    const Icono = item.icono;
    const activo = esActivo(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        // Colapsado, el nombre aparece al pasar el mouse.
        title={colapsado ? item.etiqueta : undefined}
        aria-label={item.etiqueta}
        className={cn(
          'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
          colapsado && 'lg:justify-center lg:px-0',
          activo
            ? 'bg-blue-800 text-white'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
        )}
      >
        <Icono className="w-4 h-4 shrink-0" />
        <span className={cn('truncate', soloExpandido)}>{item.etiqueta}</span>
      </Link>
    );
  };

  const secciones = SECCIONES.map((s) => ({ ...s, items: s.items.filter(visible) })).filter(
    (s) => s.items.length > 0,
  );

  return (
    <>
      {/* Fondo del cajón móvil */}
      <div
        aria-hidden="true"
        onClick={onCerrar}
        className={cn(
          'no-print fixed inset-0 z-40 bg-slate-900/50 transition-opacity lg:hidden',
          abierto ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
      />

    <aside
      id="menu-principal"
      className={cn(
        'w-64 shrink-0 border-r border-slate-200 bg-white flex flex-col lg:transition-[width] lg:duration-200',
        colapsado ? 'lg:w-16' : 'lg:w-60',
        // Bajo `lg` es un cajón fijo que entra desde la izquierda.
        'fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:static lg:z-auto lg:translate-x-0',
        abierto ? 'translate-x-0 shadow-xl' : '-translate-x-full',
      )}
    >
      <div
        className={cn(
          'h-16 flex items-center gap-2.5 px-5 border-b border-slate-200',
          colapsado && 'lg:justify-center lg:px-0',
        )}
      >
        <div className="w-8 h-8 rounded-lg bg-blue-800 flex items-center justify-center shrink-0">
          <BookOpenCheck className="w-4 h-4 text-white" />
        </div>
        <div className={cn('min-w-0 flex-1', soloExpandido)}>
          <div className="text-sm font-semibold text-slate-900 leading-tight">Pautas</div>
          <div className="text-[11px] text-slate-500 leading-tight">Decreto 67/2018</div>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          aria-label="Cerrar menú"
          className="lg:hidden -mr-2 p-2 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-1', colapsado && 'lg:px-2')}>
        {secciones.map((seccion) => (
          <div key={seccion.titulo ?? 'principal'} className={seccion.titulo ? 'pt-5' : ''}>
            {seccion.titulo && (
              <>
                <div className={cn('pb-1.5 px-3', soloExpandido)}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {seccion.titulo}
                  </span>
                </div>
                {/* Colapsado, el título de la sección se reemplaza por una línea divisoria. */}
                {colapsado && <div className="hidden lg:block mx-2 mb-3 border-t border-slate-200" />}
              </>
            )}
            <div className="space-y-1">{seccion.items.map(renderItem)}</div>
          </div>
        ))}
      </nav>

      {/* Colapsar / expandir: solo en escritorio (en móvil el menú ya es un cajón). */}
      <div className="hidden lg:block border-t border-slate-200 p-2">
        <button
          type="button"
          onClick={onAlternarColapso}
          aria-expanded={!colapsado}
          aria-controls="menu-principal"
          title={colapsado ? 'Expandir menú' : 'Colapsar menú'}
          className={cn(
            'w-full flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors',
            colapsado && 'justify-center px-0',
          )}
        >
          {colapsado ? (
            <PanelLeftOpen className="w-4 h-4 shrink-0" />
          ) : (
            <>
              <PanelLeftClose className="w-4 h-4 shrink-0" />
              Colapsar menú
            </>
          )}
        </button>
      </div>
    </aside>
    </>
  );
}
