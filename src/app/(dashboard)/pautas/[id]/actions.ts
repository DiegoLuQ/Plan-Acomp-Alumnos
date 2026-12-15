'use server';

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getContexto } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { DIR_DOCUMENTOS, resolverRutaStorage } from '@/lib/storage';
import { EstadoPauta, Prisma, TipoDocumentoPauta } from '@prisma/client';
import { ETIQUETA_ESTADO_PAUTA } from '@/lib/utils';
import {
  CASILLEROS_DOCUMENTO,
  ETIQUETA_TIPO_DOCUMENTO,
  MAX_BYTES_DOCUMENTO,
  MAX_MB_DOCUMENTO,
  estrategiaCerrada,
  puedeGestionarDocumentos,
} from '../permisos-pauta';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

/** Firma de todo PDF: los primeros bytes son "%PDF-". La extensión sola no prueba nada. */
function esPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length > 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

/** Pauta del tenant con lo necesario para autorizar cambios en sus documentos. */
async function pautaParaDocumentos(pautaId: string) {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.finalizar');

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: pautaId, deletedAt: null },
    include: {
      coCreadores: true,
      periodo: { select: { cerrado: true, anio: true } },
      _count: { select: { estrategiasSeleccionadas: true, documentos: true } },
    },
  });
  if (!pauta) return { error: 'Pauta no encontrada.' } as const;
  if (pauta.periodo.cerrado) return { error: `El año ${pauta.periodo.anio} está cerrado.` } as const;
  if (pauta.estado === 'ARCHIVADA') return { error: 'La pauta está archivada.' } as const;
  if (!puedeGestionarDocumentos(pauta, sesion.usuarioId, sesion.rol)) {
    return { error: 'No tiene permisos para gestionar los documentos de esta pauta.' } as const;
  }
  return { sesion, db, pauta } as const;
}

/** Estado actual de cada estrategia de la pauta: el de su última anotación (null = sin anotaciones). */
async function estadosEstrategias(pautaId: string, cliente: Prisma.TransactionClient = prisma) {
  const estrategias = await cliente.estrategiaPauta.findMany({
    where: { pautaId },
    select: {
      seguimientos: { orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: 1, select: { estado: true } },
    },
  });
  return estrategias.map((e) => e.seguimientos[0]?.estado ?? null);
}

/**
 * Sube UN documento firmado a su casillero (pauta firmada, carta firmada o
 * cierre del plan). Es lo único que FINALIZA una pauta, y solo cuando:
 *  - están los tres casilleros completos, y
 *  - todas las estrategias están cerradas (Cumplida, No cumplida o Descartada).
 * El cierre del plan no se acepta mientras quede alguna estrategia abierta.
 *
 * Exige que la pauta esté ELABORADA (carta guardada).
 */
