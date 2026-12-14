import { NivelEducativo } from '@prisma/client';

/** Nombre de presentación de cada nivel. */
export const NOMBRE_NIVEL: Record<NivelEducativo, string> = {
  PK: 'Prekínder',
  K: 'Kínder',
  B1: '1° Básico',
  B2: '2° Básico',
  B3: '3° Básico',
  B4: '4° Básico',
  B5: '5° Básico',
  B6: '6° Básico',
  B7: '7° Básico',
  B8: '8° Básico',
  M1: 'I° Medio',
  M2: 'II° Medio',
  M3: 'III° Medio',
  M4: 'IV° Medio',
  EGRESO: 'Egresado',
};

/** Prefijo corto para componer el nombre del curso: "1°A", "III°B". */
export const PREFIJO_NIVEL: Record<NivelEducativo, string> = {
  PK: 'PK',
  K: 'K',
  B1: '1°',
  B2: '2°',
  B3: '3°',
  B4: '4°',
  B5: '5°',
  B6: '6°',
  B7: '7°',
  B8: '8°',
  M1: 'I°',
  M2: 'II°',
  M3: 'III°',
  M4: 'IV°',
  EGRESO: '—',
};

/** Niveles seleccionables al crear un curso (excluye EGRESO, que es terminal). */
export const NIVELES_CURSABLES: NivelEducativo[] = [
  'PK', 'K',
  'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8',
  'M1', 'M2', 'M3', 'M4',
];

/** Compone el nombre del curso a partir del nivel y la letra. */
export function nombreCurso(nivel: NivelEducativo, letra: string): string {
  return `${PREFIJO_NIVEL[nivel]}${letra.toUpperCase()}`;
}
