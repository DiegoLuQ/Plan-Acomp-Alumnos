import Link from 'next/link';
import { EstadoUsuario } from '@prisma/client';
import { Download, Upload } from 'lucide-react';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Button, Card } from '@/components/ui';
import { getContexto, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { esSuperadmin, ETIQUETA_ROL, rolesAsignablesPor } from '@/lib/permisos';
import { formatearRut } from '@/lib/rut';
import { ETIQUETA_ESTADO_USUARIO, formatearFecha } from '@/lib/utils';
import { FormUsuario } from './form-usuario';
import { FiltroColegioUsuarios } from './filtro-colegio';
import { colegiosAdministrablesPor } from './alta';
import { cambiarEstadoUsuario } from './actions';
import { EditarUsuario, EliminarUsuario } from './acciones-usuario';

export const metadata = { title: 'Usuarios · Administración' };

const COLOR_ESTADO: Record<EstadoUsuario, string> = {
  ACTIVO: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  INACTIVO: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  SUSPENDIDO: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  BLOQUEADO: 'bg-red-50 text-red-800 ring-red-600/20',
};

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams?: { colegio?: string };
}) {
  const { sesion } = await getContexto();
  exigirEnPagina(sesion, 'usuario.gestionar');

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
  const solicitado = searchParams?.colegio;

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
      persona: { deletedAt: null },
    },
    orderBy: [{ colegio: { nombre: 'asc' } }, { rol: 'asc' }, { persona: { nombre: 'asc' } }],
    select: {
      id: true,
      colegioId: true,
      colegio: { select: { nombre: true } },
      rol: true,
      estado: true,
      persona: {
        select: {
          id: true,
          rut: true,
          nombre: true,
          email: true,
          ultimoAcceso: true,
          intentosFallidos: true,
          // Todos los establecimientos activos donde esta persona trabaja.
          membresias: {
            where: { deletedAt: null },
            select: { colegioId: true, colegio: { select: { nombre: true } } },
          },
        },
      },
    },
  });

  const colegioParaCrear = colegioObjetivo ?? colegioActual;
  const otrosColegiosParaCrear = todosColegios.filter((c) => c.id !== colegioParaCrear?.id);

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo={
          esTodos
            ? 'Usuarios · Todos los establecimientos'
            : `Usuarios · ${colegioObjetivo?.nombre ?? ''}`
        }
        descripcion={
          esTodos
            ? 'Cuentas de todos los establecimientos administrables. Si una persona trabaja en más de uno, aparece en cada establecimiento.'
            : 'Cuentas de este establecimiento. Si la persona ya trabaja en otro colegio, use su mismo correo: se vincula la cuenta existente en vez de crear una nueva.'
        }
        acciones={
          <div className="flex items-center gap-2 flex-wrap">
            {tieneVarios && (
              <FiltroColegioUsuarios
                colegios={todosColegios}
                valorActual={esTodos ? 'todos' : (colegioObjetivo?.id ?? sesion.colegioId)}
              />
            )}
            <a
              href={`/admin/usuarios/exportar?colegio=${encodeURIComponent(
                esTodos ? 'todos' : (colegioObjetivo?.id ?? sesion.colegioId),
              )}`}
            >
              <Button variante="contorno">
                <Download className="w-4 h-4" />
                Descargar Excel
              </Button>
            </a>
            <Link href="/admin/usuarios/importar">
              <Button variante="contorno">
                <Upload className="w-4 h-4" />
                Carga masiva (Excel)
              </Button>
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr className="text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Usuario</th>
                  {esTodos && <th className="px-5 py-3">Establecimiento</th>}
                  <th className="px-5 py-3">Rol</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3">Último acceso</th>
                  <th className="px-5 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuarios.map((u) => {
                  const esYo = u.id === sesion.usuarioId;
                  // 🔒 Un ADMIN no toca cuentas de la plataforma (el servidor lo vuelve a verificar).
                  const puedeTocar = u.rol !== 'SUPERADMIN' || esSuperadmin(sesion.rol);
                  const otrasMembresias = u.persona.membresias.filter((m) => m.colegioId !== u.colegioId);
                  const otrosColegios = otrasMembresias.map((m) => m.colegio.nombre);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <div className="text-slate-900">
                          {u.persona.nombre}
                          {esYo && <span className="text-xs text-slate-400 ml-1.5">(usted)</span>}
                        </div>
                        <div className="text-xs text-slate-500">{u.persona.email}</div>
                        <div className="text-xs text-slate-400 tabular-nums">
                          {formatearRut(u.persona.rut)}
                        </div>
                        {otrasMembresias.length > 0 && (
                          <div className="text-[11px] text-blue-800 mt-0.5">
                            También en {otrosColegios.join(', ')}
                          </div>
                        )}
                      </td>
                      {esTodos && (
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {u.colegio.nombre}
                        </td>
                      )}
                      <td className="px-5 py-3 text-slate-600">{ETIQUETA_ROL[u.rol]}</td>
                      <td className="px-5 py-3">
                        <Badge className={COLOR_ESTADO[u.estado]}>
                          {ETIQUETA_ESTADO_USUARIO[u.estado]}
                        </Badge>
                        {u.persona.intentosFallidos > 0 && (
                          <div className="text-[11px] text-amber-700 mt-0.5">
                            {u.persona.intentosFallidos} intento(s) fallido(s)
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-500 text-xs">
                        {u.persona.ultimoAcceso ? formatearFecha(u.persona.ultimoAcceso) : 'Nunca'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {puedeTocar && (
                            <EditarUsuario
                              usuario={{
                                id: u.id,
                                nombre: u.persona.nombre,
                                rut: u.persona.rut,
                                email: u.persona.email,
                                rol: u.rol,
                              }}
                              rolesAsignables={rolesAsignablesPor(sesion.rol)}
                              esYo={esYo}
                              colegiosDisponibles={todosColegios.filter((c) => c.id !== u.colegioId)}
                              colegiosDeLaPersona={otrasMembresias.map((m) => m.colegioId)}
                              datosBloqueados={
                                otrosColegios.length > 0 && !esSuperadmin(sesion.rol)
                              }
                            />
                          )}
                          {!esYo && puedeTocar && (
                            <EliminarUsuario
                              usuarioId={u.id}
                              nombre={u.persona.nombre}
                              otrosColegios={otrosColegios}
                            />
                          )}
                          {!esYo && puedeTocar && (
                            <form
                              action={async () => {
                                'use server';
                                await cambiarEstadoUsuario(
                                  u.id,
                                  u.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO',
                                );
                              }}
                            >
                              <Button type="submit" variante="fantasma" tamano="sm">
                                {u.estado === 'ACTIVO' ? 'Desactivar' : 'Activar'}
                              </Button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="h-fit">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Nuevo usuario</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Se registrará en <strong className="text-slate-700">{colegioParaCrear?.nombre}</strong>.
              {otrosColegiosParaCrear.length > 0
                ? ' Si es administrador o directivo, puede marcar también otros colegios que usted administra.'
                : ' Para registrarlo en otro colegio, cámbiese primero de establecimiento.'}
            </p>
          </div>
          <div className="p-5">
            <FormUsuario
              rolesAsignables={rolesAsignablesPor(sesion.rol)}
              colegioActual={colegioParaCrear?.nombre ?? 'Este establecimiento'}
              colegioIdObjetivo={colegioParaCrear?.id}
              otrosColegios={otrosColegiosParaCrear}
            />
          </div>
        </Card>
      </div>
    </Contenedor>
  );
}
