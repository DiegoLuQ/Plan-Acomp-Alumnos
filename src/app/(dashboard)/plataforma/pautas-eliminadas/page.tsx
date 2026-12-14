import { Trash2 } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Button, Card, EstadoVacio, Select } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { ETIQUETA_ROL } from '@/lib/permisos';
import { formatearRut } from '@/lib/rut';
import { COLOR_ESTADO_PAUTA, ETIQUETA_ESTADO_PAUTA, formatearFechaHora } from '@/lib/utils';
import { BotonRestaurarPauta } from './boton-restaurar';

export const metadata = { title: 'Pautas eliminadas · Plataforma' };

export default async function PautasEliminadasPage({
  searchParams,
}: {
  searchParams?: { colegio?: string };
}) {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'plataforma.gestionar');

  const colegios = await prisma.colegio.findMany({
    orderBy: { nombre: 'asc' },
    select: { id: true, nombre: true },
  });

  const colegioFiltro = colegios.some((c) => c.id === searchParams?.colegio)
    ? searchParams?.colegio
    : undefined;

  const pautas = await prisma.pautaAcompanamiento.findMany({
    where: {
      deletedAt: { not: null },
      ...(colegioFiltro ? { colegioId: colegioFiltro } : {}),
    },
    orderBy: { deletedAt: 'desc' },
    include: {
      colegio: { select: { nombre: true } },
      periodo: { select: { anio: true } },
      estudiante: { select: { rut: true, nombres: true, apellidos: true } },
      creador: { select: { persona: { select: { nombre: true } } } },
    },
  });

  const ids = pautas.map((p) => p.id);
  const logsEliminacion =
    ids.length > 0
      ? await prisma.logAuditoria.findMany({
          where: {
            accion: 'ELIMINAR_PAUTA',
            entidad: 'PautaAcompanamiento',
            entidadId: { in: ids },
          },
          orderBy: { createdAt: 'desc' },
        })
      : [];

  // Último evento de eliminación por pauta (por si se eliminó y restauró antes).
  const logPorPauta = new Map<string, (typeof logsEliminacion)[number]>();
  for (const log of logsEliminacion) {
    if (!logPorPauta.has(log.entidadId)) logPorPauta.set(log.entidadId, log);
  }

  const eliminadorIds = Array.from(
    new Set(
      logsEliminacion
        .map((l) => l.usuarioId)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const eliminadores =
    eliminadorIds.length > 0
      ? await prisma.usuario.findMany({
          where: { id: { in: eliminadorIds } },
          select: {
            id: true,
            rol: true,
            persona: { select: { nombre: true, email: true } },
          },
        })
      : [];
  const eliminadorPorId = new Map(eliminadores.map((u) => [u.id, u]));

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo="Pautas eliminadas"
        descripcion="Registro exclusivo de superadministración con las pautas eliminadas en la plataforma, quién ejecutó la eliminación y opción para restaurarlas."
      />

      <Card className="mb-4">
        <form className="p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <Select name="colegio" defaultValue={colegioFiltro ?? ''} className="sm:w-72">
            <option value="">Todos los establecimientos</option>
            {colegios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Select>
          <Button type="submit" variante="contorno">
            Filtrar
          </Button>
          {colegioFiltro && (
            <a
              href="/plataforma/pautas-eliminadas"
              className="text-sm text-slate-500 hover:text-slate-900 self-center"
            >
              Limpiar
            </a>
          )}
        </form>
      </Card>

      <Card>
        {pautas.length === 0 ? (
          <EstadoVacio
            icono={<Trash2 className="w-10 h-10" />}
            titulo="No hay pautas eliminadas"
            descripcion="Cuando alguien elimine una pauta desde el sistema, quedará registrada aquí con el detalle del responsable."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Establecimiento</th>
                  <th className="px-5 py-3">Estudiante</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Creador</th>
                  <th className="px-5 py-3">Eliminada por</th>
                  <th className="px-5 py-3">Fecha eliminación</th>
                  <th className="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pautas.map((p) => {
                  const log = logPorPauta.get(p.id);
                  const eliminador = log?.usuarioId ? eliminadorPorId.get(log.usuarioId) : null;
                  const estudiante = `${p.estudiante.apellidos}, ${p.estudiante.nombres}`;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 text-xs text-slate-600">{p.colegio.nombre}</td>
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">{estudiante}</div>
                        <div className="text-xs text-slate-500">
                          {formatearRut(p.estudiante.rut)} · {p.cursoTexto} · {p.periodo.anio}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <Badge className={COLOR_ESTADO_PAUTA[p.estado]}>
                          {ETIQUETA_ESTADO_PAUTA[p.estado]}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600">
                        {p.creador.persona.nombre}
                      </td>
                      <td className="px-5 py-3 text-xs">
                        {eliminador ? (
                          <div>
                            <div className="font-medium text-slate-800">
                              {eliminador.persona.nombre}
                            </div>
                            <div className="text-slate-500">
                              {ETIQUETA_ROL[eliminador.rol]} · {eliminador.persona.email}
                            </div>
                            {log?.ip && (
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                IP {log.ip}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Sin registro de auditoría</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatearFechaHora(p.deletedAt)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <BotonRestaurarPauta pautaId={p.id} estudiante={estudiante} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Contenedor>
  );
}
