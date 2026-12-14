'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { EstadoUsuario, Rol } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { admiteVariosColegios, esSuperadmin, exigir, rolesAsignablesPor } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { hashearPassword, validarPassword } from '@/lib/pin';
import { normalizarRut, validarRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';
import { prismaParaTenant } from '@/lib/prisma-tenant';
import {
  agregarMembresiaEnColegio,
  colegiosAdministrablesPor,
  ejecutarAlta,
  MAX_NOMBRE,
  planificarAlta,
  quitarMembresiaEnColegio,
  type ColegioOpcion,
} from './alta';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

const esquema = z.object({
  rut: z.string().trim().refine(validarRut, 'RUT inválido: el dígito verificador no corresponde.'),
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingrese el nombre.')
    .max(MAX_NOMBRE, `El nombre puede tener a lo más ${MAX_NOMBRE} caracteres.`),
  email: z.string().trim().email('Correo inválido.'),
  rol: z.nativeEnum(Rol),
  password: z.string().optional(),
});

/**
 * Da de alta a alguien en ESTE establecimiento.
 *
 * Si el correo ya existe en la plataforma, no se crea una persona nueva: se le
 * agrega una membresía en este colegio, conservando su contraseña. Así es como
 * una misma persona termina trabajando en dos establecimientos. Las reglas (y
 * sus dos candados de seguridad) viven en `planificarAlta`.
 */
export async function crearUsuario(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  const colegioSolicitado = String(formData.get('colegioId') ?? '').trim();
  const colegioIdObjetivo = colegioSolicitado || sesion.colegioId;
  if (colegioIdObjetivo !== sesion.colegioId) {
    const permitidos = await colegiosAdministrablesPor(sesion);
    if (!permitidos.some((c) => c.id === colegioIdObjetivo)) {
      return { error: 'No tiene permisos para registrar usuarios en ese establecimiento.' };
    }
  }
  const dbObjetivo = colegioIdObjetivo === sesion.colegioId ? db : prismaParaTenant(prisma, colegioIdObjetivo);

  const parsed = esquema.safeParse({
    rut: formData.get('rut'),
    nombre: formData.get('nombre'),
    email: formData.get('email'),
    rol: formData.get('rol'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  // Otros colegios donde también debe quedar registrado (solo roles de
  // administración). 🔒 Se cruzan contra los que quien opera administra: un id
  // que no esté en esa lista se rechaza, no se ignora en silencio.
  const pedidos = Array.from(new Set(formData.getAll('colegiosAdicionales').map(String))).filter(
    (id) => id && id !== colegioIdObjetivo,
  );
  let adicionales: ColegioOpcion[] = [];
  if (pedidos.length > 0) {
    if (!admiteVariosColegios(parsed.data.rol)) {
      return { error: 'Solo los roles de administración y Directivo pueden pertenecer a más de un establecimiento.' };
    }
    const permitidos = await colegiosAdministrablesPor(sesion, colegioIdObjetivo);
    adicionales = permitidos.filter((c) => pedidos.includes(c.id));
    if (adicionales.length !== pedidos.length) {
      return { error: 'No puede registrar usuarios en uno de los establecimientos seleccionados.' };
    }
  }

  const plan = await planificarAlta(sesion, dbObjetivo, {
    ...parsed.data,
    password: parsed.data.password ?? '',
  });
  if ('error' in plan) return { error: plan.error };

  const usuarioId = await ejecutarAlta(sesion, dbObjetivo, plan, 'formulario', colegioIdObjetivo);

  // El alta principal cae en el colegio seleccionado; se nombra para que no haya duda.
  const colegio = await prisma.colegio.findFirst({
    where: { id: colegioIdObjetivo },
    select: { nombre: true },
  });
  const donde = colegio?.nombre ?? 'este establecimiento';

  // Membresías en los demás colegios elegidos, con el mismo rol y la misma persona.
  let extra = '';
  if (adicionales.length > 0) {
    const { personaId } = await prisma.usuario.findFirstOrThrow({
      where: { id: usuarioId },
      select: { personaId: true },
    });
    const agregados: string[] = [];
    const yaEstaba: string[] = [];
    for (const c of adicionales) {
      const r = await agregarMembresiaEnColegio(sesion, c.id, personaId, parsed.data.rol);
      (r === 'existente' ? yaEstaba : agregados).push(c.nombre);
    }
    if (agregados.length) extra += ` También quedó registrado en ${agregados.join(', ')}.`;
    if (yaEstaba.length) extra += ` Ya tenía cuenta en ${yaEstaba.join(', ')} (no se modificó).`;
  }

  revalidatePath('/admin/usuarios');
  if (plan.tipo === 'restaurar') {
    return { exito: `Se restauró la cuenta de ${plan.nombre} en ${donde}. Ingresa con la contraseña que ya tenía.${extra}` };
  }
  return plan.tipo === 'vincular'
    ? { exito: `${plan.nombre} fue agregado a ${donde}. Ingresa con la contraseña que ya usa.${extra}` }
    : { exito: `Usuario ${plan.datos.nombre} creado en ${donde}. Deberá cambiar su contraseña al primer ingreso.${extra}` };
}

export async function cambiarEstadoUsuario(usuarioId: string, estado: EstadoUsuario) {
  const { sesion } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  if (usuarioId === sesion.usuarioId) {
    throw new Error('No puede cambiar el estado de su propia cuenta.');
  }

  const membresia = await prisma.usuario.findFirst({
    where: { id: usuarioId, deletedAt: null },
    include: { persona: { select: { nombre: true } } },
  });
  if (!membresia) throw new Error('Usuario no encontrado.');

  if (membresia.colegioId !== sesion.colegioId) {
    const permitidos = await colegiosAdministrablesPor(sesion);
    if (!permitidos.some((c) => c.id === membresia.colegioId)) {
      throw new Error('No tiene permisos sobre ese establecimiento.');
    }
  }

  // 🔒 Un ADMIN no desactiva a la plataforma.
  if (membresia.rol === 'SUPERADMIN' && sesion.rol !== 'SUPERADMIN') {
    throw new Error('No tiene permisos para modificar esa cuenta.');
  }

  await prisma.usuario.update({
    where: { id: usuarioId },
    data: { estado },
  });

  // El bloqueo por intentos fallidos vive en la persona, no en la membresía.
  if (estado === 'ACTIVO') {
    await prisma.persona.update({
      where: { id: membresia.personaId },
      data: { intentosFallidos: 0, bloqueadoHasta: null },
    });
  }

  await registrarAuditoria({
    colegioId: membresia.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CAMBIAR_ESTADO_USUARIO',
    entidad: 'Usuario',
    entidadId: usuarioId,
    detalles: {
      persona: membresia.persona.nombre,
      estadoAnterior: membresia.estado,
      estadoNuevo: estado,
    },
  });

  revalidatePath('/admin/usuarios');
}

// ────────────────────────────── Editar y eliminar ──────────────────────────────

const esquemaEdicion = esquema.extend({ usuarioId: z.string().min(1) });

/**
 * Edita una cuenta de ESTE establecimiento.
 *
 * El rol es de la membresía y se puede cambiar siempre (con las reglas de
 * siempre). Nombre, RUT, correo y contraseña son de la PERSONA y valen en todos
 * los colegios donde trabaja: 🔒 un ADMIN solo puede cambiarlos si la persona
 * trabaja únicamente aquí. Si no, el administrador de un colegio podría cambiar
 * el correo o la clave de alguien de otro colegio y quedarse con su cuenta.
 */
export async function editarUsuario(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const { sesion } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  const parsed = esquemaEdicion.safeParse({
    usuarioId: formData.get('usuarioId'),
    rut: formData.get('rut'),
    nombre: formData.get('nombre'),
    email: formData.get('email'),
    rol: formData.get('rol'),
    password: formData.get('password') || undefined,
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  const { usuarioId, rol } = parsed.data;
  const nombre = parsed.data.nombre.trim();
  const rut = normalizarRut(parsed.data.rut);
  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password?.trim() ?? '';

  const membresia = await prisma.usuario.findFirst({
    where: { id: usuarioId, deletedAt: null },
    include: { persona: true },
  });
  if (!membresia) return { error: 'Usuario no encontrado.' };

  if (membresia.colegioId !== sesion.colegioId) {
    const permitidos = await colegiosAdministrablesPor(sesion);
    if (!permitidos.some((c) => c.id === membresia.colegioId)) {
      return { error: 'No tiene permisos sobre ese establecimiento.' };
    }
  }

  // 🔒 Un ADMIN no modifica a la plataforma.
  if (membresia.rol === 'SUPERADMIN' && !esSuperadmin(sesion.rol)) {
    return { error: 'No tiene permisos para modificar esa cuenta.' };
  }

  const esYo = membresia.id === sesion.usuarioId;
  if (rol !== membresia.rol) {
    if (esYo) return { error: 'No puede cambiar su propio rol.' };
    if (!rolesAsignablesPor(sesion.rol).includes(rol)) return { error: 'No puede asignar ese rol.' };
  }

  const otrosColegios = await prisma.usuario.count({
    where: { personaId: membresia.personaId, deletedAt: null, colegioId: { not: membresia.colegioId } },
  });

  // Establecimientos adicionales. Solo se tocan si el formulario mostró los
  // checkbox (`gestionaColegios`): si no, un rol que no los admite borraría en
  // silencio todas las demás membresías.
  // 🔒 Solo entre los colegios que quien opera administra; cualquier otro id se rechaza.
  let agregar: ColegioOpcion[] = [];
  let quitar: ColegioOpcion[] = [];
  if (formData.get('gestionaColegios') === '1') {
    if (esYo) return { error: 'No puede cambiar sus propios establecimientos desde aquí.' };
    const permitidos = await colegiosAdministrablesPor(sesion, membresia.colegioId);
    const marcados = new Set(formData.getAll('colegiosAdicionales').map(String));
    if ([...marcados].some((id) => !permitidos.some((c) => c.id === id))) {
      return { error: 'No puede registrar usuarios en uno de los establecimientos seleccionados.' };
    }
    const actuales = new Set(
      (
        await prisma.usuario.findMany({
          where: {
            personaId: membresia.personaId,
            deletedAt: null,
            colegioId: { in: permitidos.map((c) => c.id) },
          },
          select: { colegioId: true },
        })
      ).map((m) => m.colegioId),
    );
    agregar = permitidos.filter((c) => marcados.has(c.id) && !actuales.has(c.id));
    quitar = permitidos.filter((c) => !marcados.has(c.id) && actuales.has(c.id));
  }
  const otrosColegiosFinal = otrosColegios + agregar.length - quitar.length;

  if (otrosColegiosFinal > 0 && !admiteVariosColegios(rol)) {
    return {
      error: 'Esta persona también trabaja en otro establecimiento: solo puede tener un rol de administración o Directivo.',
    };
  }

  const persona = membresia.persona;
  const cambiaPersona =
    nombre !== persona.nombre || rut !== persona.rut || email !== persona.email || Boolean(password);

  if (cambiaPersona && otrosColegios > 0 && !esSuperadmin(sesion.rol)) {
    return {
      error:
        'Esta persona también trabaja en otro establecimiento, así que sus datos personales y su ' +
        'contraseña solo los puede cambiar ella misma o un superadministrador. Aquí puede cambiar su rol.',
    };
  }
  if (password && esYo) {
    return { error: 'Para cambiar su propia contraseña use la opción "Cambiar contraseña".' };
  }
  if (password) {
    const politica = validarPassword(password);
    if (!politica.valida) return { error: politica.error ?? 'Contraseña inválida.' };
  }

  // RUT y correo son únicos en toda la plataforma.
  if (rut !== persona.rut && (await prisma.persona.findFirst({ where: { rut, id: { not: persona.id } } }))) {
    return { error: `El RUT ${rut} ya pertenece a otra persona registrada.` };
  }
  if (email !== persona.email && (await prisma.persona.findFirst({ where: { email, id: { not: persona.id } } }))) {
    return { error: `El correo ${email} ya pertenece a otra persona registrada.` };
  }

  await prisma.$transaction(async (tx) => {
    if (rol !== membresia.rol) {
      await tx.usuario.update({ where: { id: membresia.id }, data: { rol } });
    }
    if (cambiaPersona) {
      await tx.persona.update({
        where: { id: persona.id },
        data: {
          nombre,
          rut,
          email,
          // Una contraseña puesta por otro es provisoria: se exige cambiarla al entrar.
          ...(password
            ? {
                passwordHash: await hashearPassword(password),
                debeCambiarPassword: true,
                intentosFallidos: 0,
                bloqueadoHasta: null,
              }
            : {}),
        },
      });
    }
  });

  await registrarAuditoria({
    colegioId: membresia.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_USUARIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: {
      ...(rol !== membresia.rol ? { rol: { antes: membresia.rol, despues: rol } } : {}),
      ...(nombre !== persona.nombre ? { nombre: { antes: persona.nombre, despues: nombre } } : {}),
      ...(rut !== persona.rut ? { rut: { antes: persona.rut, despues: rut } } : {}),
      ...(email !== persona.email ? { email: { antes: persona.email, despues: email } } : {}),
      ...(password ? { passwordRestablecida: true } : {}),
    },
  });

  // Membresías en otros colegios: las nuevas con el rol elegido aquí; las que se
  // desmarcan, borrado lógico (conserva la autoría de lo que hizo allí).
  const noQuitados: string[] = [];
  for (const c of agregar) {
    await agregarMembresiaEnColegio(sesion, c.id, membresia.personaId, rol);
  }
  for (const c of quitar) {
    const r = await quitarMembresiaEnColegio(sesion, c.id, membresia.personaId);
    if (r === 'protegida') noQuitados.push(c.nombre);
  }

  let extra = '';
  if (agregar.length) extra += ` Agregado a ${agregar.map((c) => c.nombre).join(', ')}.`;
  const quitados = quitar.filter((c) => !noQuitados.includes(c.nombre));
  if (quitados.length) extra += ` Ya no tiene acceso a ${quitados.map((c) => c.nombre).join(', ')}.`;
  if (noQuitados.length) {
    extra += ` No se quitó de ${noQuitados.join(', ')}: allí es superadministrador.`;
  }

  revalidatePath('/admin/usuarios');
  return {
    exito:
      (password
        ? `Se actualizó a ${nombre}. Deberá cambiar la contraseña provisoria al ingresar.`
        : `Se actualizó a ${nombre}.`) + extra,
  };
}

/**
 * Quita a alguien de ESTE establecimiento.
 *
 * Si la cuenta no tiene historial, se borra de verdad: la fila `Usuario` y,
 * si la persona no tiene cuentas en otros colegios, también su `Persona`.
 *
 * Si tiene historial (pautas creadas, seguimientos registrados o una promoción
 * ejecutada), esas tablas la referencian con `onDelete: Restrict`: borrarla
 * obligaría a borrar registros pedagógicos que el Decreto 67 exige conservar.
 * En ese caso se hace soft delete y la autoría se mantiene. Si se la vuelve a
 * registrar con el mismo correo, la cuenta se restaura.
 */
export async function eliminarUsuario(usuarioId: string): Promise<EstadoAccion> {
  const { sesion } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  if (usuarioId === sesion.usuarioId) return { error: 'No puede eliminar su propia cuenta.' };

  const membresia = await prisma.usuario.findFirst({
    where: { id: usuarioId, deletedAt: null },
    include: { persona: { select: { nombre: true, email: true } } },
  });
  if (!membresia) return { error: 'Usuario no encontrado.' };

  if (membresia.colegioId !== sesion.colegioId) {
    const permitidos = await colegiosAdministrablesPor(sesion);
    if (!permitidos.some((c) => c.id === membresia.colegioId)) {
      return { error: 'No tiene permisos sobre ese establecimiento.' };
    }
  }

  if (membresia.rol === 'SUPERADMIN' && !esSuperadmin(sesion.rol)) {
    return { error: 'No tiene permisos para eliminar esa cuenta.' };
  }

  const [pautas, seguimientos, promociones] = await Promise.all([
    prisma.pautaAcompanamiento.count({ where: { creadorId: membresia.id } }),
    prisma.seguimientoEstrategia.count({ where: { evaluadorId: membresia.id } }),
    prisma.procesoPromocion.count({ where: { ejecutadoPorId: membresia.id } }),
  ]);
  const conHistorial = pautas + seguimientos + promociones > 0;

  const personaBorrada = await prisma.$transaction(async (tx) => {
    // Un profesor jefe eliminado no debe seguir figurando en los cursos.
    await tx.curso.updateMany({
      where: { colegioId: membresia.colegioId, profesorJefeId: membresia.id },
      data: { profesorJefeId: null },
    });

    if (conHistorial) {
      await tx.usuario.update({
        where: { id: membresia.id },
        data: { deletedAt: new Date(), estado: 'INACTIVO' },
      });
      return false;
    }

    // Co-autorías, PIN generados y vínculo de apoderado se limpian por cascada o SetNull.
    await tx.usuario.delete({ where: { id: membresia.id } });
    const quedan = await tx.usuario.count({ where: { personaId: membresia.personaId } });
    if (quedan === 0) {
      await tx.persona.delete({ where: { id: membresia.personaId } });
      return true;
    }
    return false;
  });

  // LogAuditoria no tiene FK a propósito: este registro sobrevive al borrado.
  await registrarAuditoria({
    colegioId: membresia.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_USUARIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: {
      persona: membresia.persona.nombre,
      email: membresia.persona.email,
      rol: membresia.rol,
      borradoDefinitivo: !conHistorial,
      personaBorrada,
      ...(conHistorial ? { pautas, seguimientos, promociones } : {}),
    },
  });

  revalidatePath('/admin/usuarios');
  if (conHistorial) {
    return {
      exito:
        `${membresia.persona.nombre} ya no tiene acceso a este establecimiento. No se borró de la ` +
        `base porque figura como autor de ${pautas} pauta(s), ${seguimientos} seguimiento(s) y ` +
        `${promociones} promoción(es), que deben conservarse.`,
    };
  }
  return {
    exito: personaBorrada
      ? `${membresia.persona.nombre} fue eliminado por completo.`
      : `${membresia.persona.nombre} fue eliminado de este establecimiento; conserva su cuenta en otros colegios.`,
  };
}
