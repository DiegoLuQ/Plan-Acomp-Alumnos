import type { Rol } from '@prisma/client';

import type { Sesion, getContexto } from '@/lib/session';
import { admiteVariosColegios, esSuperadmin, rolesAsignablesPor } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { hashearPassword, validarPassword } from '@/lib/pin';
import { normalizarRut, validarRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';

/*
 * Reglas de alta de un usuario en ESTE establecimiento, compartidas por el
 * formulario (`crearUsuario`) y la carga masiva. Viven fuera de `actions.ts`
 * porque un archivo 'use server' solo puede exportar funciones async públicas,
 * y estas no deben quedar expuestas como Server Actions.
 */

type TenantDb = Awaited<ReturnType<typeof getContexto>>['db'];

export interface DatosAlta {
  rut: string;
  nombre: string;
  email: string;
  rol: Rol;
  password: string;
}

export type PlanAlta =
  | { error: string }
  | { tipo: 'vincular'; personaId: string; nombre: string; datos: DatosAlta }
  /** La persona tuvo una cuenta en este colegio y fue eliminada: se reactiva. */
  | { tipo: 'restaurar'; usuarioId: string; personaId: string; nombre: string; datos: DatosAlta }
  | { tipo: 'nueva'; datos: DatosAlta };

/**
 * Decide qué hacer con un alta SIN escribir nada: vincular a una persona que ya
 * existe en la plataforma, crear una nueva, o rechazarla.
 *
 * 🔒 Dos reglas que no son negociables:
 *  - El rol SUPERADMIN solo lo puede otorgar otro SUPERADMIN. Sin esto, el
 *    ADMIN de cualquier colegio se fabricaría acceso a todos los demás.
 *  - Solo los roles directivos pueden pertenecer a varios establecimientos
 *    (ver `admiteVariosColegios`).
 */
/** Largo máximo del nombre completo de una persona. */
export const MAX_NOMBRE = 150;

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function planificarAlta(
  sesion: Sesion,
  db: TenantDb,
  entrada: DatosAlta,
): Promise<PlanAlta> {
  const datos: DatosAlta = {
    ...entrada,
    nombre: entrada.nombre.trim(),
    rut: normalizarRut(entrada.rut),
    email: entrada.email.trim().toLowerCase(),
  };
  const { rut, email, rol, password } = datos;

  // Mismas reglas que el formulario; la importación masiva entra por aquí también.
  if (!datos.nombre) return { error: 'Ingrese el nombre.' };
  if (datos.nombre.length > MAX_NOMBRE) {
    return { error: `El nombre puede tener a lo más ${MAX_NOMBRE} caracteres.` };
  }
  if (!validarRut(rut)) return { error: 'RUT inválido: el dígito verificador no corresponde.' };
  if (!FORMATO_CORREO.test(email)) return { error: 'Correo inválido: debe tener la forma nombre@dominio.cl.' };

  if (!rolesAsignablesPor(sesion.rol).includes(rol)) {
    return { error: 'No puede asignar ese rol.' };
  }

  // ¿Ya existe esta persona en la plataforma? Se busca por correo Y por RUT:
  // ambos son únicos globales y cualquiera de los dos identifica a la persona.
  const [porEmail, porRut] = await Promise.all([
    prisma.persona.findFirst({ where: { email } }),
    prisma.persona.findFirst({ where: { rut } }),
  ]);

  if (porEmail && porRut && porEmail.id !== porRut.id) {
    return {
      error: `El correo pertenece a ${porEmail.nombre} y el RUT a ${porRut.nombre}. Revise los datos.`,
    };
  }

  const existente = porEmail ?? porRut;

  if (existente) {
    if (existente.email !== email) {
      return { error: `El RUT ${rut} ya está registrado con el correo ${existente.email}.` };
    }
    if (existente.rut !== rut) {
      return { error: `El correo ${email} ya está registrado con el RUT ${existente.rut}.` };
    }

    const yaEnEsteColegio = await db.usuario.findFirst({
      where: { personaId: existente.id },
    });
    if (yaEnEsteColegio && !yaEnEsteColegio.deletedAt) {
      return { error: `${existente.nombre} ya tiene una cuenta en este establecimiento.` };
    }

    if (yaEnEsteColegio) {
      // Cuenta eliminada aquí: se restaura, pero la regla de un solo colegio
      // para los roles no directivos sigue valiendo.
      const enOtros = await prisma.usuario.count({
        where: { personaId: existente.id, deletedAt: null, colegioId: { not: sesion.colegioId } },
      });
      if (enOtros > 0 && !admiteVariosColegios(rol)) {
        return {
          error:
            `${existente.nombre} ya trabaja en otro establecimiento. Solo los roles de ` +
            'administración y Directivo pueden pertenecer a más de uno.',
        };
      }
      return {
        tipo: 'restaurar',
        usuarioId: yaEnEsteColegio.id,
        personaId: existente.id,
        nombre: existente.nombre,
        datos,
      };
    }

    if (!admiteVariosColegios(rol)) {
      return {
        error:
          `${existente.nombre} ya trabaja en otro establecimiento. Solo los roles de ` +
          'administración y Directivo pueden pertenecer a más de uno.',
      };
    }

    return { tipo: 'vincular', personaId: existente.id, nombre: existente.nombre, datos };
  }

  // Persona nueva: aquí sí hace falta una contraseña inicial.
  if (!password) return { error: 'Ingrese una contraseña inicial.' };
  const politica = validarPassword(password);
  if (!politica.valida) return { error: politica.error ?? 'Contraseña inválida.' };

  return { tipo: 'nueva', datos };
}

// ───────────────────── Alta en varios establecimientos ─────────────────────

export interface ColegioOpcion {
  id: string;
  nombre: string;
}

/**
 * Otros establecimientos (activos) en los que quien está en sesión puede dar de
 * alta a alguien desde aquí: aquellos donde ÉL MISMO es administrador vigente.
 * El SUPERADMIN, que ya puede entrar a cualquiera, los ve todos.
 *
 * 🔒 Es la regla que impide que el formulario se use para meter cuentas en un
 * colegio ajeno: la misma persona podría hacerlo cambiándose de establecimiento,
 * así que no amplía lo que ya podía hacer. Se recalcula en el servidor en cada
 * alta; lo que llegue del formulario se cruza contra esta lista.
 */
export async function colegiosAdministrablesPor(
  sesion: Sesion,
  excluirColegioId: string = sesion.colegioId,
): Promise<ColegioOpcion[]> {
  return prisma.colegio.findMany({
    where: {
      activo: true,
      id: { not: excluirColegioId },
      ...(esSuperadmin(sesion.rol)
        ? {}
        : {
            usuarios: {
              some: {
                personaId: sesion.personaId,
                deletedAt: null,
                estado: 'ACTIVO',
                rol: { in: ['ADMIN', 'SUPERADMIN'] },
              },
            },
          }),
    },
    orderBy: { nombre: 'asc' },
    select: { id: true, nombre: true },
  });
}

/**
 * Agrega (o restaura) la membresía de una persona ya creada en otro colegio.
 * Escribe con el cliente base a propósito: el cliente tenant está fijo en el
 * colegio de la sesión. Por eso SOLO se llama con un `colegioId` que salió de
 * `colegiosAdministrablesPor` — nunca directo del formulario.
 *
 * Devuelve 'creada' | 'restaurada' | 'existente' (ya era miembro: no se toca).
 */
export async function agregarMembresiaEnColegio(
  sesion: Sesion,
  colegioId: string,
  personaId: string,
  rol: Rol,
): Promise<'creada' | 'restaurada' | 'existente'> {
  const previa = await prisma.usuario.findFirst({ where: { colegioId, personaId } });
  if (previa && !previa.deletedAt) return 'existente';

  const membresia = previa
    ? await prisma.usuario.update({
        where: { id: previa.id },
        data: { deletedAt: null, estado: 'ACTIVO', rol },
      })
    : await prisma.usuario.create({ data: { colegioId, personaId, rol } });

  // El acto se audita en el colegio donde ocurre. El autor es la membresía de
  // quien lo hizo EN ESE colegio (la tiene: por eso pudo elegirlo).
  const autor = await prisma.usuario.findFirst({
    where: { colegioId, personaId: sesion.personaId, deletedAt: null },
    select: { id: true },
  });
  await registrarAuditoria({
    colegioId,
    usuarioId: autor?.id ?? null,
    accion: 'CREAR_USUARIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: {
      rol,
      origen: 'formulario',
      ...(previa ? { restaurada: true } : { vinculadaAPersonaExistente: true }),
      // Desde qué establecimiento y con qué membresía se hizo el alta.
      desdeColegioId: sesion.colegioId,
      desdeUsuarioId: sesion.usuarioId,
    },
  });

  return previa ? 'restaurada' : 'creada';
}