export async function subirDocumentosPauta(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const pautaId = z.string().uuid().safeParse(formData.get('pautaId'));
  if (!pautaId.success) return { error: 'Pauta inválida.' };
  const tipo = z.nativeEnum(TipoDocumentoPauta).safeParse(formData.get('tipo'));
  if (!tipo.success) return { error: 'Indique qué documento está subiendo.' };
  const etiqueta = ETIQUETA_TIPO_DOCUMENTO[tipo.data];

  const ctx = await pautaParaDocumentos(pautaId.data);
  if ('error' in ctx) return { error: ctx.error };
  const { sesion, db, pauta } = ctx;

  if (pauta.estado !== 'ELABORADA' && pauta.estado !== 'FINALIZADA') {
    return { error: 'Primero guarde la carta de compromiso: la pauta debe estar elaborada antes de subir los documentos firmados.' };
  }
  if (!pauta.objetivoGeneral.trim()) {
    return { error: 'La pauta no tiene objetivo general registrado.' };
  }
  if (pauta._count.estrategiasSeleccionadas === 0) {
    return { error: 'La pauta no tiene estrategias seleccionadas.' };
  }

  const ocupado = await db.documentoPauta.findFirst({
    where: { pautaId: pauta.id, tipo: tipo.data },
    select: { id: true },
  });
  if (ocupado) return { error: `Ya hay un documento en "${etiqueta}". Elimínelo para subir otro.` };

  if (tipo.data === 'CIERRE_PLAN') {
    const abiertas = (await estadosEstrategias(pauta.id)).filter((e) => !estrategiaCerrada(e)).length;
    if (abiertas > 0) {
      return {
        error: `Aún hay ${abiertas} estrategia(s) sin finalizar. Registre en la bitácora su cierre (Cumplida, No cumplida o Descartada) antes de subir el cierre del plan.`,
      };
    }
  }

  const archivo = formData.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) return { error: 'Seleccione un archivo PDF.' };
  if (archivo.size > MAX_BYTES_DOCUMENTO) {
    return { error: `"${archivo.name}" pesa más de ${MAX_MB_DOCUMENTO} MB. Comprima el PDF y vuelva a intentarlo.` };
  }
  const contenido = Buffer.from(await archivo.arrayBuffer());
  if (!esPdf(contenido)) return { error: `"${archivo.name}" no es un archivo PDF.` };
  // Solo el nombre visible; nunca se usa como ruta.
  const nombreArchivo = (archivo.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'documento.pdf').slice(0, 180);

  await fs.mkdir(DIR_DOCUMENTOS, { recursive: true });
  const archivoDisco = `${crypto.randomUUID()}.pdf`;
  const rutaRelativa = `documentos/${archivoDisco}`;
  const rutaAbsoluta = path.join(DIR_DOCUMENTOS, archivoDisco);
  await fs.writeFile(rutaAbsoluta, contenido);

  let nuevoEstado: 'FINALIZADA' | 'EN_PROCESO' | null = null;
  try {
    // Pertenencia ya verificada con el cliente tenant; aquí escribe el base,
    // con el colegioId tomado de la sesión.
    nuevoEstado = await prisma.$transaction(async (tx) => {
      // 🔒 Actualizar la pauta primero bloquea su fila: dos subidas simultáneas
      // quedan en fila y los recuentos de abajo son consistentes.
      await tx.pautaAcompanamiento.update({ where: { id: pauta.id }, data: { version: { increment: 1 } } });
      // @@unique([pautaId, tipo]) rechaza un segundo documento en el mismo casillero.
      await tx.documentoPauta.create({
        data: {
          tipo: tipo.data,
          nombreArchivo,
          tamano: contenido.length,
          ruta: rutaRelativa,
          colegioId: sesion.colegioId,
          pautaId: pauta.id,
          subidoPorId: sesion.usuarioId,
        },
      });

      const tipos = await tx.documentoPauta.findMany({ where: { pautaId: pauta.id }, select: { tipo: true } });
      const completos = CASILLEROS_DOCUMENTO.every((c) => tipos.some((t) => t.tipo === c.tipo));
      const todasCerradas = (await estadosEstrategias(pauta.id, tx)).every(estrategiaCerrada);
      const firmasIniciales =
        tipos.some((t) => t.tipo === 'PAUTA_FIRMADA') &&
        tipos.some((t) => t.tipo === 'CARTA_FIRMADA');

      if (pauta.estado !== 'FINALIZADA' && completos && todasCerradas) {
        await tx.pautaAcompanamiento.update({
          where: { id: pauta.id },
          data: { estado: 'FINALIZADA', fechaFinalizacion: new Date() },
        });
        return 'FINALIZADA' as const;
      }

      if (pauta.estado === 'ELABORADA' && firmasIniciales) {
        await tx.pautaAcompanamiento.update({
          where: { id: pauta.id },
          data: { estado: 'EN_PROCESO' },
        });
        return 'EN_PROCESO' as const;
      }

      return null;
    });
  } catch (e) {
    await fs.unlink(rutaAbsoluta).catch(() => {});
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { error: `Ya hay un documento en "${etiqueta}". Elimínelo para subir otro.` };
    }
    throw e;
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'SUBIR_DOCUMENTO_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: { tipo: tipo.data, nombre: nombreArchivo, bytes: contenido.length },
  });
  if (nuevoEstado === 'FINALIZADA') {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'FINALIZAR_PAUTA',
      entidad: 'PautaAcompanamiento',
      entidadId: pauta.id,
      detalles: { motivo: 'Tres documentos firmados y todas las estrategias cerradas' },
    });
  } else if (nuevoEstado === 'EN_PROCESO') {
    await registrarAuditoria({
      colegioId: sesion.colegioId,
      usuarioId: sesion.usuarioId,
      accion: 'CAMBIAR_ESTADO_PAUTA',
      entidad: 'PautaAcompanamiento',
      entidadId: pauta.id,
      detalles: {
        estado: { antes: pauta.estado, despues: 'EN_PROCESO' },
        motivo: 'Pauta y carta de compromiso firmadas subidas',
      },
    });
  }

  revalidar(pauta.id);
  return {
    exito:
      nuevoEstado === 'FINALIZADA'
        ? `${etiqueta}: documento subido. Con los tres documentos, la pauta quedó finalizada.`
        : nuevoEstado === 'EN_PROCESO'
          ? `${etiqueta}: documento subido. Con las firmas iniciales, la pauta pasó a En proceso.`
          : `${etiqueta}: documento subido.`,
  };
}

/**
 * Elimina un documento subido. Si la pauta estaba finalizada vuelve a
 * EN_PROCESO (si mantiene pauta y carta firmadas) o a ELABORADA; si estaba
 * EN_PROCESO y pierde una firma inicial, vuelve a ELABORADA.
 */
