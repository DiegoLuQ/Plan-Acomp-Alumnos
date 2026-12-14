import { NivelEducativo, ResultadoAcademico, type Matricula } from '@prisma/client';

/**
 * Criterios de promoción del Decreto 67/2018 (Arts. 10 y 11).
 * Parametrizables por establecimiento; se entregan con los valores de la norma.
 */
export interface CriteriosPromocion {
  asistenciaMinima: number;        // Art. 11: 85%
  promedioMinimo: number;          // 4.0
  promedioConUnaReprobada: number; // Art. 10 b): 4.5
  promedioConDosReprobadas: number; // Art. 10 c): 5.0
}

export const CRITERIOS_DECRETO_67: CriteriosPromocion = {
  asistenciaMinima: 85,
  promedioMinimo: 4.0,
  promedioConUnaReprobada: 4.5,
  promedioConDosReprobadas: 5.0,
};

export interface Sugerencia {
  resultado: ResultadoAcademico;
  motivo: string;
  requiereRevision: boolean;
}

type DatosCierre = Pick<
  Matricula,
  'estado' | 'promedioFinal' | 'porcentajeAsistencia' | 'asignaturasReprobadas'
>;

/**
 * Calcula la sugerencia de promoción para una matrícula.
 *
 * ⚠️ El sistema SUGIERE, nunca decide. El Decreto 67 (Art. 12) exige un análisis
 * deliberativo del director junto al equipo docente para los casos en riesgo:
 * todo caso con `requiereRevision` bloquea la aplicación del proceso hasta que
 * un ADMIN lo resuelve explícitamente.
 */
export function sugerirResultado(
  matricula: DatosCierre,
  nivelActual: NivelEducativo,
  tieneRiesgoRepitencia: boolean,
  criterios: CriteriosPromocion = CRITERIOS_DECRETO_67,
): Sugerencia {
  // 1. Situaciones administrativas que no dependen del rendimiento
  if (matricula.estado === 'RETIRADA') {
    return { resultado: 'RETIRADO', motivo: 'Matrícula retirada durante el año.', requiereRevision: false };
  }
  if (matricula.estado === 'TRASLADADA') {
    return { resultado: 'RETIRADO', motivo: 'Estudiante trasladado a otro establecimiento.', requiereRevision: false };
  }
  if (nivelActual === 'M4') {
    return { resultado: 'EGRESADO', motivo: 'Cursa IV° Medio: egresa de la enseñanza media.', requiereRevision: false };
  }

  const motivos: string[] = [];
  let repite = false;

  const asistencia = matricula.porcentajeAsistencia;
  const promedio = matricula.promedioFinal;
  const reprobadas = matricula.asignaturasReprobadas;

  // 2. Sin datos de cierre no se puede sugerir: va a revisión manual
  if (asistencia === null && promedio === null) {
    return {
      resultado: 'PENDIENTE',
      motivo: 'Sin datos de cierre académico (promedio ni asistencia). Requiere carga previa.',
      requiereRevision: true,
    };
  }

  // 3. Asistencia (Art. 11)
  if (asistencia !== null && asistencia < criterios.asistenciaMinima) {
    repite = true;
    motivos.push(
      `Asistencia ${asistencia.toFixed(1)}% inferior al ${criterios.asistenciaMinima}% exigido (Art. 11).`,
    );
  }

  // 4. Rendimiento (Art. 10)
  if (promedio !== null) {
    if (promedio < criterios.promedioMinimo) {
      repite = true;
      motivos.push(`Promedio final ${promedio.toFixed(1)} inferior a ${criterios.promedioMinimo}.`);
    } else if (reprobadas === 1 && promedio < criterios.promedioConUnaReprobada) {
      repite = true;
      motivos.push(
        `1 asignatura reprobada con promedio ${promedio.toFixed(1)} < ${criterios.promedioConUnaReprobada} (Art. 10 b).`,
      );
    } else if (reprobadas >= 2 && promedio < criterios.promedioConDosReprobadas) {
      repite = true;
      motivos.push(
        `${reprobadas} asignaturas reprobadas con promedio ${promedio.toFixed(1)} < ${criterios.promedioConDosReprobadas} (Art. 10 c).`,
      );
    }
  }

  // 5. Señal cualitativa desde las pautas: no cambia la sugerencia, pero marca revisión
  if (tieneRiesgoRepitencia) {
    motivos.push('Marcado con riesgo de repitencia en alguna pauta del año.');
  }

  if (repite) {
    return {
      resultado: 'REPITE',
      motivo: motivos.join(' '),
      // Art. 11 permite al director autorizar la promoción pese a la asistencia,
      // y el Art. 12 exige análisis del equipo: siempre revisión humana.
      requiereRevision: true,
    };
  }

  if (reprobadas > 0) {
    return {
      resultado: 'PROMOVIDO_CON_CONDICIONES',
      motivo: `Promovido con ${reprobadas} asignatura(s) reprobada(s) dentro de los márgenes del Art. 10.`,
      requiereRevision: false,
    };
  }

  return {
    resultado: 'PROMOVIDO',
    motivo: motivos.length ? motivos.join(' ') : 'Cumple los requisitos de promoción.',
    requiereRevision: tieneRiesgoRepitencia,
  };
}

/**
 * Nivel de destino según el resultado.
 * REPITE conserva el nivel; PROMOVIDO avanza según la tabla de progresión.
 */
export function nivelDestino(
  nivelActual: NivelEducativo,
  resultado: ResultadoAcademico,
  progresion: Map<NivelEducativo, NivelEducativo>,
): NivelEducativo | null {
  if (resultado === 'REPITE') return nivelActual;
  if (resultado === 'PROMOVIDO' || resultado === 'PROMOVIDO_CON_CONDICIONES') {
    const siguiente = progresion.get(nivelActual);
    return siguiente === 'EGRESO' ? null : (siguiente ?? null);
  }
  return null; // RETIRADO, EGRESADO y PENDIENTE no generan matrícula nueva
}

/** Resultados que generan una matrícula en el período de destino. */
export function generaMatricula(resultado: ResultadoAcademico): boolean {
  return (
    resultado === 'PROMOVIDO' ||
    resultado === 'PROMOVIDO_CON_CONDICIONES' ||
    resultado === 'REPITE'
  );
}