/**
 * Saca a una persona de otro colegio (borrado lógico de la membresía). Mismas
 * condiciones que `agregarMembresiaEnColegio`: el `colegioId` debe venir de
 * `colegiosAdministrablesPor`.
 *
 * Es soft delete y no borrado físico: en ese colegio pudo crear pautas o
 * registrar seguimientos, y su autoría tiene que sobrevivir.
 *
 * 🔒 Un ADMIN no saca a un SUPERADMIN de ningún colegio.
 */
export async function quitarMembresiaEnColegio(
  sesion: Sesion,
  colegioId: string,
  personaId: string,
): Promise<'quitada' | 'no-era-miembro' | 'protegida'> {
  const membresia = await prisma.usuario.findFirst({
    where: { colegioId, personaId, deletedAt: null },
  });
  if (!membresia) return 'no-era-miembro';
  if (membresia.rol === 'SUPERADMIN' && !esSuperadmin(sesion.rol)) return 'protegida';

  await prisma.usuario.update({
    where: { id: membresia.id },
    data: { deletedAt: new Date(), estado: 'INACTIVO' },
  });
  // Si era profesor jefe allí, el curso queda sin profesor jefe (igual que al eliminar).
  await prisma.curso.updateMany({
    where: { colegioId, profesorJefeId: membresia.id },
    data: { profesorJefeId: null },
  });

  const autor = await prisma.usuario.findFirst({
    where: { colegioId, personaId: sesion.personaId, deletedAt: null },
    select: { id: true },
  });
  await registrarAuditoria({
    colegioId,
    usuarioId: autor?.id ?? null,
    accion: 'ELIMINAR_USUARIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: {
      rol: membresia.rol,
      soloAcceso: true,
      desdeColegioId: sesion.colegioId,
      desdeUsuarioId: sesion.usuarioId,
    },
  });
  return 'quitada';
}

