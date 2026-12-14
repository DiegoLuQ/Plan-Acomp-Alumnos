import { Building2 } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Button, Card } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { BotonEditarColegio, FormColegio } from './form-colegio';
import { alternarActivoColegio } from './actions';

export const metadata = { title: 'Establecimientos · Plataforma' };

/**
 * Listado de todos los establecimientos de la plataforma.
 *
 * Es una de las poquísimas lecturas que cruzan el límite de tenant, por eso usa
 * el cliente base. El permiso `colegio.crear` (solo SUPERADMIN) es la barrera.
 */
export default async function ColegiosPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'colegio.crear');

  const colegios = await prisma.colegio.findMany({
    orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
    select: {
      id: true,
      nombre: true,
      rbd: true,
      logoUrl: true,
      activo: true,
      consultaPublicaActiva: true,
      _count: { select: { usuarios: true, estudiantes: true, pautas: true } },
      periodos: {
        where: { activo: true },
        select: { anio: true },
        take: 1,
      },
    },
  });

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo="Establecimientos"
        descripcion="Todos los colegios de la plataforma. Para trabajar dentro de uno, cámbiese a él desde el selector del encabezado."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Establecimiento</th>
                  <th className="px-5 py-3">Año activo</th>
                  <th className="px-5 py-3 text-right">Usuarios</th>
                  <th className="px-5 py-3 text-right">Estudiantes</th>
                  <th className="px-5 py-3 text-right">Pautas</th>
                  <th className="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {colegios.map((c) => {
                  const esActual = c.id === sesion.colegioId;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="flex items-start gap-3">
                          {c.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.logoUrl} alt="" className="h-9 w-9 object-contain shrink-0" />
                          ) : (
                            <div className="h-9 w-9 shrink-0 rounded bg-slate-100 flex items-center justify-center">
                              <Building2 className="w-4 h-4 text-slate-300" />
                            </div>
                          )}
                          <div>
                            <div className="text-slate-900 font-medium">
                              {c.nombre}
                              {esActual && (
                                <span className="text-xs text-slate-400 ml-1.5 font-normal">
                                  (trabajando aquí)
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">RBD {c.rbd}</div>
                            <div className="flex gap-1.5 mt-1">
                              {!c.activo && (
                                <Badge className="bg-slate-100 text-slate-600 ring-slate-500/20">
                                  Inactivo
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-600 tabular-nums">
                        {c.periodos[0]?.anio ?? (
                          <span className="text-amber-700 text-xs">Sin año activo</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                        {c._count.usuarios}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                        {c._count.estudiantes}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                        {c._count.pautas}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end items-center gap-1">
                          <BotonEditarColegio
                            colegio={{ id: c.id, nombre: c.nombre, rbd: c.rbd, logoUrl: c.logoUrl }}
                          />
                          {!esActual && (
                            <form
                              action={async () => {
                                'use server';
                                await alternarActivoColegio(c.id);
                              }}
                            >
                              <Button type="submit" variante="fantasma" tamano="sm">
                                {c.activo ? 'Desactivar' : 'Activar'}
                              </Button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="h-fit">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-400" />
              <h2 className="font-semibold text-slate-900">Nuevo establecimiento</h2>
            </div>
            <div className="p-5">
              <FormColegio anioSugerido={new Date().getFullYear()} />
            </div>
          </Card>

          <Card>
            <div className="p-5 text-xs text-slate-500 leading-relaxed">
              <p className="font-medium text-slate-700 mb-1.5">Después de crearlo</p>
              <p>
                Cámbiese al establecimiento nuevo desde el encabezado y cree ahí sus cursos,
                usuarios y estudiantes. Cada colegio ve solo sus propios datos: el aislamiento
                no depende del rol, sino del establecimiento activo.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </Contenedor>
  );
}
