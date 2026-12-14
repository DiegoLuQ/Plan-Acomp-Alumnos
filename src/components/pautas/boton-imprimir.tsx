'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Loader2, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui';

interface Props {
  tituloDocumento?: string;
  selectorArea?: string;
  /**
   * Ruta que genera el PDF en el servidor con Chrome (vectorial, fiel al HTML).
   * Sin ella se usa html2pdf, que pega una captura de la página como imagen.
   */
  urlPdf?: string;
  /**
   * Se ejecuta antes de pedir el PDF (p. ej. guardar el formulario, porque el
   * servidor imprime lo guardado). Si devuelve false, no se descarga.
   */
  antesDeDescargar?: () => Promise<boolean>;
  /**
   * A dónde lleva "Cerrar". No se usa `window.close()`: el navegador lo ignora
   * en pestañas que no abrió un script, y así el botón no hacía nada.
   */
  urlVolver?: string;
}

/** Barra flotante que permite descargar directamente el documento en formato PDF. */
export function BotonImprimir({
  tituloDocumento = 'Documento_Oficial',
  selectorArea = '.print-area',
  urlPdf,
  antesDeDescargar,
  urlVolver = '/pautas',
}: Props) {
  const router = useRouter();
  const [generandoPdf, setGenerandoPdf] = useState(false);

  async function descargarDesdeServidor(url: string) {
    try {
      setGenerandoPdf(true);
      if (antesDeDescargar && !(await antesDeDescargar())) return;
      const respuesta = await fetch(url);
      if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}.`);
      const blob = await respuesta.blob();
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(blob);
      enlace.download = `${tituloDocumento}.pdf`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    } catch (error) {
      console.error('Error al generar el PDF en el servidor:', error);
      // La impresión del navegador también produce un PDF vectorial ("Guardar como PDF").
      window.print();
    } finally {
      setGenerandoPdf(false);
    }
  }

  async function descargarPDFDirecto() {
    if (urlPdf) return descargarDesdeServidor(urlPdf);
    try {
      setGenerandoPdf(true);
      const element = document.querySelector(selectorArea) as HTMLElement;
      if (!element) {
        alert('No se encontró el contenido del documento para generar el PDF.');
        return;
      }

      // Carga dinámica en cliente
      const html2pdfModule = (await import('html2pdf.js')).default;

      const opt = {
        margin: [6, 6, 6, 6],
        filename: `${tituloDocumento}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          logging: false,
          letterRendering: true,
          windowWidth: 800,
          scrollX: 0,
          scrollY: 0,
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: {
          mode: ['css', 'legacy'],
          avoid: ['tr', '.print-evitar-corte'],
        },
      };

      await html2pdfModule().set(opt).from(element).save();
    } catch (error) {
      console.error('Error al generar PDF directo:', error);
      // Fallback a diálogo de impresión si ocurriera algún error
      window.print();
    } finally {
      setGenerandoPdf(false);
    }
  }

  return (
    <div className="no-print sticky top-2 sm:top-4 z-20 max-w-[210mm] mx-auto mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 bg-slate-900 text-white rounded-xl border border-slate-700 shadow-xl px-4 sm:px-5 py-3 sm:py-3.5 transition-all">
      <div className="hidden sm:flex items-center gap-3 text-xs sm:text-sm">
        <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/30">
          <Download className="w-4 h-4" />
        </div>
        <div>
          <div className="font-semibold text-white">Descargar documento PDF</div>
          <div className="text-slate-300 text-xs">
            {antesDeDescargar ? (
              <>
                Primero se <strong>guardan</strong> los cambios y luego se descarga el archivo{' '}
                <strong>.pdf</strong>.
              </>
            ) : (
              <>
                Haga clic en <strong>Descargar PDF</strong> para obtener directamente el archivo{' '}
                <strong>.pdf</strong>.
              </>
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 shrink-0">
        <Button
          type="button"
          variante="fantasma"
          tamano="sm"
          onClick={() => router.push(urlVolver)}
          className="text-slate-300 hover:text-white hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
          Cerrar
        </Button>
        <Button
          type="button"
          tamano="sm"
          onClick={descargarPDFDirecto}
          disabled={generandoPdf}
          className="bg-blue-600 hover:bg-blue-500 text-white font-medium shadow-md flex items-center gap-2 px-4 py-2"
        >
          {generandoPdf ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          {generandoPdf
            ? antesDeDescargar
              ? 'Guardando y generando...'
              : 'Generando PDF...'
            : antesDeDescargar
              ? 'Guardar y descargar PDF'
              : 'Descargar PDF'}
        </Button>
      </div>
    </div>
  );
}