/** Ejecuta un plan ya validado por `planificarAlta` y lo audita. */
export async function ejecutarAlta(
  sesion: Sesion,
  db: TenantDb,
  plan: Exclude<PlanAlta, { error: string }>,
  origen: 'formulario' | 'importacion' = 'formulario',
  colegioIdObjetivo: string = sesion.colegioId,
): Promise<string> {
  const { nombre, email, rol, rut, password } = plan.datos;

  if (plan.tipo === 'restaurar') {
    // La contraseña y los datos de la persona se conservan: solo vuelve la membresía.
    await prisma.usuario.update({
      where: { id: plan.usuarioId },
      data: { deletedAt: null, estado: 'ACTIVO', rol },
    });
    await prisma.persona.update({ where: { id: plan.personaId }, data: { deletedAt: null } });

    await registrarAuditoria({
      colegioId: colegioIdObjetivo,
      usuarioId: sesion.usuarioId,
      accion: 'CREAR_USUARIO',
      entidad: 'Usuario',
      entidadId: plan.usuarioId,
      detalles: { restaurada: true, email, rol, origen },
    });
    return plan.usuarioId;
  }

  if (plan.tipo === 'vincular') {
    const membresia = await db.usuario.create({
      data: { colegioId: colegioIdObjetivo, personaId: plan.personaId, rol },
    });

    await registrarAuditoria({
      colegioId: colegioIdObjetivo,
      usuarioId: sesion.usuarioId,
      accion: 'CREAR_USUARIO',
      entidad: 'Usuario',
      entidadId: membresia.id,
      detalles: { vinculadaAPersonaExistente: true, email, rol, origen },
    });
    return membresia.id;
  }

  const membresia = await prisma.usuario.create({
    data: {
      // `connect` en vez de colegioId: Prisma no permite mezclar la forma
      // "unchecked" (ids sueltos) con una relación anidada en el mismo create.
      colegio: { connect: { id: colegioIdObjetivo } },
      rol,
      persona: {
        create: {
          rut,
          nombre,
          email,
          passwordHash: await hashearPassword(password),
          debeCambiarPassword: true,
        },
      },
    },
  });

  await registrarAuditoria({
    colegioId: colegioIdObjetivo,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_USUARIO',
    entidad: 'Usuario',
    entidadId: membresia.id,
    detalles: { nombre, email, rol, origen },
  });
  return membresia.id;
}
