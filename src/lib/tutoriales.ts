import path from 'node:path';

export const DIR_TUTORIALES = path.join(process.cwd(), 'storage', 'tutoriales');

export const MAX_MB_TUTORIAL = 200;
export const MAX_BYTES_TUTORIAL = MAX_MB_TUTORIAL * 1024 * 1024;

export const EXTENSIONES_VIDEO: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
};

export function extensionDeVideo(mimeType: string, nombreArchivo: string): string | null {
  if (EXTENSIONES_VIDEO[mimeType]) return EXTENSIONES_VIDEO[mimeType];
  const ext = path.extname(nombreArchivo).toLowerCase();
  if (['.mp4', '.webm', '.ogv', '.ogg', '.mov', '.m4v'].includes(ext)) return ext;
  return null;
}
