import { ScrollText } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Card, EstadoVacio, Input, Button, Select } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { formatearFechaHora } from '@/lib/utils';

export const metadata = { title: 'Auditoría · Administración' };

const COLOR_ACCION: Record<string, string> = {
  LOGIN: 'bg-slate-100 text-slate-700 ring-slate-600/20',
  LOGIN_FALLIDO: 'bg-red-50 text-red-800 ring-red-600/20',
  CREAR_PAUTA: 'bg-blue-50 text-blue-800 ring-blue-600/20',
  CAMBIAR_ESTADO_PAUTA: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  FINALIZAR_PAUTA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  ELIMINAR_PAUTA: 'bg-red-50 text-red-800 ring-red-600/20',
  RESTAURAR_PAUTA: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  PUBLICAR_PAUTA_PORTAL: 'bg-violet-50 text-violet-800 ring-violet-600/20',
  CONSULTA_PORTAL: 'bg-teal-50 text-teal-800 ring-teal-600/20',
  GENERAR_PIN: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  APLICAR_PROMOCION: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20',
};

export default async function AuditoriaPage({
  searchParams,
}: {
  searchParams: { accion?: string; pagina?: string };
}) {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'auditoria.ver');

  const pagina = Math.max(1, Number(searchParams.pagina) || 1);
  const porPagina = 50;

  const where = {
    colegioId: sesion.colegioId,
    ...(searchParams.accion ? { accion: searchParams.accion } : {}),
  };

  const [logs, total, acciones] = await Promise.all([
    prisma.logAuditoria.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    }),
    prisma.logAuditoria.count({ where }),
    prisma.logAuditoria.groupBy({
      by: ['accion'],
      where: { colegioId: sesion.colegioId },
      _count: true,
      orderBy: { _count: { accion: 'desc' } },
    }),
  ]);

  // Resolver nombres en una sola consulta. `LogAuditoria.usuarioId` apunta a la
  // membresía, no a la persona: así el registro conserva el colegio donde
  // ocurrió el acto aunque después esa persona cambie de establecimiento.
  const usuarioIds = [...new Set(logs.map((l) => l.usuarioId).filter(Boolean))] as string[];
  const usuarios = await prisma.usuario.findMany({
    where: { id: { in: usuarioIds } },
    select: { id: true, persona: { select: { nombre: true } } },
  });
  const nombrePorId = new Map(usuarios.map((u) => [u.id, u.persona.nombre]));

  const totalPaginas = Math.ceil(total / porPagina);

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo="Registro de auditoría"
        descripcion={`${total.toLocaleString('es-CL')} evento(s) registrado(s).`}
      />

      <Card className="mb-4">
        <form className="p-4 flex flex-col sm:flex-row gap-3">
          <Select name="accion" defaultValue={searchParams.accion} className="sm:w-64">
            <option value="">Todas las acciones</option>
            {acciones.map((a) => (
              <option key={a.accion} value={a.accion}>
                {a.accion} ({a._count})
              </option>
            ))}
          </Select>
          <Button type="submit" variante="contorno">
            Filtrar
          </Button>
        </form>
      </Card>

      <Card>
        {logs.length === 0 ? (
          <EstadoVacio
            icono={<ScrollText className="w-10 h-10" />}
            titulo="Sin eventos registrados"
            descripcion="Las acciones relevantes del sistema quedarán registradas aquí."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Acción</th>
                  <th className="px-5 py-3">Actor</th>
                  <th className="px-5 py-3">Entidad</th>
                  <th className="px-5 py-3">Detalles</th>
                  <th className="px-5 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-5 py-2.5 text-slate-500 text-xs whitespace-nowrap tabular-nums">
                      {formatearFechaHora(l.createdAt)}
                    </td>
                    <td className="px-5 py-2.5">
                      <Badge className={COLOR_ACCION[l.accion] ?? ''}>{l.accion}</Badge>
                    </td>
                    <td className="px-5 py-2.5 text-slate-600 text-xs">
                      {l.actorTipo === 'APODERADO_PUBLICO' ? (
                        <span className="text-teal-700">Apoderado (portal)</span>
                      ) : (
                        nombrePorId.get(l.usuarioId ?? '') ?? 'Sistema'
                      )}
                    </td>
                    <td className="px-5 py-2.5 text-slate-600 text-xs">{l.entidad}</td>
                    <td className="px-5 py-2.5 text-slate-500 text-xs max-w-xs truncate">
                      {l.detalles ? JSON.stringify(l.detalles) : '—'}
                    </td>
                    <td className="px-5 py-2.5 text-slate-400 text-xs tabular-nums">
                      {l.ip ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPaginas > 1 && (
        <div className="flex items-center justify-between mt-4 text-sm">
          <span className="text-slate-500">
            Página {pagina} de {totalPaginas}
          </span>
          <div className="flex gap-2">
            {pagina > 1 && (
              <a
                href={`?pagina=${pagina - 1}${searchParams.accion ? `&accion=${searchParams.accion}` : ''}`}
              >
                <Button variante="contorno" tamano="sm">
                  Anterior
                </Button>
              </a>
            )}
            {pagina < totalPaginas && (
              <a
                href={`?pagina=${pagina + 1}${searchParams.accion ? `&accion=${searchParams.accion}` : ''}`}
              >
                <Button variante="contorno" tamano="sm">
                  Siguiente
                </Button>
              </a>
            )}
          </div>
        </div>
      )}
    </Contenedor>
  );
}
