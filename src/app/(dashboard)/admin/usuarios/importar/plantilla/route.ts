import * as XLSX from 'xlsx';

import { exigirSesion } from '@/lib/session';
import { ETIQUETA_ROL, admiteVariosColegios, exigir, rolesAsignablesPor } from '@/lib/permisos';

/**
 * Plantilla Excel para la carga masiva de usuarios. La hoja de roles lista solo
 * los que quien descarga puede asignar (un ADMIN no ve SUPERADMIN).
 */
export async function GET() {
  const sesion = await exigirSesion();
  exigir(sesion, 'usuario.gestionar');

  const libro = XLSX.utils.book_new();

  const usuarios = XLSX.utils.aoa_to_sheet([
    ['Nombre completo', 'RUT', 'Correo', 'Rol', 'Contraseña inicial'],
    ['María José González Rojas', '12.345.678-5', 'mgonzalez@colegio.cl', 'Docente', 'Cambiar2026'],
  ]);
  usuarios['!cols'] = [{ wch: 34 }, { wch: 14 }, { wch: 30 }, { wch: 16 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(libro, usuarios, 'Usuarios');

  const roles = XLSX.utils.aoa_to_sheet([
    ['Rol', 'Código', 'Observación'],
    ...rolesAsignablesPor(sesion.rol).map((r) => [
      ETIQUETA_ROL[r],
      r,
      admiteVariosColegios(r) ? 'Puede pertenecer a varios colegios' : '',
    ]),
  ]);
  roles['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 36 }];
  XLSX.utils.book_append_sheet(libro, roles, 'Roles');

  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla-usuarios.xlsx"',
      'Cache-Control': 'no-store',
    },
  });
}
