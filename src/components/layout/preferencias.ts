/**
 * Preferencia del sidebar colapsado (solo visual: no es dato sensible).
 * Vive aparte porque la leen el layout (servidor) y MarcoPanel (cliente): una
 * constante importada desde un archivo 'use client' llega al servidor como
 * referencia, no como su valor.
 */
export const COOKIE_SIDEBAR = 'sidebar_colapsado';
