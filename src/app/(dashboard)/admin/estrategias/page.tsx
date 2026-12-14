import Link from 'next/link';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { cn } from '@/lib/utils';
import { GestorEstrategias, type DimensionGestor } from './gestor-estrategias';
import { GestorResponsables, type ResponsableGestor } from './gestor-responsables';

export const metadata = { title: 'Estrategias · Administración' };

type Vista = 'estrategias' | 'responsables';

export default async function EstrategiasPage({
  searchParams,
}: {
  searchParams: { vista?: string };
}) {
  const { sesion } = await getContexto();
  exigirEnPagina(sesion, 'catalogo.gestionar');

  const vista: Vista = searchParams.vista === 'responsables' ? 'responsables' : 'estrategias';

  return (
    <Contenedor className="max-w-5xl">
      <EncabezadoPagina
        titulo="Estrategias"
        descripcion="Catálogos que se ofrecen al diseñar una pauta. Lo oficial se puede ocultar para su establecimiento; lo propio se puede editar o eliminar."
      />

      <nav className="flex gap-1 border-b border-slate-200 mb-6">
        {(
          [
            ['estrategias', 'Estrategias'],
            ['responsables', 'Responsables'],
          ] as const
        ).map(([clave, etiqueta]) => (
          <Link
            key={clave}
            href={clave === 'estrategias' ? '/admin/estrategias' : '/admin/estrategias?vista=responsables'}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
              vista === clave
                ? 'border-blue-800 text-blue-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {etiqueta}
          </Link>
        ))}
      </nav>

      {vista === 'estrategias' ? (
        <GestorEstrategias dimensiones={await cargarEstrategias(sesion.colegioId)} />
      ) : (
        <GestorResponsables
          responsables={await cargarResponsables(sesion.colegioId)}
          // 🔒 Solo administración configura correos; el action lo vuelve a exigir.
          puedeEditarCorreo={sesion.rol === 'ADMIN' || sesion.rol === 'SUPERADMIN'}
        />
      )}
    </Contenedor>
  );
}

// EstrategiaBase y ResponsableCatalogo no están en MODELOS_TENANT (su colegioId
// es nullable): el filtro por colegio va a mano en ambas cargas.

async function cargarEstrategias(colegioId: string): Promise<DimensionGestor[]> {
  const dimensiones = await prisma.dimension.findMany({
    orderBy: { orden: 'asc' },
    include: {
      catalogo: {
        where: {
          OR: [{ colegioId: null, activo: true }, { colegioId }],
        },
        orderBy: [{ orden: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          titulo: true,
          activo: true,
          colegioId: true,
          ocultaEn: { where: { colegioId }, select: { colegioId: true } },
          // Solo los usos de este colegio: de una oficial no se informa lo que hacen otros.
          _count: { select: { usos: { where: { pauta: { colegioId } } } } },
        },
      },
    },
  });

  return dimensiones.map((d) => ({
    id: d.id,
    codigo: d.codigo,
    nombre: d.nombre,
    color: d.color,
    estrategias: d.catalogo.map((e) => ({
      id: e.id,
      titulo: e.titulo,
      oficial: e.colegioId === null,
      activa: e.activo,
      oculta: e.ocultaEn.length > 0,
      usos: e._count.usos,
    })),
  }));
}

async function cargarResponsables(colegioId: string): Promise<ResponsableGestor[]> {
  const responsables = await prisma.responsableCatalogo.findMany({
    where: { OR: [{ colegioId: null, activo: true }, { colegioId }] },
    orderBy: [{ orden: 'asc' }, { nombre: 'asc' }],
    select: {
      id: true,
      nombre: true,
      activo: true,
      colegioId: true,
      esProfesorJefe: true,
      ocultoEn: { where: { colegioId }, select: { colegioId: true } },
      contactos: { where: { colegioId }, select: { email: true } },
      _count: { select: { estrategias: { where: { estrategiaPauta: { pauta: { colegioId } } } } } },
    },
  });

  return responsables.map((r) => ({
    id: r.id,
    nombre: r.nombre,
    oficial: r.colegioId === null,
    activo: r.activo,
    oculto: r.ocultoEn.length > 0,
    usos: r._count.estrategias,
    esProfesorJefe: r.esProfesorJefe,
    email: r.contactos[0]?.email ?? null,
  }));
}
