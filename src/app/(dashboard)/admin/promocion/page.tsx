import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card, CardContent, EstadoVacio } from '@/components/ui';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { formatearFecha } from '@/lib/utils';
import { FormGenerar } from './form-generar';

export const metadata = { title: 'Promoción de año · Administración' };

export default async function PromocionPage() {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'promocion.ejecutar');

  const [periodos, procesos] = await Promise.all([
    prisma.periodoEscolar.findMany({
      where: { colegioId: sesion.colegioId },
      orderBy: { anio: 'desc' },
      include: { _count: { select: { cursos: true, matriculas: true } } },
    }),
    db.procesoPromocion.findMany({
      orderBy: { generadoEn: 'desc' },
      include: {
        periodoOrigen: { select: { anio: true } },
        periodoDestino: { select: { anio: true } },
        ejecutadoPor: { select: { persona: { select: { nombre: true } } } },
      },
    }),
  ]);

  return (
    <Contenedor className="max-w-4xl">
      <EncabezadoPagina
        titulo="Promoción de año escolar"
        descripcion="Cierre del año: promueve, repite o egresa a cada estudiante y crea las matrículas del año siguiente."
      />

      <Alerta tipo="info" className="mb-6">
        El sistema <strong>sugiere</strong> según los criterios del Decreto 67 (Arts. 10 y 11),
        pero nunca decide. Cada caso marcado para revisión debe resolverlo el equipo directivo
        antes de aplicar el proceso.
      </Alerta>

      {periodos.length < 2 ? (
        <Alerta tipo="advertencia">
          Necesita al menos dos años escolares para ejecutar una promoción. Cree el año de
          destino en <strong>Administración → Años escolares</strong>.
        </Alerta>
      ) : (
        <Card className="mb-6">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Nuevo proceso de promoción</h2>
          </div>
          <CardContent>
            <FormGenerar
              periodos={periodos.map((p) => ({
                id: p.id,
                anio: p.anio,
                cerrado: p.cerrado,
                cursos: p._count.cursos,
                matriculas: p._count.matriculas,
              }))}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-semibold text-slate-900">Procesos anteriores</h2>
        </div>

        {procesos.length === 0 ? (
          <EstadoVacio
            icono={<ArrowUpRight className="w-10 h-10" />}
            titulo="Sin procesos de promoción"
            descripcion="Cuando genere el primer cierre de año aparecerá aquí."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {procesos.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/admin/promocion/${p.id}`}
                  className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                    {p.periodoOrigen.anio}
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                    {p.periodoDestino.anio}
                  </div>

                  <div className="min-w-0 flex-1 text-xs text-slate-500">
                    {p.totalEstudiantes} estudiante(s) · {p.totalPromovidos} promovido(s) ·{' '}
                    {p.totalRepitentes} repitente(s) · {p.totalEgresados} egresado(s)
                    <div className="mt-0.5">
                      Generado por {p.ejecutadoPor.persona.nombre} el {formatearFecha(p.generadoEn)}
                    </div>
                  </div>

                  {p.estado === 'APLICADO' ? (
                    <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-600/20">
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Aplicado
                    </Badge>
                  ) : (
                    <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">
                      <Clock className="w-3 h-3 mr-1" />
                      Pendiente
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Contenedor>
  );
}
