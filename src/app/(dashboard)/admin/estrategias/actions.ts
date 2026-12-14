'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';

/**
 * Catálogo de estrategias del establecimiento.
 *
 * EstrategiaBase tiene `colegioId` nullable (null = catálogo oficial), así que
 * no está en MODELOS_TENANT: toda consulta aquí filtra el colegio a mano. Las
 * estrategias oficiales nunca se modifican desde un colegio; solo se ocultan
 * para él vía EstrategiaOculta.
 */

export interface ResultadoEstrategia {
  error?: string;
  exito?: string;
}

const esquemaTitulo = z
  .string()
  .trim()
  .min(3, 'La estrategia debe tener al menos 3 caracteres.')
  .max(500, 'La estrategia puede tener a lo más 500 caracteres.');

/** Estrategia propia del colegio de la sesión, o null. */
async function propiaDelColegio(id: string, colegioId: string) {
  return prisma.estrategiaBase.findFirst({ where: { id, colegioId } });
}

function revalidar() {
  revalidatePath('/admin/estrategias');
  revalidatePath('/pautas', 'layout');
}

export async function crearEstrategia(
  dimensionId: string,
  titulo: string,
): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaTitulo.safeParse(titulo);
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const dimension = await prisma.dimension.findFirst({ where: { id: dimensionId } });
  if (!dimension) return { error: 'La dimensión no existe.' };

  const duplicada = await prisma.estrategiaBase.findFirst({
    where: {
      dimensionId,
      titulo: parsed.data,
      OR: [{ colegioId: null }, { colegioId: sesion.colegioId }],
    },
  });
  if (duplicada) return { error: 'Ya existe una estrategia con ese texto en esta dimensión.' };

  // Las propias van después de las oficiales.
  const ultima = await prisma.estrategiaBase.aggregate({
    where: { dimensionId, OR: [{ colegioId: null }, { colegioId: sesion.colegioId }] },
    _max: { orden: true },
  });

  const creada = await prisma.estrategiaBase.create({
    data: {
      dimensionId,
      titulo: parsed.data,
      colegioId: sesion.colegioId,
      orden: (ultima._max.orden ?? 0) + 1,
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: creada.id,
    detalles: { dimension: dimension.codigo, titulo: creada.titulo },
  });

  revalidar();
  return { exito: 'Estrategia agregada.' };
}

export async function renombrarEstrategia(id: string, titulo: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaTitulo.safeParse(titulo);
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const actual = await propiaDelColegio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden modificar las estrategias propias del establecimiento.' };
  if (actual.titulo === parsed.data) return {};

  // Las pautas ya creadas conservan su propia copia del texto (EstrategiaPauta.titulo).
  await prisma.estrategiaBase.update({ where: { id }, data: { titulo: parsed.data } });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: id,
    detalles: { antes: actual.titulo, despues: parsed.data },
  });

  revalidar();
  return { exito: 'Estrategia actualizada.' };
}

export async function cambiarActivaEstrategia(
  id: string,
  activo: boolean,
): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const actual = await propiaDelColegio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden modificar las estrategias propias del establecimiento.' };

  await prisma.estrategiaBase.update({ where: { id }, data: { activo } });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: id,
    detalles: { titulo: actual.titulo, activo },
  });

  revalidar();
  return { exito: activo ? 'Estrategia reactivada.' : 'Estrategia desactivada.' };
}

/**
 * Borra una estrategia propia. Si alguna pauta ya la usa, se desactiva en vez
 * de borrarse: las pautas no perderían su texto (es un snapshot), pero sí el
 * vínculo al catálogo que permite la reportería agregada.
 */
export async function eliminarEstrategia(id: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const actual = await propiaDelColegio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden eliminar las estrategias propias del establecimiento.' };

  const usos = await prisma.estrategiaPauta.count({ where: { estrategiaBaseId: id } });

  if (usos > 0) {
    await prisma.estrategiaBase.update({ where: { id }, data: { activo: false } });
  } else {
    await prisma.estrategiaBase.delete({ where: { id } });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: id,
    detalles: { titulo: actual.titulo, usos, desactivada: usos > 0 },
  });

  revalidar();
  return {
    exito:
      usos > 0
        ? `La estrategia está en ${usos} pauta(s), así que se desactivó en lugar de eliminarse.`
        : 'Estrategia eliminada.',
  };
}

