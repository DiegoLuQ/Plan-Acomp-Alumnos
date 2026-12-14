import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface ResultadoOptimizacionPdf {
  buffer: Buffer;
  tamanoOriginal: number;
  tamanoFinal: number;
  optimizado: boolean;
  disponible: boolean;
  perfil?: 'ebook' | 'screen';
}

/**
 * Resuelve el binario de Ghostscript:
 *  - En Docker/Linux usa `GS_BIN=gs` (o `gs` por defecto).
 *  - En Windows busca `gswin64c.exe` en Program Files si `GS_BIN` no está definido.
 */
async function resolverBinarioGs(): Promise<string> {
  if (process.env.GS_BIN) return process.env.GS_BIN;

  if (process.platform === 'win32') {
    const bases = ['C:\\Program Files\\gs', 'C:\\Program Files (x86)\\gs'];
    for (const base of bases) {
      try {
        const dirs = await fs.readdir(base);
        for (const dir of dirs.sort().reverse()) {
          const candidato64 = path.join(base, dir, 'bin', 'gswin64c.exe');
          try {
            await fs.access(candidato64);
            return candidato64;
          } catch {
            // probar 32-bit
          }
          const candidato32 = path.join(base, dir, 'bin', 'gswin32c.exe');
          try {
            await fs.access(candidato32);
            return candidato32;
          } catch {
            // continuar
          }
        }
      } catch {
        // carpeta no existe
      }
    }
    return 'gswin64c';
  }

  return 'gs';
}

async function ejecutarGhostscript(
  gsBin: string,
  inputPath: string,
  outputPath: string,
  perfil: 'ebook' | 'screen',
): Promise<Buffer> {
  const args = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=/${perfil}`,
    '-dNOPAUSE',
    '-dQUIET',
    '-dBATCH',
    `-sOutputFile=${outputPath}`,
    inputPath,
  ];

  await execFileAsync(gsBin, args, { timeout: 60_000 });
  return fs.readFile(outputPath);
}

/**
 * Optimiza un PDF usando Ghostscript con compresión adaptativa en 2 pasadas:
 *  1. `/ebook` (150 DPI): mantiene excelente legibilidad en textos y firmas.
 *  2. `/screen` (72 DPI): se ejecuta si el resultado aún supera `objetivoBytes`
 *     o no redujo tamaño en PDFs mayores a 5 MB.
 *
 * Fallback seguro: si ninguna pasada logra un tamaño menor, conserva el original.
 */
export async function optimizarPdf(
  inputBuffer: Buffer,
  objetivoBytes: number = 3 * 1024 * 1024,
): Promise<ResultadoOptimizacionPdf> {
  const tamanoOriginal = inputBuffer.length;
  const gsBin = await resolverBinarioGs();
  const id = crypto.randomUUID();
  const tmpDir = os.tmpdir();
  const inputPath = path.join(tmpDir, `pdf-in-${id}.pdf`);
  const outEbook = path.join(tmpDir, `pdf-ebook-${id}.pdf`);
  const outScreen = path.join(tmpDir, `pdf-screen-${id}.pdf`);

  try {
    await fs.writeFile(inputPath, inputBuffer);

    let mejorBuffer = inputBuffer;
    let mejorPerfil: 'ebook' | 'screen' | undefined;

    try {
      const ebookBuf = await ejecutarGhostscript(gsBin, inputPath, outEbook, 'ebook');
      if (ebookBuf.length > 0 && ebookBuf.length < mejorBuffer.length) {
        mejorBuffer = ebookBuf;
        mejorPerfil = 'ebook';
      }

      const requiereSegundaPasada =
        mejorBuffer.length > objetivoBytes ||
        (tamanoOriginal > 5 * 1024 * 1024 && mejorBuffer.length >= tamanoOriginal);

      if (requiereSegundaPasada) {
        const screenBuf = await ejecutarGhostscript(gsBin, inputPath, outScreen, 'screen');
        if (screenBuf.length > 0 && screenBuf.length < mejorBuffer.length) {
          mejorBuffer = screenBuf;
          mejorPerfil = 'screen';
        }
      }

      return {
        buffer: mejorBuffer,
        tamanoOriginal,
        tamanoFinal: mejorBuffer.length,
        optimizado: mejorBuffer.length < tamanoOriginal,
        disponible: true,
        perfil: mejorPerfil,
      };
    } catch (e: unknown) {
      const code = (e as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        return {
          buffer: inputBuffer,
          tamanoOriginal,
          tamanoFinal: tamanoOriginal,
          optimizado: false,
          disponible: false,
        };
      }
      throw e;
    }
  } finally {
    await Promise.allSettled([
      fs.unlink(inputPath),
      fs.unlink(outEbook),
      fs.unlink(outScreen),
    ]);
  }
}
