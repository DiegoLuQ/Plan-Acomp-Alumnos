/**
 * Utilidades de RUT chileno con validación de dígito verificador (módulo 11).
 * Formato canónico de almacenamiento: sin puntos, con guion, DV en mayúscula.
 * Ej: "12345678-5"
 */

/** Quita puntos, guiones y espacios. Devuelve el cuerpo+DV en mayúscula. */
export function limpiarRut(rut: string): string {
  return rut.replace(/[^0-9kK]/g, '').toUpperCase();
}

/** Calcula el dígito verificador de un cuerpo numérico. */
export function calcularDv(cuerpo: string): string {
  let suma = 0;
  let multiplicador = 2;

  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpo[i], 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

/** Valida un RUT completo (cuerpo + DV). */
export function validarRut(rut: string): boolean {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return false;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);

  if (!/^\d+$/.test(cuerpo)) return false;
  if (cuerpo.length < 6 || cuerpo.length > 9) return false;

  return calcularDv(cuerpo) === dv;
}

/** Normaliza a la forma canónica de almacenamiento: "12345678-5". */
export function normalizarRut(rut: string): string {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return limpio;
  return `${limpio.slice(0, -1)}-${limpio.slice(-1)}`;
}

/** Formatea para presentación con puntos: "12.345.678-5". */
export function formatearRut(rut: string): string {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return rut;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  const conPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${conPuntos}-${dv}`;
}

/**
 * Formatea mientras se escribe: "123456785" → "12.345.678-5". Admite entradas
 * incompletas y descarta lo que no sea dígito o K (la K solo como DV).
 */
export function formatearRutParcial(entrada: string): string {
  const limpio = limpiarRut(entrada)
    .replace(/K(?=.)/g, '')
    .slice(0, 10);
  if (limpio.length < 2) return limpio;
  return formatearRut(limpio);
}
