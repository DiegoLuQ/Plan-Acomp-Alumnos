import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ClipboardList, Plus, Users } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Button, Card, CardContent } from '@/components/ui';
import { getContexto, getPeriodoActivo } from '@/lib/session';
import { puede } from '@/lib/permisos';
import { formatearRut } from '@/lib/rut';
import {
  COLOR_ESTADO_PAUTA,
  ETIQUETA_ESTADO_ESTUDIANTE,
  ETIQUETA_ESTADO_PAUTA,
  formatearFecha,
} from '@/lib/utils';

interface Props {
  params: { id: string };
}

export default async function FichaEstudiantePage({ params }: Props) {
  const { sesion, db } = await getContexto();
  const periodo = await getPeriodoActivo();

  // findFirst (no findUnique): el cliente tenant inyecta el colegioId y así
  // un id de otro establecimiento simplemente no se encuentra.
  const estudiante = await db.estudiante.findFirst({
    where: { id: params.id, deletedAt: null },
    include: {
      matriculas: {
        orderBy: { periodo: { anio: 'desc' } },
        include: { periodo: { select: { anio: true } }, curso: { select: { nombre: true } } },
      },
      apoderados: {
        include: { apoderado: { select: { id: true, nombre: true, rut: true, email: true } } },
      },
      pautas: {
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
          periodo: { select: { anio: true } },
          creador: { select: { persona: { select: { nombre: true } } } },
          _count: { select: { estrategiasSeleccionadas: true } },
        },
      },
    },
  });

  if (!estudiante) notFound();

  const matriculaActual = periodo
    ? estudiante.matriculas.find((m) => m.periodo.anio === periodo.anio)
    : undefined;

  return (
    <Contenedor className="max-w-5xl">
      <Link
        href="/estudiantes"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-4"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver a estudiantes
      </Link>

      <EncabezadoPagina
        titulo={`${estudiante.apellidos}, ${estudiante.nombres}`}
        descripcion={`${formatearRut(estudiante.rut)}${
          matriculaActual ? ` · ${matriculaActual.cursoTexto} (${periodo?.anio})` : ''
        }`}
        acciones={
          puede(sesion, 'pauta.crear') && matriculaActual && !periodo?.cerrado ? (
            <Link href={`/pautas/crear?estudiante=${estudiante.id}`}>
              <Button>
                <Plus className="w-4 h-4" />
                Crear pauta
              </Button>
            </Link>
          ) : null
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Pautas de acompañamiento</h2>
              <Badge>{estudiante.pautas.length}</Badge>
            </div>

            {estudiante.pautas.length === 0 ? (
              <CardContent className="text-center py-8">
                <ClipboardList className="w-9 h-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">
                  Este estudiante aún no tiene pautas registradas.
                </p>
              </CardContent>
            ) : (
              <ul className="divide-y divide-slate-100">
                {estudiante.pautas.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/pautas/${p.id}`}
                      className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="w-14 shrink-0">
                        <div className="text-sm font-semibold text-slate-900 tabular-nums">
                          {p.periodo.anio}
                        </div>
                        <div className="text-[11px] text-slate-500">{p.cursoTexto}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-slate-700 truncate">
                          {p.objetivoGeneral || <span className="text-slate-400">Sin objetivo</span>}
                        </div>
                        <div className="text-xs text-slate-500">
                          {p._count.estrategiasSeleccionadas} estrategia(s) · {p.creador.persona.nombre}
                        </div>
                      </div>
                      <Badge className={COLOR_ESTADO_PAUTA[p.estado]}>
                        {ETIQUETA_ESTADO_PAUTA[p.estado]}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-semibold text-slate-900">Historial de matrículas</h2>
            </div>
            {estudiante.matriculas.length === 0 ? (
              <CardContent>
                <p className="text-sm text-slate-500">Sin matrículas registradas.</p>
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr className="text-left text-xs font-medium text-slate-500 uppercase">
                      <th className="px-5 py-2.5">Año</th>
                      <th className="px-5 py-2.5">Curso</th>
                      <th className="px-5 py-2.5">Estado</th>
                      <th className="px-5 py-2.5 text-right">Promedio</th>
                      <th className="px-5 py-2.5 text-right">Asistencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {estudiante.matriculas.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-2.5 font-medium tabular-nums">{m.periodo.anio}</td>
                        <td className="px-5 py-2.5">{m.cursoTexto}</td>
                        <td className="px-5 py-2.5">
                          <Badge>{m.estado}</Badge>
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-slate-600">
                          {m.promedioFinal?.toFixed(1) ?? '—'}
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-slate-600">
                          {m.porcentajeAsistencia != null
                            ? `${m.porcentajeAsistencia.toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="font-semibold text-slate-900">Datos</h2>
            </div>
            <CardContent className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">RUT</div>
                <div className="text-slate-900 tabular-nums">{formatearRut(estudiante.rut)}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Estado</div>
                <div className="text-slate-900">
                  {ETIQUETA_ESTADO_ESTUDIANTE[estudiante.estado]}
                </div>
              </div>
              {estudiante.fechaNacimiento && (
                <div>
                  <div className="text-xs text-slate-500">Fecha de nacimiento</div>
                  <div className="text-slate-900">
                    {formatearFecha(estudiante.fechaNacimiento)}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-slate-400" />
              <h2 className="font-semibold text-slate-900">Apoderados</h2>
            </div>
            {estudiante.apoderados.length === 0 ? (
              <CardContent>
                <p className="text-sm text-slate-500">Sin apoderados vinculados.</p>
              </CardContent>
            ) : (
              <ul className="divide-y divide-slate-100">
                {estudiante.apoderados.map((v) => (
                  <li key={v.apoderadoId} className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {v.apoderado.nombre}
                      </span>
                      {v.esTitular && (
                        <Badge className="bg-blue-50 text-blue-800 ring-blue-600/20">Titular</Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatearRut(v.apoderado.rut)}
                      {v.parentesco && ` · ${v.parentesco}`}
                    </div>
                    {v.apoderado.email && (
                      <div className="text-xs text-slate-500 truncate">{v.apoderado.email}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </Contenedor>
  );
}
