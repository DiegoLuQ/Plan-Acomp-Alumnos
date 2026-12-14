import { cookies } from 'next/headers';

import { COOKIE_SESION } from '@/lib/auth';
import { getSesion, getTenantDb } from '@/lib/session';
import { generarPdf, nombreArchivoPdf, respuestaPdf } from '@/lib/pdf';
import { formatearFecha } from '@/lib/utils';
import { alcancePautas } from '@/app/(dashboard)/pautas/permisos-pauta';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * PDF de la Pauta de Acompañamiento. Imprime con Chrome la misma página
 * `/pautas/[id]/imprimir`, con la sesión de quien lo pide: esa página vuelve a
 * aplicar el aislamiento por colegio, y aquí además se verifica antes de gastar
 * un Chrome.
 */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const sesion = await getSesion();
  const token = cookies().get(COOKIE_SESION)?.value;
  if (!sesion || !token) return new Response('No autenticado.', { status: 401 });
  if (sesion.rol === 'APODERADO') return new Response('Sin acceso.', { status: 403 });

  const db = await getTenantDb();
  const pauta = await db.pautaAcompanamiento.findFirst({
    // Mismo alcance que /pautas/[id]/imprimir: si esa página no la mostraría,
    // se responde 404 aquí en vez de que Chrome falle (500).
    where: { id: params.id, deletedAt: null, ...alcancePautas(sesion) },
    select: {
      id: true,
      periodo: { select: { anio: true } },
      estudiante: { select: { nombres: true, apellidos: true } },
      colegio: { select: { nombre: true } },
    },
  });
  if (!pauta) return new Response('Pauta no encontrada.', { status: 404 });

  try {
    const pdf = await generarPdf(`/pautas/${pauta.id}/imprimir`, token, {
      pie: `${pauta.colegio.nombre} · Pauta de Acompañamiento Pedagógico ${pauta.periodo.anio} · Generado el ${formatearFecha(new Date())}`,
    });

    return respuestaPdf(
      pdf,
      nombreArchivoPdf(`Pauta_Acompanamiento_${pauta.estudiante.apellidos}_${pauta.estudiante.nombres}`),
    );
  } catch (e) {
    console.error('[pdf] Error al generar la pauta:', e);
    return new Response('No se pudo generar el PDF.', { status: 500 });
  }
}
