import { Users } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Card, EstadoVacio, Input, Button } from '@/components/ui';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { formatearRut } from '@/lib/rut';

export const metadata = { title: 'Apoderados · Administración' };

export default async function ApoderadosPage({
  searchParams,
}: {
  searchParams: { q?: string };
}) {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'apoderado.gestionar');

  const q = searchParams.q?.trim();

  const apoderados = await db.apoderado.findMany({
    where: {
      deletedAt: null,
      ...(q
        ? {
            OR: [{ nombre: { contains: q } }, { rut: { contains: q.replace(/[.\s]/g, '') } }],
          }
        : {}),
    },
    orderBy: { nombre: 'asc' },
    take: 200,
    include: {
      usuario: { select: { id: true, estado: true } },
      estudiantes: {
        include: {
          estudiante: { select: { id: true, nombres: true, apellidos: true } },
        },
      },
    },
  });

  return (
    <Contenedor className="max-w-5xl">
      <EncabezadoPagina
        titulo="Apoderados"
        descripcion="Datos de contacto de los apoderados y sus pupilos. Se usan en la Carta de Compromiso (Anexo 7)."
      />

      <Card className="mb-4">
        <form className="p-4 flex gap-3">
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre o RUT..." />
          <Button type="submit" variante="contorno">
            Buscar
          </Button>
        </form>
      </Card>

      <Card>
        {apoderados.length === 0 ? (
          <EstadoVacio
            icono={<Users className="w-10 h-10" />}
            titulo={q ? 'Sin resultados' : 'No hay apoderados registrados'}
            descripcion={
              q
                ? 'Pruebe con otro nombre o RUT.'
                : 'Los apoderados se crean automáticamente al importar la nómina si el archivo incluye sus datos.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Apoderado</th>
                  <th className="px-5 py-3">Contacto</th>
                  <th className="px-5 py-3">Pupilos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apoderados.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="text-slate-900">{a.nombre}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {formatearRut(a.rut)}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      {a.email ?? <span className="text-amber-700">Sin correo</span>}
                      {a.telefono && <div className="text-slate-500">{a.telefono}</div>}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1">
                        {a.estudiantes.map((v) => (
                          <Badge key={v.estudianteId}>
                            {v.estudiante.nombres.split(' ')[0]} {v.estudiante.apellidos.split(' ')[0]}
                            {v.esTitular && ' ★'}
                          </Badge>
                        ))}
                        {a.estudiantes.length === 0 && (
                          <span className="text-xs text-slate-400">Sin pupilos vinculados</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-xs text-slate-500 mt-3">★ Apoderado titular — es quien recibe las claves por correo.</p>
    </Contenedor>
  );
}