/** Oculta (o vuelve a mostrar) una estrategia del catálogo oficial solo para este colegio. */
export async function cambiarOcultaEstrategia(
  id: string,
  ocultar: boolean,
): Promise<ResultadoEstrategia> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const oficial = await prisma.estrategiaBase.findFirst({ where: { id, colegioId: null } });
  if (!oficial) return { error: 'La estrategia no pertenece al catálogo oficial.' };

  if (ocultar) {
    const yaOculta = await db.estrategiaOculta.findFirst({ where: { estrategiaBaseId: id } });
    if (!yaOculta) {
      await db.estrategiaOculta.create({
        // La extensión de tenant sobrescribe el colegioId con el de la sesión.
        data: { colegioId: sesion.colegioId, estrategiaBaseId: id },
      });
    }
  } else {
    await db.estrategiaOculta.deleteMany({ where: { estrategiaBaseId: id } });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'OCULTAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: id,
    detalles: { titulo: oficial.titulo, oculta: ocultar },
  });

  revalidar();
  return { exito: ocultar ? 'Estrategia oculta para su establecimiento.' : 'Estrategia visible nuevamente.' };
}

/**
 * "Editar" una estrategia oficial: el catálogo global no se toca, así que se
 * crea una copia propia con el texto nuevo, en la misma posición, y se oculta
 * la original solo para este colegio.
 */
export async function personalizarEstrategia(
  id: string,
  titulo: string,
): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaTitulo.safeParse(titulo);
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const oficial = await prisma.estrategiaBase.findFirst({ where: { id, colegioId: null } });
  if (!oficial) return { error: 'La estrategia no pertenece al catálogo oficial.' };
  if (oficial.titulo === parsed.data) return {};

  const duplicada = await prisma.estrategiaBase.findFirst({
    where: { dimensionId: oficial.dimensionId, titulo: parsed.data, colegioId: sesion.colegioId },
  });
  if (duplicada) return { error: 'Ya existe una estrategia propia con ese texto en esta dimensión.' };

  // EstrategiaOculta va con el cliente base dentro de la transacción; el
  // colegioId sale de la sesión, nunca del cliente.
  const copia = await prisma.$transaction(async (tx) => {
    const creada = await tx.estrategiaBase.create({
      data: {
        dimensionId: oficial.dimensionId,
        titulo: parsed.data,
        colegioId: sesion.colegioId,
        orden: oficial.orden,
      },
    });
    await tx.estrategiaOculta.upsert({
      where: { colegioId_estrategiaBaseId: { colegioId: sesion.colegioId, estrategiaBaseId: id } },
      update: {},
      create: { colegioId: sesion.colegioId, estrategiaBaseId: id },
    });
    return creada;
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_ESTRATEGIA',
    entidad: 'EstrategiaBase',
    entidadId: copia.id,
    detalles: { oficialId: id, antes: oficial.titulo, despues: parsed.data },
  });

  revalidar();
  return {
    exito: 'Se creó una versión propia con el texto nuevo y la oficial quedó oculta para su establecimiento.',
  };
}

// ────────────────────────────── Responsables ──────────────────────────────
//
// Mismo criterio que las estrategias: ResponsableCatalogo tiene colegioId
// nullable (null = oficial), no está en MODELOS_TENANT y se filtra a mano.

const esquemaNombreResponsable = z
  .string()
  .trim()
  .min(2, 'El responsable debe tener al menos 2 caracteres.')
  .max(100, 'El responsable puede tener a lo más 100 caracteres.');

async function responsablePropio(id: string, colegioId: string) {
  return prisma.responsableCatalogo.findFirst({ where: { id, colegioId } });
}

/** Un nombre no puede repetirse entre los oficiales y los propios del colegio. */
async function nombreResponsableOcupado(nombre: string, colegioId: string, excluirId?: string) {
  const existente = await prisma.responsableCatalogo.findFirst({
    where: {
      nombre,
      OR: [{ colegioId: null }, { colegioId }],
      ...(excluirId ? { id: { not: excluirId } } : {}),
    },
  });
  return Boolean(existente);
}

