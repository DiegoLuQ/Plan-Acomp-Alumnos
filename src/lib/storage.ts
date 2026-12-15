import path from 'node:path';

export const DIR_STORAGE = path.join(process.cwd(), 'storage');
export const DIR_DOCUMENTOS = path.join(DIR_STORAGE, 'documentos');

/** Resuelve una ruta relativa dentro de `storage/` evitando path traversal. */
export function resolverRutaStorage(rutaRelativa: string): string {
  const normalizada = rutaRelativa.replace(/\\/g, '/').replace(/^\/+/, '');
  const absoluta = path.resolve(DIR_STORAGE, normalizada);
  const base = path.resolve(DIR_STORAGE);
  if (!absoluta.startsWith(base + path.sep)) {
    throw new Error('Ruta de almacenamiento inválida.');
  }
  return absoluta;
}
