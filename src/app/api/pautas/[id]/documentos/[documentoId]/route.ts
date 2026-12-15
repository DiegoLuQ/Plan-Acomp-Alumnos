import fs from 'node:fs/promises';

import { getSesion, getTenantDb } from '@/lib/session';
import { resolverRutaStorage } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Descarga un PDF firmado de la pauta desde almacenamiento en disco.
 * El cliente tenant acota la búsqueda al colegio de la sesión: un id de otro
 * establecimiento responde 404.
 */
export async function GET(
  _req: Request,
  { params }: { params: { id: string; documentoId: string } },
) {
  const sesion = await getSesion();
  if (!sesion) return new Response('No autenticado.', { status: 401 });
  if (sesion.rol === 'APODERADO') return new Response('Sin acceso.', { status: 403 });

  const db = await getTenantDb();
  const documento = await db.documentoPauta.findFirst({
    where: { id: params.documentoId, pautaId: params.id, pauta: { deletedAt: null } },
    select: { nombreArchivo: true, ruta: true },
  });
  if (!documento) return new Response('Documento no encontrado.', { status: 404 });

  let bytes: Buffer;
  try {
    const rutaAbsoluta = resolverRutaStorage(documento.ruta);
    bytes = await fs.readFile(rutaAbsoluta);
  } catch {
    return new Response('Archivo PDF no disponible en el servidor.', { status: 404 });
  }

  // RFC 5987: el nombre puede traer tildes; la versión ASCII es el respaldo.
  const ascii = documento.nombreArchivo.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '');
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${ascii || 'documento.pdf'}"; filename*=UTF-8''${encodeURIComponent(documento.nombreArchivo)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
