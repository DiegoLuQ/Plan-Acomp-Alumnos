import * as XLSX from 'xlsx';

import { getContexto, getPeriodoActivo } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { NIVELES_CURSABLES, NOMBRE_NIVEL } from '@/lib/niveles';

/**
 * Plantilla Excel para la carga masiva de cursos. Incluye como referencia los
 * niveles aceptados y los docentes del colegio que pueden ser profesor jefe.
 */
export async function GET() {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'curso.gestionar');

  const [periodo, docentes] = await Promise.all([
    getPeriodoActivo(),
    db.usuario.findMany({
      where: {
        deletedAt: null,
        estado: 'ACTIVO',
        rol: { in: ['DOCENTE', 'ESPECIALISTA'] },
        persona: { deletedAt: null },
      },
      orderBy: { persona: { nombre: 'asc' } },
      select: { persona: { select: { nombre: true, email: true } } },
    }),
  ]);

  const anio = periodo?.anio ?? new Date().getFullYear();
  const libro = XLSX.utils.book_new();

  const cursos = XLSX.utils.aoa_to_sheet([
    ['Año', 'Nivel', 'Letra', 'Profesor jefe'],
    [anio, '1° Básico', 'A', docentes[0]?.persona.email ?? ''],
    [anio, 'I° Medio', 'B', ''],
  ]);
  cursos['!cols'] = [{ wch: 8 }, { wch: 14 }, { wch: 7 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(libro, cursos, 'Cursos');

  const niveles = XLSX.utils.aoa_to_sheet([
    ['Nivel', 'Código'],
    ...NIVELES_CURSABLES.map((n) => [NOMBRE_NIVEL[n], n]),
  ]);
  niveles['!cols'] = [{ wch: 14 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(libro, niveles, 'Niveles');

  const hojaDocentes = XLSX.utils.aoa_to_sheet([
    ['Nombre', 'Correo'],
    ...docentes.map((d) => [d.persona.nombre, d.persona.email ?? '']),
  ]);
  hojaDocentes['!cols'] = [{ wch: 34 }, { wch: 34 }];
  XLSX.utils.book_append_sheet(libro, hojaDocentes, 'Docentes');

  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="plantilla-cursos-${anio}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
