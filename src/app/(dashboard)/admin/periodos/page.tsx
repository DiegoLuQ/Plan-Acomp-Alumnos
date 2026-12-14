import { CalendarRange, Lock, LockOpen, Check } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Button, Card } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { FormPeriodo } from './form-periodo';
import { activarPeriodo, alternarCierrePeriodo } from './actions';

export const metadata = { title: 'Años escolares · Administración' };

export default async function PeriodosPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'periodo.gestionar');

  const periodos = await prisma.periodoEscolar.findMany({
    where: { colegioId: sesion.colegioId },
    orderBy: { anio: 'desc' },
    include: {
      _count: { select: { cursos: true, matriculas: true, pautas: true } },
    },
  });

  return (
    <Contenedor className="max-w-4xl">
      <EncabezadoPagina
        titulo="Años escolares"
        descripcion="Cada año escolar es un período independiente. Al cerrarlo queda en solo lectura."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          {periodos.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <CalendarRange className="w-9 h-9 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-600">
                No hay años escolares. Cree el primero para comenzar.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {periodos.map((p) => (
                <li key={p.id} className="px-5 py-4 flex items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-semibold text-slate-900 tabular-nums">
                        {p.anio}
                      </span>
                      {p.activo && (
                        <Badge className="bg-blue-50 text-blue-800 ring-blue-600/20">
                          Activo por defecto
                        </Badge>
                      )}
                      {p.cerrado && (
                        <Badge className="bg-amber-50 text-amber-800 ring-amber-600/20">
                          Cerrado
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {p._count.cursos} curso(s) · {p._count.matriculas} matrícula(s) ·{' '}
                      {p._count.pautas} pauta(s)
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!p.activo && (
                      <form
                        action={async () => {
                          'use server';
                          await activarPeriodo(p.id);
                        }}
                      >
                        <Button type="submit" variante="contorno" tamano="sm">
                          <Check className="w-3.5 h-3.5" />
                          Marcar activo
                        </Button>
                      </form>
                    )}
                    <form
                      action={async () => {
                        'use server';
                        await alternarCierrePeriodo(p.id);
                      }}
                    >
                      <Button type="submit" variante="fantasma" tamano="sm">
                        {p.cerrado ? (
                          <>
                            <LockOpen className="w-3.5 h-3.5" />
                            Reabrir
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Cerrar
                          </>
                        )}
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Nuevo año escolar</h2>
          </div>
          <div className="p-5">
            <FormPeriodo anioSugerido={new Date().getFullYear() + 1} />
          </div>
        </Card>
      </div>
    </Contenedor>
  );
}
