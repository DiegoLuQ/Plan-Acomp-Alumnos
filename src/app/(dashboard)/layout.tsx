import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { MarcoPanel } from '@/components/layout/marco-panel';
import { COOKIE_SIDEBAR } from '@/components/layout/preferencias';
import { exigirSesion, getPeriodoActivo, getPeriodos } from '@/lib/session';
import { prisma } from '@/lib/prisma';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const sesion = await exigirSesion();

  // El rol APODERADO ya no entra a la plataforma; el middleware ya lo saca, esto
  // es la segunda barrera por si se accede sin pasar por él.
  if (sesion.rol === 'APODERADO') redirect('/login');

  const [colegio, colegios, periodos, periodoActivo] = await Promise.all([
    prisma.colegio.findUnique({
      where: { id: sesion.colegioId },
      select: { nombre: true },
    }),
    // Establecimientos a los que esta persona puede entrar, para el selector
    // del encabezado. Usa el cliente base a propósito: es una lectura que cruza
    // tenants, acotada a la persona de la sesión y sin exponer nada del otro
    // colegio más allá de su nombre.
    //
    // Un SUPERADMIN ve todos los establecimientos activos, tenga membresía o
    // no: es exactamente el poder que define ese rol.
    sesion.esSuperadmin
      ? prisma.colegio.findMany({
          where: { activo: true },
          select: { id: true, nombre: true },
          orderBy: { nombre: 'asc' },
        })
      : prisma.usuario
          .findMany({
            where: {
              personaId: sesion.personaId,
              deletedAt: null,
              // INACTIVO y SUSPENDIDO son decisiones deliberadas del admin de
              // ese colegio, así que esas membresías no se ofrecen.
              estado: { in: ['ACTIVO', 'BLOQUEADO'] },
              rol: { not: 'APODERADO' },
              colegio: { activo: true },
            },
            select: { colegio: { select: { id: true, nombre: true } } },
            orderBy: { colegio: { nombre: 'asc' } },
          })
          .then((ms) => ms.map((m) => m.colegio)),
    getPeriodos(),
    getPeriodoActivo(),
  ]);

  return (
    <MarcoPanel
      permisos={sesion.permisos}
      // Se lee en el servidor para que la página llegue ya con el ancho correcto, sin saltos.
      colapsadoInicial={cookies().get(COOKIE_SIDEBAR)?.value === '1'}
      topbar={{
        nombre: sesion.nombre,
        rol: sesion.rol,
        colegioActivoId: sesion.colegioId,
        nombreColegio: colegio?.nombre ?? 'Establecimiento',
        colegios,
        periodos: periodos.map((p) => ({ id: p.id, anio: p.anio, cerrado: p.cerrado })),
        periodoActivoId: periodoActivo?.id,
      }}
    >
      {children}
    </MarcoPanel>
  );
}
