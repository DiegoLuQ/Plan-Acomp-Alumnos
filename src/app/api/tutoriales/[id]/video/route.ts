import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';

import { getSesion } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { DIR_TUTORIALES } from '@/lib/tutoriales';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const sesion = await getSesion();
  if (!sesion) return new Response('No autenticado.', { status: 401 });

  const tutorial = await prisma.tutorial.findUnique({
    where: { id: params.id },
    select: { archivo: true, mimeType: true, nombreArchivo: true },
  });
  if (!tutorial) return new Response('Tutorial no encontrado.', { status: 404 });

  const ruta = path.join(DIR_TUTORIALES, path.basename(tutorial.archivo));
  let stat: fs.Stats;
  try {
    stat = await fsp.stat(ruta);
  } catch {
    return new Response('Archivo de video no disponible en el servidor.', { status: 404 });
  }

  const total = stat.size;
  const range = req.headers.get('range');
  const contentType = tutorial.mimeType || 'video/mp4';

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    if (!match) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }

    const chunkSize = end - start + 1;
    const stream = fs.createReadStream(ruta, { start, end });
    const webStream = Readable.toWeb(stream) as ReadableStream;

    return new Response(webStream, {
      status: 206,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  }

  const stream = fs.createReadStream(ruta);
  const webStream = Readable.toWeb(stream) as ReadableStream;

  return new Response(webStream, {
    status: 200,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(total),
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
