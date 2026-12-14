import { getSesion, getTenantDb } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Descarga un PDF firmado de la pauta. El cliente tenant acota la búsqueda al
 * colegio de la sesión: un id de otro establecimiento responde 404.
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
    select: { nombreArchivo: true, contenido: true },
  });
  if (!documento) return new Response('Documento no encontrado.', { status: 404 });

  // RFC 5987: el nombre puede traer tildes; la versión ASCII es el respaldo.
  const ascii = documento.nombreArchivo.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, '');
  return new Response(new Uint8Array(documento.contenido), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${ascii || 'documento.pdf'}"; filename*=UTF-8''${encodeURIComponent(documento.nombreArchivo)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