export async function eliminarDocumentoPauta(documentoId: string): Promise<EstadoAccion> {
  const { db } = await getContexto();
  const documento = await db.documentoPauta.findFirst({
    where: { id: documentoId },
    select: { id: true, pautaId: true, nombreArchivo: true, tipo: true, ruta: true },
  });
  if (!documento) return { error: 'Documento no encontrado.' };

  const ctx = await pautaParaDocumentos(documento.pautaId);
  if ('error' in ctx) return { error: ctx.error };
  const { sesion, pauta } = ctx;

  const estadoNuevo = await prisma.$transaction(async (tx) => {
    // Pertenencia ya verificada con el cliente tenant (findFirst de arriba).
    await tx.documentoPauta.delete({ where: { id: documento.id } });

    const restantes = await tx.documentoPauta.findMany({
      where: { pautaId: pauta.id },
      select: { tipo: true },
    });
    const firmasIniciales =
      restantes.some((t) => t.tipo === 'PAUTA_FIRMADA') &&
      restantes.some((t) => t.tipo === 'CARTA_FIRMADA');

    let siguienteEstado: EstadoPauta | null = null;
    if (pauta.estado === 'FINALIZADA') {
      siguienteEstado = firmasIniciales ? 'EN_PROCESO' : 'ELABORADA';
    } else if (pauta.estado === 'EN_PROCESO' && !firmasIniciales) {
      siguienteEstado = 'ELABORADA';
    }

    await tx.pautaAcompanamiento.update({
      where: { id: pauta.id },
      data: {
        version: { increment: 1 },
        ...(siguienteEstado
          ? {
              estado: siguienteEstado,
              ...(pauta.estado === 'FINALIZADA' ? { fechaFinalizacion: null, visibleApoderado: false } : {}),
            }
          : {}),
      },
    });

    return siguienteEstado;
  });

  await fs.unlink(resolverRutaStorage(documento.ruta)).catch(() => {});

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'ELIMINAR_DOCUMENTO_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: {
      tipo: documento.tipo,
      archivo: documento.nombreArchivo,
      ...(estadoNuevo ? { estado: { antes: pauta.estado, despues: estadoNuevo } } : {}),
    },
  });

  const etiqueta = ETIQUETA_TIPO_DOCUMENTO[documento.tipo];
  revalidar(pauta.id);
  return {
    exito: estadoNuevo
      ? `${etiqueta}: documento eliminado. La pauta volvió a estado ${ETIQUETA_ESTADO_PAUTA[estadoNuevo]}.`
      : `${etiqueta}: documento eliminado.`,
  };
}

/**
 * Cambia manualmente el estado general de la pauta.
 * Requiere el permiso `pauta.cambiarEstado` (por defecto ADMIN, SUPERADMIN y ASISTENTE_UTP).
 */
export async function cambiarEstadoPauta(
  pautaId: string,
  nuevoEstado: EstadoPauta,
): Promise<EstadoAccion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'pauta.cambiarEstado');

  const idOk = z.string().uuid().safeParse(pautaId);
  const estadoOk = z.nativeEnum(EstadoPauta).safeParse(nuevoEstado);
  if (!idOk.success || !estadoOk.success) return { error: 'Datos inválidos.' };

  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: idOk.data, deletedAt: null },
    select: {
      id: true,
      estado: true,
      periodo: { select: { cerrado: true, anio: true } },
    },
  });
  if (!pauta) return { error: 'Pauta no encontrada.' };
  if (pauta.periodo.cerrado) return { error: `El año ${pauta.periodo.anio} está cerrado.` };

  if (pauta.estado === estadoOk.data) {
    return { exito: `La pauta ya está en estado ${ETIQUETA_ESTADO_PAUTA[estadoOk.data]}.` };
  }

  const pasaAFinalizada = estadoOk.data === 'FINALIZADA';
  const saleDeFinalizada = pauta.estado === 'FINALIZADA' && !pasaAFinalizada;

  await prisma.pautaAcompanamiento.update({
    where: { id: pauta.id },
    data: {
      estado: estadoOk.data,
      version: { increment: 1 },
      ...(pasaAFinalizada ? { fechaFinalizacion: new Date() } : {}),
      ...(saleDeFinalizada ? { fechaFinalizacion: null, visibleApoderado: false } : {}),
    },
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CAMBIAR_ESTADO_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: { estado: { antes: pauta.estado, despues: estadoOk.data } },
  });

  revalidar(pauta.id);
  return { exito: `Estado actualizado a ${ETIQUETA_ESTADO_PAUTA[estadoOk.data]}.` };
}

function revalidar(pautaId: string) {
  revalidatePath(`/pautas/${pautaId}`);
  revalidatePath('/pautas');
  revalidatePath('/seguimiento');
}
