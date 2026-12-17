import * as XLSX from 'xlsx';
import { Rol } from '@prisma/client';

import { exigirSesion } from '@/lib/session';
import { ETIQUETA_ROL, esSuperadmin, exigir } from '@/lib/permisos';
import { prisma } from '@/lib/prisma';
import { colegiosAdministrablesPor } from '../alta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROLES_EXPORTABLES: Rol[] = ['DOCENTE', 'ESPECIALISTA'];

/**
 * Exporta a Excel los usuarios (Docentes y Especialistas) del establecimiento
 * seleccionado o de todos los administrables. Excluye Superadmin, Admin,
 * Directivo y Asistente UTP.
 */
export async function GET(req: Request) {
  const sesion = await exigirSesion();
  exigir(sesion, 'usuario.gestionar');

  const { searchParams } = new URL(req.url);
  const solicitado = searchParams.get('colegio') ?? undefined;

  const [colegioActual, colegiosAdministrables] = await Promise.all([
    prisma.colegio.findFirst({
      where: { id: sesion.colegioId },
      select: { id: true, nombre: true },
    }),
    colegiosAdministrablesPor(sesion),
  ]);

  const todosColegios = [
    ...(colegioActual ? [colegioActual] : []),
    ...colegiosAdministrables,
  ];
  const tieneVarios = colegiosAdministrables.length > 0;
  const esTodos =
    tieneVarios &&
    (solicitado === 'todos' || (!solicitado && esSuperadmin(sesion.rol)));

  const colegioObjetivo = esTodos
    ? null
    : todosColegios.find((c) => c.id === solicitado) ?? colegioActual;

  const idsPermitidos = esTodos
    ? todosColegios.map((c) => c.id)
    : colegioObjetivo
      ? [colegioObjetivo.id]
      : [sesion.colegioId];

  const usuarios = await prisma.usuario.findMany({
    where: {
      colegioId: { in: idsPermitidos },
      deletedAt: null,
      rol: { in: ROLES_EXPORTABLES },
      persona: { deletedAt: null },
    },
    orderBy: [{ colegio: { nombre: 'asc' } }, { rol: 'asc' }, { persona: { nombre: 'asc' } }],
    select: {
      rol: true,
      colegio: { select: { nombre: true } },
      persona: { select: { nombre: true, email: true } },
    },
  });

  const filas = [
    ['Nombre de usuario', 'Correo', 'Clave', 'Rol', 'Establecimiento'],
    ...usuarios.map((u) => [
      u.persona.nombre,
      u.persona.email,
      'Colegio123',
      ETIQUETA_ROL[u.rol],
      u.colegio.nombre,
    ]),
  ];

  const libro = XLSX.utils.book_new();
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  hoja['!cols'] = [{ wch: 36 }, { wch: 38 }, { wch: 14 }, { wch: 16 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(libro, hoja, 'Usuarios');

  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  const nombreArchivo = esTodos
    ? 'usuarios-todos.xlsx'
    : `usuarios-${(colegioObjetivo?.nombre ?? 'colegio').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}.xlsx`;

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombreArchivo}"`,
      'Cache-Control': 'no-store',
    },
  });
}