export async function crearResponsable(nombre: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaNombreResponsable.safeParse(nombre);
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  if (await nombreResponsableOcupado(parsed.data, sesion.colegioId)) {
    return { error: 'Ya existe un responsable con ese nombre.' };
  }

  const ultimo = await prisma.responsableCatalogo.aggregate({
    where: { OR: [{ colegioId: null }, { colegioId: sesion.colegioId }] },
    _max: { orden: true },
  });

  const creado = await prisma.responsableCatalogo.create({
    data: {
      nombre: parsed.data,
      colegioId: sesion.colegioId,
      orden: (ultimo._max.orden ?? 0) + 1,
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: creado.id,
    detalles: { nombre: creado.nombre },
  });

  revalidar();
  return { exito: 'Responsable agregado.' };
}

export async function renombrarResponsable(id: string, nombre: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaNombreResponsable.safeParse(nombre);
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const actual = await responsablePropio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden modificar los responsables propios del establecimiento.' };
  if (actual.nombre === parsed.data) return {};
  if (await nombreResponsableOcupado(parsed.data, sesion.colegioId, id)) {
    return { error: 'Ya existe un responsable con ese nombre.' };
  }

  // A diferencia de las estrategias, la pauta no guarda copia del nombre del
  // responsable: el cambio se ve también en las pautas que ya lo usan.
  await prisma.responsableCatalogo.update({ where: { id }, data: { nombre: parsed.data } });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: id,
    detalles: { antes: actual.nombre, despues: parsed.data },
  });

  revalidar();
  return { exito: 'Responsable actualizado.' };
}

export async function cambiarActivoResponsable(id: string, activo: boolean): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const actual = await responsablePropio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden modificar los responsables propios del establecimiento.' };

  await prisma.responsableCatalogo.update({ where: { id }, data: { activo } });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: id,
    detalles: { nombre: actual.nombre, activo },
  });

  revalidar();
  return { exito: activo ? 'Responsable reactivado.' : 'Responsable desactivado.' };
}

/**
 * Borra un responsable propio. Si ya está asignado en alguna pauta se
 * desactiva: borrarlo eliminaría en cascada esas asignaciones.
 */
export async function eliminarResponsable(id: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const actual = await responsablePropio(id, sesion.colegioId);
  if (!actual) return { error: 'Solo se pueden eliminar los responsables propios del establecimiento.' };

  const usos = await prisma.estrategiaResponsable.count({ where: { responsableId: id } });

  if (usos > 0) {
    await prisma.responsableCatalogo.update({ where: { id }, data: { activo: false } });
  } else {
    await prisma.responsableCatalogo.delete({ where: { id } });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: id,
    detalles: { nombre: actual.nombre, usos, desactivado: usos > 0 },
  });

  revalidar();
  return {
    exito:
      usos > 0
        ? `El responsable está asignado en ${usos} estrategia(s) de pautas, así que se desactivó en lugar de eliminarse.`
        : 'Responsable eliminado.',
  };
}

/** Oculta (o vuelve a mostrar) un responsable oficial solo para este colegio. */
export async function cambiarOcultoResponsable(id: string, ocultar: boolean): Promise<ResultadoEstrategia> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const oficial = await prisma.responsableCatalogo.findFirst({ where: { id, colegioId: null } });
  if (!oficial) return { error: 'El responsable no pertenece al catálogo oficial.' };

  if (ocultar) {
    const yaOculto = await db.responsableOculto.findFirst({ where: { responsableId: id } });
    if (!yaOculto) {
      await db.responsableOculto.create({
        // La extensión de tenant sobrescribe el colegioId con el de la sesión.
        data: { colegioId: sesion.colegioId, responsableId: id },
      });
    }
  } else {
    await db.responsableOculto.deleteMany({ where: { responsableId: id } });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'OCULTAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: id,
    detalles: { nombre: oficial.nombre, oculto: ocultar },
  });

  revalidar();
  return { exito: ocultar ? 'Responsable oculto para su establecimiento.' : 'Responsable visible nuevamente.' };
}

/**
 * "Editar" un responsable oficial: se crea uno propio con el nombre nuevo, en
 * la misma posición, y se oculta el oficial solo para este colegio. Las pautas
 * que ya lo tenían asignado conservan el oficial.
 */
