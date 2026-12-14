import Link from 'next/link';
import { School, Upload } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Alerta, Badge, Button, Card, EstadoVacio } from '@/components/ui';
import { getContexto, getPeriodoActivo, getPeriodos, exigirEnPagina } from '@/lib/session';
import { NOMBRE_NIVEL } from '@/lib/niveles';
import { FormCurso } from './form-curso';

export const metadata = { title: 'Cursos · Administración' };

export default async function CursosPage() {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'curso.gestionar');

  const [periodo, periodos] = await Promise.all([getPeriodoActivo(), getPeriodos()]);

  if (!periodo) {
    return (
      <Contenedor className="max-w-5xl">
        <EncabezadoPagina titulo="Cursos" />
        <Alerta tipo="advertencia">
          Cree primero un año escolar en <strong>Administración → Años escolares</strong>.
        </Alerta>
      </Contenedor>
    );
  }

  const [cursos, docentes] = await Promise.all([
    db.curso.findMany({
      where: { periodoId: periodo.id },
      orderBy: [{ nivel: 'asc' }, { letra: 'asc' }],
      include: {
        profesorJefe: { select: { persona: { select: { nombre: true } } } },
        _count: { select: { matriculas: true } },
      },
    }),
    db.usuario
      .findMany({
        where: {
          deletedAt: null,
          estado: 'ACTIVO',
          rol: { in: ['DOCENTE', 'ESPECIALISTA'] },
          persona: { deletedAt: null },
        },
        orderBy: { persona: { nombre: 'asc' } },
        select: { id: true, persona: { select: { nombre: true } } },
      })
      .then((ms) => ms.map((m) => ({ id: m.id, nombre: m.persona.nombre }))),
  ]);

  return (
    <Contenedor className="max-w-5xl">
      <EncabezadoPagina
        titulo="Cursos"
        descripcion={`Estructura de cursos del año escolar ${periodo.anio}.`}
        acciones={
          <Link href="/admin/cursos/importar">
            <Button variante="contorno">
              <Upload className="w-4 h-4" />
              Carga masiva (Excel)
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          {cursos.length === 0 ? (
            <EstadoVacio
              icono={<School className="w-10 h-10" />}
              titulo={`Sin cursos en ${periodo.anio}`}
              descripcion="Cree los cursos del año para poder matricular estudiantes."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    <th className="px-5 py-3">Curso</th>
                    <th className="px-5 py-3">Nivel</th>
                    <th className="px-5 py-3">Profesor jefe</th>
                    <th className="px-5 py-3 text-right">Matriculados</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cursos.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium text-slate-900">{c.nombre}</td>
                      <td className="px-5 py-3 text-slate-600">{NOMBRE_NIVEL[c.nivel]}</td>
                      <td className="px-5 py-3 text-slate-600">
                        {c.profesorJefe?.persona.nombre ?? (
                          <span className="text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Badge>{c._count.matriculas}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="h-fit">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Nuevo curso</h2>
          </div>
          <div className="p-5">
            <FormCurso
              periodos={periodos.map((p) => ({ id: p.id, anio: p.anio }))}
              periodoActivoId={periodo.id}
              docentes={docentes}
            />
          </div>
        </Card>
      </div>
    </Contenedor>
  );
}
