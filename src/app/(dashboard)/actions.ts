'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

import { prisma } from '@/lib/prisma';
import { COOKIE_PERIODO, COOKIE_SESION, MAX_EDAD_COOKIE_SESION, firmarSesion } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/audit';
import { esSuperadmin } from '@/lib/permisos';
import { exigirSesion } from '@/lib/session';

/**
 * Cambia el año escolar activo.
 *
 * 🔒 Valida que el período pertenezca al colegio de la sesión antes de aceptar
 * la cookie. Sin esta comprobación, manipular la cookie permitiría consultar
 * datos de otro establecimiento.
 */
export async function cambiarPeriodo(periodoId: string) {
  const sesion = await exigirSesion();

  const periodo = await prisma.periodoEscolar.findFirst({
    where: { id: periodoId, colegioId: sesion.colegioId },
    select: { id: true },
  });

  if (!periodo) {
    throw new Error('El año escolar seleccionado no pertenece a su establecimiento.');
  }

  cookies().set(COOKIE_PERIODO, periodo.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });

  revalidatePath('/', 'layout');
}


// ─────────────────── Cambio de establecimiento ───────────────────

export interface EstadoCambioColegio {
  error?: string;
}

/**
 * Traslada la sesión a otro establecimiento de la misma persona.
 *
 * Con identidad única (`Persona`) ya no hay una contraseña por colegio, así que
 * el cambio no vuelve a pedir credenciales: la sesión ya está autenticada y solo
 * se mueve de contexto. Lo que decide a dónde puede ir es la lista de
 * membresías, que es un dato del servidor y no del formulario.
 *
 * 🔒 Sigue habiendo UN SOLO colegio activo por request: se re-firma el JWT con
 * el `colegioId`, la membresía y el rol del destino. La extensión de Prisma se
 * construye con ese colegioId fijo y todo el aislamiento descansa en eso.
 *
 * Un SUPERADMIN puede entrar a cualquier establecimiento. Si todavía no tiene
 * membresía ahí, se le crea una: las claves foráneas del sistema (creador de
 * pauta, evaluador, auditoría) apuntan a `Usuario`, de modo que sin una fila en
 * el colegio de destino no podría registrar nada.
 */
export async function cambiarColegio(
  _prev: EstadoCambioColegio,
  formData: FormData,
): Promise<EstadoCambioColegio> {
  const sesion = await exigirSesion();
  const colegioId = String(formData.get('colegioId') ?? '');

  if (!colegioId) return { error: 'Seleccione el establecimiento.' };
  if (colegioId === sesion.colegioId) {
    return { error: 'Ya está trabajando en ese establecimiento.' };
  }

  const [persona, colegio] = await Promise.all([
    prisma.persona.findFirst({
      where: { id: sesion.personaId, deletedAt: null },
      select: { id: true, nombre: true, email: true, debeCambiarPassword: true },
    }),
    prisma.colegio.findFirst({ where: { id: colegioId, activo: true } }),
  ]);

  if (!persona || !colegio) return { error: 'No fue posible cambiar de establecimiento.' };

  let membresia = await prisma.usuario.findFirst({
    where: { colegioId, personaId: persona.id, deletedAt: null },
  });

  // APODERADO ya no tiene acceso a la plataforma (se retiró el portal de familias).
  if (
    membresia &&
    (membresia.estado === 'INACTIVO' || membresia.estado === 'SUSPENDIDO' || membresia.rol === 'APODERADO')
  ) {
    return { error: 'Su cuenta en ese establecimiento no está habilitada.' };
  }

  if (!membresia) {
    // Solo la plataforma entra donde no es miembro.
    if (!esSuperadmin(sesion.rol)) {
      return { error: 'No tiene acceso a ese establecimiento.' };
    }
    membresia = await prisma.usuario.create({
      data: { colegioId, personaId: persona.id, rol: 'SUPERADMIN', estado: 'ACTIVO' },
    });
  }

  const token = await firmarSesion({
    sub: membresia.id,
    personaId: persona.id,
    colegioId: membresia.colegioId,
    rol: membresia.rol,
    nombre: persona.nombre,
    email: persona.email,
    debeCambiarPassword: persona.debeCambiarPassword,
  });

  cookies().set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_EDAD_COOKIE_SESION,
  });

  // El año escolar de la cookie es del colegio anterior. `getPeriodoActivo` ya
  // descarta un período ajeno, pero se limpia igual para caer en el año activo
  // del destino en vez de arrastrar un id muerto.
  cookies().delete(COOKIE_PERIODO);

  await registrarAuditoria({
    colegioId: membresia.colegioId,
    usuarioId: membresia.id,
    accion: 'CAMBIAR_COLEGIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: { desdeColegioId: sesion.colegioId, desdeUsuarioId: sesion.usuarioId },
  });

  revalidatePath('/', 'layout');

  if (persona.debeCambiarPassword) redirect('/cambiar-password');
  redirect('/');
}
