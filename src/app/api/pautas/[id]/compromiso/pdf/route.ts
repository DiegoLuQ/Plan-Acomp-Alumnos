import { cookies } from 'next/headers';

import { COOKIE_SESION } from '@/lib/auth';
import { getSesion, getTenantDb } from '@/lib/session';
import { generarPdf, nombreArchivoPdf, respuestaPdf } from '@/lib/pdf';
import { formatearFecha } from '@/lib/utils';
import { soloParticipante } from '@/app/(dashboard)/pautas/permisos-pauta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PDF de la Carta de Compromiso Familia - Colegio (Anexo 7). Imprime con Chrome
 * la página `/pautas/[id]/compromiso` tal como quedó GUARDADA: el editor guarda
 * antes de pedir este PDF, así que lo descargado coincide con lo registrado.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const sesion = await getSesion();
  const token = cookies().get(COOKIE_SESION)?.value;
  if (!sesion || !token) return new Response('No autenticado.', { status: 401 });
  if (sesion.rol === 'APODERADO') return new Response('Sin acceso.', { status: 403 });

  const db = await getTenantDb();
  const pauta = await db.pautaAcompanamiento.findFirst({
    // Mismo alcance que /pautas/[id]/compromiso (solo participantes): si esa
    // página no la mostraría, se responde 404 aquí en vez de que Chrome falle (500).
    where: { id: params.id, deletedAt: null, ...soloParticipante(sesion.usuarioId) },
    select: {
      id: true,
      periodo: { select: { anio: true } },
      estudiante: { select: { nombres: true, apellidos: true } },
      colegio: { select: { nombre: true } },
    },
  });
  if (!pauta) return new Response('Pauta no encontrada.', { status: 404 });

  try {
    const pdf = await generarPdf(`/pautas/${pauta.id}/compromiso`, token, {
      pie: `${pauta.colegio.nombre} · Anexo 7 ${pauta.periodo.anio} · Documento oficial: archivar en la carpeta del estudiante (Decreto N° 67/2018) · Generado el ${formatearFecha(new Date())}`,
    });
    return respuestaPdf(
      pdf,
      nombreArchivoPdf(`Anexo_7_Carta_Compromiso_${pauta.estudiante.apellidos}_${pauta.estudiante.nombres}`),
    );
  } catch (e) {
    console.error('[pdf] Error al generar el Anexo 7:', e);
    return new Response('No se pudo generar el PDF.', { status: 500 });
  }
}