export async function personalizarResponsable(id: string, nombre: string): Promise<ResultadoEstrategia> {
  const { sesion } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');

  const parsed = esquemaNombreResponsable.safeParse(nombre);
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const oficial = await prisma.responsableCatalogo.findFirst({ where: { id, colegioId: null } });
  if (!oficial) return { error: 'El responsable no pertenece al catálogo oficial.' };
  if (oficial.nombre === parsed.data) return {};
  if (await nombreResponsableOcupado(parsed.data, sesion.colegioId)) {
    return { error: 'Ya existe un responsable con ese nombre.' };
  }

  // ResponsableOculto va con el cliente base dentro de la transacción; el
  // colegioId sale de la sesión, nunca del cliente.
  const copia = await prisma.$transaction(async (tx) => {
    const creado = await tx.responsableCatalogo.create({
      data: {
        nombre: parsed.data,
        colegioId: sesion.colegioId,
        orden: oficial.orden,
        // Renombrar "Profesor Jefe" no cambia quién es: sigue tomando el correo del curso.
        esProfesorJefe: oficial.esProfesorJefe,
      },
    });
    // El correo que el colegio ya tenía configurado pasa a la versión propia.
    const contacto = await tx.responsableContacto.findFirst({
      where: { colegioId: sesion.colegioId, responsableId: id },
    });
    if (contacto) {
      await tx.responsableContacto.create({
        data: { colegioId: sesion.colegioId, responsableId: creado.id, email: contacto.email },
      });
    }
    await tx.responsableOculto.upsert({
      where: { colegioId_responsableId: { colegioId: sesion.colegioId, responsableId: id } },
      update: {},
      create: { colegioId: sesion.colegioId, responsableId: id },
    });
    return creado;
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: copia.id,
    detalles: { oficialId: id, antes: oficial.nombre, despues: parsed.data },
  });

  revalidar();
  return {
    exito: 'Se creó un responsable propio con el nombre nuevo y el oficial quedó oculto para su establecimiento.',
  };
}

// ─────────────────────────── Correo de responsables ───────────────────────────
//
// Cada colegio configura el correo de sus responsables (uno por responsable),
// sean oficiales o propios: va en ResponsableContacto, modelo tenant, porque el
// "UTP" oficial es una sola fila para todos los colegios. "Profesor Jefe" no se
// configura: se toma del curso del estudiante (ver src/lib/responsables.ts).

const esquemaCorreoResponsable = z.union([
  z.literal(''),
  z.string().trim().toLowerCase().email('Ingrese un correo válido.').max(191, 'El correo es demasiado largo.'),
]);

/**
 * Guarda (o borra, si llega vacío) el correo de un responsable en este colegio.
 * 🔒 Solo administración: además de `catalogo.gestionar` (delegable a otros
 * roles desde /admin/roles), exige ser ADMIN o SUPERADMIN.
 */
export async function guardarCorreoResponsable(id: string, email: string): Promise<ResultadoEstrategia> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'catalogo.gestionar');
  if (sesion.rol !== 'ADMIN' && sesion.rol !== 'SUPERADMIN') {
    throw new Error('Solo administración puede configurar el correo de los responsables.');
  }

  const parsed = esquemaCorreoResponsable.safeParse(email.trim());
  if (!parsed.success) return { error: parsed.error.errors[0].message };
  const nuevo = parsed.data;

  // Oficial o propio de ESTE colegio; nunca uno propio de otro.
  const responsable = await prisma.responsableCatalogo.findFirst({
    where: { id, OR: [{ colegioId: null }, { colegioId: sesion.colegioId }] },
    select: { id: true, nombre: true, esProfesorJefe: true },
  });
  if (!responsable) return { error: 'El responsable no existe en su establecimiento.' };
  if (responsable.esProfesorJefe) {
    return { error: 'El correo del Profesor Jefe se toma automáticamente del curso del estudiante.' };
  }

  const anterior = await db.responsableContacto.findFirst({ where: { responsableId: id } });
  if ((anterior?.email ?? '') === nuevo) return {};

  if (nuevo) {
    // El colegioId de la clave sale de la sesión, nunca del cliente.
    await prisma.responsableContacto.upsert({
      where: { colegioId_responsableId: { colegioId: sesion.colegioId, responsableId: id } },
      update: { email: nuevo },
      create: { colegioId: sesion.colegioId, responsableId: id, email: nuevo },
    });
  } else {
    await db.responsableContacto.deleteMany({ where: { responsableId: id } });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_RESPONSABLE',
    entidad: 'ResponsableCatalogo',
    entidadId: id,
    detalles: { nombre: responsable.nombre, correoAntes: anterior?.email ?? null, correoDespues: nuevo || null },
  });

  revalidar();
  return { exito: nuevo ? `Correo de ${responsable.nombre} guardado.` : `Se quitó el correo de ${responsable.nombre}.` };
}
