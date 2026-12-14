import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

import { getSesion } from '@/lib/session';
import { puede } from '@/lib/permisos';
import { prisma } from '@/lib/prisma';
import { DIR_TUTORIALES, MAX_BYTES_TUTORIAL, MAX_MB_TUTORIAL, extensionDeVideo } from '@/lib/tutoriales';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parsearFecha(valor: string): Date | null {
  const m = valor.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 15, 0, 0));
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
  const sesion = await getSesion();
  if (!sesion) {
    return NextResponse.json({ error: 'No autenticado.' }, { status: 401 });
  }
  if (!puede(sesion, 'plataforma.gestionar')) {
    return NextResponse.json(
      { error: 'Solo un superadministrador puede subir tutoriales.' },
      { status: 403 },
    );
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

  const titulo = String(formData.get('titulo') ?? '').trim();
  const descripcion = String(formData.get('descripcion') ?? '').trim();
  const fechaStr = String(formData.get('fecha') ?? '').trim();
  const duracion = String(formData.get('duracion') ?? '').trim();
  const archivo = formData.get('video');

  if (titulo.length < 3 || titulo.length > 180) {
    return NextResponse.json(
      { error: 'El título debe tener entre 3 y 180 caracteres.' },
      { status: 400 },
    );
  }
  if (!descripcion) {
    return NextResponse.json({ error: 'Ingrese una descripción para el tutorial.' }, { status: 400 });
  }
  const fecha = parsearFecha(fechaStr);
  if (!fecha) {
    return NextResponse.json({ error: 'Ingrese una fecha válida.' }, { status: 400 });
  }
  if (!duracion || duracion.length > 30) {
    return NextResponse.json(
      { error: 'Indique la duración del video (por ejemplo 03:45).' },
      { status: 400 },
    );
  }
  if (!(archivo instanceof File) || archivo.size === 0) {
    return NextResponse.json({ error: 'Seleccione un archivo de video.' }, { status: 400 });
  }
  if (archivo.size > MAX_BYTES_TUTORIAL) {
    return NextResponse.json(
      { error: `El video supera el límite máximo de ${MAX_MB_TUTORIAL} MB.` },
      { status: 400 },
    );
  }

  const ext = extensionDeVideo(archivo.type, archivo.name);
  if (!ext) {
    return NextResponse.json(
      { error: 'Formato no soportado. Use MP4, WebM, OGV o MOV.' },
      { status: 400 },
    );
  }

  await fs.mkdir(DIR_TUTORIALES, { recursive: true });
  const nombreGuardado = `${crypto.randomUUID()}${ext}`;
  const rutaFinal = path.join(DIR_TUTORIALES, nombreGuardado);

  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    await fs.writeFile(rutaFinal, buffer);

    const nombreVisible = (
      archivo.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || `tutorial${ext}`
    ).slice(0, 180);

    const tutorial = await prisma.tutorial.create({
      data: {
        titulo,
        descripcion,
        fecha,
        duracion,
        archivo: nombreGuardado,
        nombreArchivo: nombreVisible,
        mimeType: archivo.type || 'video/mp4',
        tamano: archivo.size,
        subidoPorId: sesion.usuarioId,
      },
    });

    revalidatePath('/tutoriales');
    return NextResponse.json({ tutorial }, { status: 201 });
  } catch (e) {
    await fs.unlink(rutaFinal).catch(() => {});
    console.error('[tutoriales] Error al subir video:', e);
    return NextResponse.json({ error: 'No se pudo guardar el video en el servidor.' }, { status: 500 });
  }
}
