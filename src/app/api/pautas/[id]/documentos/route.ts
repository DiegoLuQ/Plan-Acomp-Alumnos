import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma, TipoDocumentoPauta } from '@prisma/client';

import { getSesion, getTenantDb } from '@/lib/session';
import { puede } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { prisma } from '@/lib/prisma';
import { optimizarPdf } from '@/lib/pdf-optimizer';
import { DIR_DOCUMENTOS } from '@/lib/storage';
import {
  CASILLEROS_DOCUMENTO,
  ETIQUETA_TIPO_DOCUMENTO,
  MAX_BYTES_DOCUMENTO,
  MAX_BYTES_SUBIDA_BRUTO,
  MAX_MB_DOCUMENTO,
  MAX_MB_SUBIDA_BRUTO,
  estrategiaCerrada,
  puedeGestionarDocumentos,
} from '@/app/(dashboard)/pautas/permisos-pauta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function esPdf(bytes: Uint8Array): boolean {
  return (
    bytes.length > 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const sesion = await getSesion();
  if (!sesion) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }
  if (!puede(sesion, 'pauta.finalizar')) {
    return NextResponse.json(
      { error: 'No tiene permisos para subir documentos de pautas.' },
      { status: 403 },
    );
  }

  const pautaIdOk = z.string().uuid().safeParse(params.id);
  if (!pautaIdOk.success) {
    return NextResponse.json({ error: 'Pauta inválida.' }, { status: 400 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: 'No se pudo procesar el archivo enviado.' },
      { status: 400 },
    );
  }

  const tipoOk = z.nativeEnum(TipoDocumentoPauta).safeParse(formData.get('tipo'));
  if (!tipoOk.success) {
    return NextResponse.json({ error: 'Indique qué documento está subiendo.' }, { status: 400 });
  }
  const tipo = tipoOk.data;
  const etiqueta = ETIQUETA_TIPO_DOCUMENTO[tipo];

  const db = await getTenantDb();
  const pauta = await db.pautaAcompanamiento.findFirst({
    where: { id: pautaIdOk.data, deletedAt: null },
    include: {
      coCreadores: true,
      periodo: { select: { cerrado: true, anio: true } },
      _count: { select: { estrategiasSeleccionadas: true } },
    },
  });
  if (!pauta) {
    return NextResponse.json({ error: 'Pauta no encontrada.' }, { status: 404 });
  }
  if (pauta.periodo.cerrado) {
    return NextResponse.json({ error: `El año ${pauta.periodo.anio} está cerrado.` }, { status: 400 });
  }
  if (pauta.estado === 'ARCHIVADA') {
    return NextResponse.json({ error: 'La pauta está archivada.' }, { status: 400 });
  }
  if (!puedeGestionarDocumentos(pauta, sesion.usuarioId, sesion.rol)) {
    return NextResponse.json(
      { error: 'No tiene permisos para gestionar los documentos de esta pauta.' },
      { status: 403 },
    );
  }
  if (pauta.estado !== 'ELABORADA' && pauta.estado !== 'EN_PROCESO' && pauta.estado !== 'FINALIZADA') {
    return NextResponse.json(
      {
        error:
          'Primero guarde la carta de compromiso: la pauta debe estar elaborada antes de subir los documentos firmados.',
      },
      { status: 400 },
    );
  }
  if (!pauta.objetivoGeneral.trim()) {
    return NextResponse.json({ error: 'La pauta no tiene objetivo general registrado.' }, { status: 400 });
  }
  if (pauta._count.estrategiasSeleccionadas === 0) {
    return NextResponse.json({ error: 'La pauta no tiene estrategias seleccionadas.' }, { status: 400 });
  }

  const ocupado = await db.documentoPauta.findFirst({
    where: { pautaId: pauta.id, tipo },
    select: { id: true },
  });
  if (ocupado) {
    return NextResponse.json(
      { error: `Ya hay un documento en "${etiqueta}". Elimínelo para subir otro.` },
      { status: 409 },
    );
  }

  if (tipo === 'CIERRE_PLAN') {
    const estrategias = await prisma.estrategiaPauta.findMany({
      where: { pautaId: pauta.id },
      select: {
        seguimientos: { orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: 1, select: { estado: true } },
      },
    });
    const abiertas = estrategias.filter((e) => !estrategiaCerrada(e.seguimientos[0]?.estado ?? null)).length;
    if (abiertas > 0) {
      return NextResponse.json(
        {
          error: `Aún hay ${abiertas} estrategia(s) sin finalizar. Registre en la bitácora su cierre (Cumplida, No cumplida o Descartada) antes de subir el cierre del plan.`,
        },
        { status: 400 },
      );
    }
  }

  const archivo = formData.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return NextResponse.json({ error: 'Seleccione un archivo PDF.' }, { status: 400 });
  }
  if (archivo.size > MAX_BYTES_SUBIDA_BRUTO) {
    return NextResponse.json(
      { error: `"${archivo.name}" pesa ${mb(archivo.size)}. El máximo antes de comprimir es ${MAX_MB_SUBIDA_BRUTO} MB.` },
      { status: 400 },
    );
  }

  const original = Buffer.from(await archivo.arrayBuffer());
  if (!esPdf(original)) {
    return NextResponse.json({ error: `"${archivo.name}" no es un archivo PDF válido.` }, { status: 400 });
  }

  // Optimizar automáticamente si supera el límite final de 3 MB.
  let contenido: Buffer = original;
  let notaOptimizacion = '';
  if (original.length > MAX_BYTES_DOCUMENTO) {
    try {
      const opt = await optimizarPdf(original, MAX_BYTES_DOCUMENTO);
      if (!opt.disponible) {
        return NextResponse.json(
          {
            error: `"${archivo.name}" pesa ${mb(original.length)} (máx. ${MAX_MB_DOCUMENTO} MB) y Ghostscript no está instalado en este servidor para comprimirlo automáticamente.`,
          },
          { status: 400 },
        );
      }
      contenido = opt.buffer;
      if (contenido.length > MAX_BYTES_DOCUMENTO) {
        return NextResponse.json(
          {
            error: `"${archivo.name}" se comprimió de ${mb(original.length)} a ${mb(contenido.length)}, pero aún supera el máximo de ${MAX_MB_DOCUMENTO} MB.`,
          },
          { status: 400 },
        );
      }
      if (opt.optimizado) {
        notaOptimizacion = ` (optimizado de ${mb(original.length)} a ${mb(contenido.length)})`;
      }
    } catch (e) {
      console.error('[pdf-optimizer] Error al comprimir PDF:', e);
      return NextResponse.json(
        { error: 'Ocurrió un error al optimizar el PDF. Intente comprimirlo manualmente.' },
        { status: 500 },
      );
    }
  }

  const nombreArchivo = (
    archivo.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'documento.pdf'
  ).slice(0, 180);

  await fs.mkdir(DIR_DOCUMENTOS, { recursive: true });
  const archivoDisco = `${crypto.randomUUID()}.pdf`;
  const rutaRelativa = `documentos/${archivoDisco}`;
  const rutaAbsoluta = path.join(DIR_DOCUMENTOS, archivoDisco);
  await fs.writeFile(rutaAbsoluta, contenido);

  let nuevoEstado: 'FINALIZADA' | 'EN_PROCESO' | null = null;
  try {
    nuevoEstado = await prisma.$transaction(async (tx) => {
      await tx.pautaAcompanamiento.update({
        where: { id: pauta.id },
        data: { version: { increment: 1 } },
      });
      await tx.documentoPauta.create({
        data: {
          tipo,
          nombreArchivo,
          tamano: contenido.length,
          ruta: rutaRelativa,
          colegioId: sesion.colegioId,
          pautaId: pauta.id,
          subidoPorId: sesion.usuarioId,
        },
      });

      const tipos = await tx.documentoPauta.findMany({
        where: { pautaId: pauta.id },
        select: { tipo: true },
      });
      const completos = CASILLEROS_DOCUMENTO.every((c) => tipos.some((t) => t.tipo === c.tipo));
      const estrategias = await tx.estrategiaPauta.findMany({
        where: { pautaId: pauta.id },
        select: {
          seguimientos: { orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: 1, select: { estado: true } },
        },
      });
      const todasCerradas = estrategias.every((e) =>
        estrategiaCerrada(e.seguimientos[0]?.estado ?? null),
      );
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
      return NextResponse.json(
        { error: `Ya hay un documento en "${etiqueta}". Elimínelo para subir otro.` },
        { status: 409 },
      );
    }
    throw e;
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'SUBIR_DOCUMENTO_PAUTA',
    entidad: 'PautaAcompanamiento',
    entidadId: pauta.id,
    detalles: {
      tipo,
      nombre: nombreArchivo,
      bytes: contenido.length,
      ...(original.length !== contenido.length ? { bytesOriginal: original.length } : {}),
    },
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

  revalidatePath(`/pautas/${pauta.id}`);
  revalidatePath('/pautas');
  revalidatePath('/seguimiento');

  const exito =
    nuevoEstado === 'FINALIZADA'
      ? `${etiqueta}: documento subido${notaOptimizacion}. Con los tres documentos, la pauta quedó finalizada.`
      : nuevoEstado === 'EN_PROCESO'
        ? `${etiqueta}: documento subido${notaOptimizacion}. Con las firmas iniciales, la pauta pasó a En proceso.`
        : `${etiqueta}: documento subido${notaOptimizacion}.`;

  return NextResponse.json({ exito });
}
