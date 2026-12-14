'use server';

import { revalidatePath } from 'next/cache';
import { SeccionCompromiso } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';

interface CrearCompromisoInput {
  seccion: SeccionCompromiso;
  categoria?: string | null;
  texto: string;
  orden?: number;
}

export async function crearCompromisoCatalogo(data: CrearCompromisoInput) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'colegio.configurar');

  const texto = data.texto.trim();
  if (!texto) {
    return { ok: false, error: 'El texto del compromiso es obligatorio.' };
  }

  const nuevo = await db.compromisoCatalogo.create({
    data: {
      colegioId: sesion.colegioId,
      seccion: data.seccion,
      categoria: data.categoria?.trim() || null,
      texto,
      orden: data.orden ?? 0,
      activo: true,
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CONFIGURAR_COMPROMISOS',
    entidad: 'CompromisoCatalogo',
    entidadId: nuevo.id,
    detalles: { operacion: 'CREAR', seccion: data.seccion, texto },
  });

  revalidatePath('/admin/compromisos');
  return { ok: true, id: nuevo.id };
}

export async function actualizarCompromisoCatalogo(
  id: string,
  cambios: { texto?: string; categoria?: string | null; orden?: number; activo?: boolean },
) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'colegio.configurar');

  const compromiso = await db.compromisoCatalogo.findUnique({ where: { id } });
  if (!compromiso) {
    return { ok: false, error: 'El compromiso no existe.' };
  }

  await db.compromisoCatalogo.update({
    where: { id },
    data: {
      ...(cambios.texto !== undefined ? { texto: cambios.texto.trim() } : {}),
      ...(cambios.categoria !== undefined ? { categoria: cambios.categoria ? cambios.categoria.trim() : null } : {}),
      ...(cambios.orden !== undefined ? { orden: cambios.orden } : {}),
      ...(cambios.activo !== undefined ? { activo: cambios.activo } : {}),
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CONFIGURAR_COMPROMISOS',
    entidad: 'CompromisoCatalogo',
    entidadId: id,
    detalles: { operacion: 'ACTUALIZAR', cambios },
  });

  revalidatePath('/admin/compromisos');
  return { ok: true };
}

export async function eliminarCompromisoCatalogo(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { sesion, db } = await getContexto();
    exigir(sesion, 'colegio.configurar');

    await db.compromisoCatalogo.delete({ where: { id } });

    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CONFIGURAR_COMPROMISOS',
      entidad: 'CompromisoCatalogo',
      entidadId: id,
      detalles: { operacion: 'ELIMINAR' },
    });

    revalidatePath('/admin/compromisos');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Error al eliminar.' };
  }
}
