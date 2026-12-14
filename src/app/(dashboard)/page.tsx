import Link from 'next/link';
import {
  ClipboardList,
  AlertTriangle,
  CheckCircle2,
  Users,
  Plus,
  CalendarX,
} from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card, CardContent, EstadoVacio, Select } from '@/components/ui';
import { getContexto } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { registrarAuditoria } from '@/lib/audit';
import { alcancePautas, veTodasLasPautas } from './pautas/permisos-pauta';
import { filtroAnio, resolverColegioConsulta } from './colegio-consulta';
import { puede } from '@/lib/permisos';
import { COLOR_ESTADO_PAUTA, ETIQUETA_ESTADO_PAUTA, formatearFecha } from '@/lib/utils';

export const metadata = { title: 'Inicio · Pautas de Acompañamiento' };

function Metrica({
  etiqueta,
  valor,
  icono: Icono,
  color,
}: {
  etiqueta: string;
  valor: number;
  icono: React.ComponentType<{ className?: string }>;
  color: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
          <Icono className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-2xl font-semibold text-slate-900 leading-tight tabular-nums">
            {valor}
          </div>
          <div className="text-xs text-slate-500 truncate">{etiqueta}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { colegio?: string; anio?: string };
}) {
  const { sesion, db } = await getContexto();
  // Igual que en /pautas: el directivo con varios colegios elige cuál mirar.
  const { colegio, opciones, esOtroColegio, periodo } = await resolverColegioConsulta(
    sesion,
    searchParams.colegio,
    veTodasLasPautas(sesion.rol),
  );

  if (!colegio || !periodo) {
    return (
      <Contenedor>
        <EncabezadoPagina titulo={`Hola, ${sesion.nombre.split(' ')[0]}`} />
        <Card>
          <EstadoVacio
            icono={<CalendarX className="w-10 h-10" />}
            titulo="No hay años escolares configurados"
            descripcion="Antes de crear pautas es necesario definir al menos un año escolar y sus cursos."
            accion={
              !esOtroColegio && puede(sesion, 'periodo.gestionar') ? (
                <Link href="/admin/periodos">
                  <Button>Configurar año escolar</Button>
                </Link>
              ) : (
                <span className="text-sm text-slate-500">
                  Contacte al administrador del establecimiento.
                </span>
              )
            }
          />
        </Card>
      </Contenedor>
    );
  }

  // El año es solo un dato de la pauta: por defecto, todos los años.
  const anio = await filtroAnio(colegio.id, searchParams.anio);

  // Igual que en /pautas: el directivo ve todo el colegio; el resto, sus pautas.
  // 🔒 `colegioId` explícito: para otro colegio se lee con el cliente base.
  const filtroPeriodo = {
    colegioId: colegio.id,
    deletedAt: null,
    ...anio.where,
    ...alcancePautas(sesion),
  };
  const cliente = esOtroColegio ? prisma : db;
  const puedeCrear = !esOtroColegio && puede(sesion, 'pauta.crear') && !periodo.cerrado;
  /** Enlace que conserva el colegio y el año elegidos. */
  const conFiltros = (ruta: string) => {
    const params = new URLSearchParams();
    if (esOtroColegio) params.set('colegio', colegio.id);
    if (anio.elegido) params.set('anio', String(anio.elegido.anio));
    const texto = params.toString();
    return texto ? `${ruta}?${texto}` : ruta;
  };

  const [total, borradores, finalizadas, enRiesgo, estudiantesActivos, conPauta, recientes] =
    await Promise.all([
      cliente.pautaAcompanamiento.count({ where: filtroPeriodo }),
      cliente.pautaAcompanamiento.count({
        where: { ...filtroPeriodo, estado: { in: ['BORRADOR', 'EN_PROCESO', 'ELABORADA'] } },
      }),
      cliente.pautaAcompanamiento.count({ where: { ...filtroPeriodo, estado: 'FINALIZADA' } }),
      cliente.pautaAcompanamiento.count({ where: { ...filtroPeriodo, riesgoRepitencia: true } }),
      cliente.matricula.count({ where: { colegioId: colegio.id, periodoId: periodo.id, estado: 'VIGENTE', estudiante: { deletedAt: null } } }),
      // Cobertura: de la matrícula vigente, cuántos estudiantes tienen alguna
      // pauta (del año filtrado, o de cualquier año).
      cliente.matricula.count({
        where: {
          colegioId: colegio.id,
          periodoId: periodo.id,
          estado: 'VIGENTE',
          estudiante: { deletedAt: null, pautas: { some: filtroPeriodo } },
        },
      }),
      cliente.pautaAcompanamiento.findMany({
        where: filtroPeriodo,
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: {
          id: true,
          cursoTexto: true,
          estado: true,
          updatedAt: true,
          periodo: { select: { anio: true } },
          estudiante: { select: { nombres: true, apellidos: true } },
          creador: { select: { persona: { select: { nombre: true } } } },
          _count: { select: { estrategiasSeleccionadas: true } },
        },
      }),
    ]);

  if (esOtroColegio) {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CONSULTAR_PAUTAS',
      entidad: 'Colegio',
      entidadId: colegio.id,
      detalles: { colegio: colegio.nombre, anio: anio.etiqueta, pantalla: '/', pautas: total },
    });
  }

  return (
    <Contenedor>
      <EncabezadoPagina
        titulo={`Hola, ${sesion.nombre.split(' ')[0]}`}
        descripcion={`${colegio.nombre} · Resumen de ${anio.elegido ? `${anio.elegido.anio}` : 'todos los años'}.`}
        acciones={
          puedeCrear ? (
            <Link href="/pautas/crear">
              <Button>
                <Plus className="w-4 h-4" />
                Crear pauta
              </Button>
            </Link>
          ) : null
        }
      />

      <Card className="mb-6">
        <form className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          {opciones.length > 1 && (
            <Select name="colegio" defaultValue={colegio.id} className="sm:w-64" aria-label="Colegio">
              {opciones.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                  {c.id === sesion.colegioId ? ' (actual)' : ''}
                </option>
              ))}
            </Select>
          )}
          <Select
            name="anio"
            defaultValue={anio.elegido ? String(anio.elegido.anio) : ''}
            className="sm:w-44"
            aria-label="Año"
          >
            <option value="">Todos los años</option>
            {anio.anios.map((a) => (
              <option key={a.id} value={a.anio}>
                {a.anio}
              </option>
            ))}
          </Select>
          <Button type="submit" variante="contorno">
            Ver
          </Button>
        </form>
      </Card>

      {esOtroColegio && (
        <Alerta tipo="info" className="mb-6">
          Está viendo el resumen de <strong>{colegio.nombre}</strong> en modo lectura. Esta
          consulta queda registrada en la auditoría.
        </Alerta>
      )}

      {periodo.cerrado && (
        <Alerta tipo="advertencia" className="mb-6">
          El año {periodo.anio} está cerrado. Puede consultar la información, pero no crear ni
          editar pautas.
        </Alerta>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Metrica
          etiqueta={anio.elegido ? `Pautas ${anio.elegido.anio}` : 'Pautas (todos los años)'}
          valor={total}
          icono={ClipboardList}
          color="bg-blue-50 text-blue-700"
        />
        <Metrica
          etiqueta="En elaboración"
          valor={borradores}
          icono={ClipboardList}
          color="bg-amber-50 text-amber-700"
        />
        <Metrica
          etiqueta="Finalizadas"
          valor={finalizadas}
          icono={CheckCircle2}
          color="bg-emerald-50 text-emerald-700"
        />
        <Metrica
          etiqueta="Con riesgo de repitencia"
          valor={enRiesgo}
          icono={AlertTriangle}
          color="bg-red-50 text-red-700"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Actividad reciente</h2>
            <Link href={conFiltros('/pautas')} className="text-sm text-blue-800 hover:underline">
              Ver todas
            </Link>
          </div>

          {recientes.length === 0 ? (
            <EstadoVacio
              icono={<ClipboardList className="w-10 h-10" />}
              titulo={anio.elegido ? `Sin pautas en ${anio.elegido.anio}` : "Aún no hay pautas"}
              descripcion="Cuando cree la primera pauta de acompañamiento aparecerá aquí."
              accion={
                puedeCrear ? (
                  <Link href="/pautas/crear">
                    <Button>Crear la primera pauta</Button>
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recientes.map((p) => (
                <li key={p.id}>
                  <Link
                    href={
                      esOtroColegio
                        ? `/seguimiento?colegio=${colegio.id}&ver=${p.id}`
                        : `/pautas/${p.id}`
                    }
                    className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {p.estudiante.apellidos}, {p.estudiante.nombres}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {p.periodo.anio} · {p.cursoTexto} · {p._count.estrategiasSeleccionadas} estrategia(s) ·
                        Creada por {p.creador.persona.nombre}
                      </div>
                    </div>
                    <Badge className={COLOR_ESTADO_PAUTA[p.estado]}>
                      {ETIQUETA_ESTADO_PAUTA[p.estado]}
                    </Badge>
                    <div className="text-xs text-slate-400 w-20 text-right shrink-0 tabular-nums">
                      {formatearFecha(p.updatedAt)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Matrícula {periodo.anio}</h2>
          </div>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-semibold text-slate-900 tabular-nums leading-tight">
                  {estudiantesActivos}
                </div>
                <div className="text-xs text-slate-500">estudiantes con matrícula vigente</div>
              </div>
            </div>

            {estudiantesActivos > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-600">Con pauta de acompañamiento</span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {conPauta} · {((conPauta / estudiantesActivos) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-800 rounded-full"
                    style={{ width: `${Math.min(100, (conPauta / estudiantesActivos) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {!esOtroColegio && (
              <Link href="/estudiantes" className="block">
                <Button variante="contorno" className="w-full">
                  Ver estudiantes
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </Contenedor>
  );
}
