import { Rol } from '@prisma/client';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { esRolConfigurable, esSuperadmin, permisosDe, permisosEfectivos, rolesEditablesPor } from '@/lib/permisos';
import { EditorRoles } from './editor-roles';

export const metadata = { title: 'Roles y permisos · Administración' };

// APODERADO no aparece: el rol se retiró junto con el portal de familias.
const ORDEN_ROLES: Rol[] = ['ADMIN', 'DIRECTIVO', 'ASISTENTE_UTP', 'ESPECIALISTA', 'DOCENTE', 'SUPERADMIN'];

export default async function RolesPage({ searchParams }: { searchParams: { rol?: string } }) {
  const { sesion, db } = await getContexto();
  exigirEnPagina(sesion, 'roles.gestionar');

  const rol: Rol = ORDEN_ROLES.includes(searchParams.rol as Rol) ? (searchParams.rol as Rol) : 'DOCENTE';

  const [fila, porRol] = await Promise.all([
    db.permisosRol.findFirst({ where: { rol } }),
    db.usuario.groupBy({
      by: ['rol'],
      where: { deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  const usuariosPorRol = Object.fromEntries(ORDEN_ROLES.map((r) => [r, 0])) as Record<Rol, number>;
  for (const g of porRol) usuariosPorRol[g.rol] = g._count._all;

  const personalizado = Boolean(fila) && esRolConfigurable(rol);
  const editable = rolesEditablesPor(sesion.rol).includes(rol);

  return (
    <Contenedor className="max-w-4xl">
      <EncabezadoPagina
        titulo="Roles y permisos"
        descripcion={`Elija un rol para ver qué puede hacer en este establecimiento. Se pueden ajustar los permisos de ${esSuperadmin(sesion.rol) ? 'Administrador, ' : ''}Especialista, Docente, Directivo y Asistente UTP.`}
      />
      <EditorRoles
        // key: al cambiar de rol el editor parte de cero con los datos del nuevo.
        key={`${rol}-${fila?.updatedAt.toISOString() ?? 'defecto'}`}
        rol={rol}
        roles={ORDEN_ROLES}
        usuariosPorRol={usuariosPorRol}
        permisosActuales={fila ? permisosEfectivos(rol, fila.permisos) : permisosDe(rol)}
        permisosPorDefecto={permisosDe(rol)}
        editable={editable}
        personalizado={personalizado}
      />
    </Contenedor>
  );
}
