import puppeteer, { type Browser } from 'puppeteer';

import { COOKIE_SESION } from './auth';

/**
 * PDF con Chrome sin ventana (Puppeteer): abre la misma página de impresión que
 * ve el usuario y la imprime con el motor de Chrome. A diferencia de html2pdf
 * (que toma una captura y la pega como imagen), el resultado es vectorial, con
 * texto seleccionable y cortes de página reales.
 *
 * 🔒 La URL base es interna y fija (PDF_BASE_URL o el puerto local): nunca sale
 * de la solicitud del usuario, así que no puede usarse para visitar otro sitio
 * con su sesión.
 */

const BASE_URL =
  process.env.PDF_BASE_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`;

// Un solo Chrome por proceso; se relanza si se cae. En desarrollo el módulo se
// recarga a menudo, por eso vive en globalThis.
const global = globalThis as unknown as { navegadorPdf?: Promise<Browser> };

function navegador(): Promise<Browser> {
  if (!global.navegadorPdf) {
    global.navegadorPdf = puppeteer
      .launch({
        headless: true,
        // En contenedores Linux corriendo como root Chrome no arranca con sandbox.
        args: process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [],
      })
      .then((b) => {
        b.on('disconnected', () => {
          global.navegadorPdf = undefined;
        });
        return b;
      })
      .catch((e) => {
        global.navegadorPdf = undefined;
        throw e;
      });
  }
  return global.navegadorPdf;
}

interface OpcionesPdf {
  /** Texto a la izquierda del pie de cada página. */
  pie?: string;
}

/** Imprime a PDF una ruta interna de la aplicación con la sesión indicada. */
export async function generarPdf(
  ruta: string,
  tokenSesion: string,
  opciones: OpcionesPdf = {},
): Promise<Uint8Array> {
  if (!ruta.startsWith('/')) throw new Error('Ruta de PDF inválida.');

  const b = await navegador();
  const pagina = await b.newPage();
  try {
    await pagina.setCookie({ name: COOKIE_SESION, value: tokenSesion, url: BASE_URL, httpOnly: true });
    await pagina.setViewport({ width: 900, height: 1200 });

    const respuesta = await pagina.goto(`${BASE_URL}${ruta}`, {
      waitUntil: 'networkidle0',
      timeout: 30_000,
    });
    if (!respuesta?.ok()) throw new Error(`La página de impresión respondió ${respuesta?.status()}.`);
    await pagina.evaluate(() => document.fonts.ready);

    const pie = (opciones.pie ?? '').replace(/[<>&]/g, '');
    return await pagina.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '12mm', bottom: '16mm', left: '12mm', right: '12mm' },
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `
        <div style="width:100%;font-size:8px;color:#94a3b8;padding:0 12mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif;">
          <span>${pie}</span>
          <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
        </div>`,
    });
  } finally {
    await pagina.close();
  }
}

/** Nombre de archivo sin tildes ni caracteres raros: "Pauta_Perez_Juan.pdf". */
export function nombreArchivoPdf(base: string): string {
  return `${base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')}.pdf`;
}

/** Respuesta HTTP de descarga para un PDF ya generado. */
export function respuestaPdf(pdf: Uint8Array, archivo: string): Response {
  return new Response(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${archivo}"`,
      'Cache-Control': 'no-store',
    },
  });
}
