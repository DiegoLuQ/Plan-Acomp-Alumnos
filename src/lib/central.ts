import mysql from 'mysql2/promise';
import type { NivelEducativo } from '@prisma/client';

import { normalizarRut, validarRut } from './rut';

/**
 * Lectura de la base central del sostenedor (`db_central.alu_alumnos`).
 *
 * Solo lectura: la sesión se abre en modo READ ONLY y nada de este módulo
 * escribe allá. La correspondencia entre colegios de esta plataforma y
 * `colegio_id` de la base central vive en la variable de entorno
 * CENTRAL_COLEGIOS ("<colegioId>:<idCentral>,..."), no en la base de datos:
 * si un ADMIN pudiera editarla, podría importar los alumnos de otro colegio.
 */

/** Id del colegio en la base central, o null si este colegio no está enlazado. */
export function idCentralDe(colegioId: string): number | null {
  for (const par of (process.env.CENTRAL_COLEGIOS ?? '').split(',')) {
    const [local, central] = par.split(':').map((s) => s.trim());
    if (local === colegioId && /^\d+$/.test(central ?? '')) return Number(central);
  }
  return null;
}

export interface AlumnoCentral {
  rut: string;
  rutValido: boolean;
  nombres: string;
  apellidos: string;
  fechaNacimiento: Date | null;
  cursoOrigen: string;
  nivel: NivelEducativo | null;
  letra: string | null;
  numeroLista: number | null;
  profesorJefe: string | null;
  promedio: number | null;
  asistencia: number | null;
  vigente: boolean;
  apoderado: {
    rut: string;
    nombre: string;
    parentesco: string | null;
    email: string | null;
    telefono: string | null;
  } | null;
}

interface FilaCentral {
  run: string;
  alumno: string;
  fecha_nacimiento: string | null;
  curso: string | null;
  nro_orden: number | null;
  profesor_jefe: string | null;
  promedio: string | null;
  porcentaje_asistencia: string | null;
  vigente: string | null;
  estado: string | null;
  contacto_academico: string | null;
  run_academico: string | null;
  parentesco: string | null;
  email_academico: string | null;
  telefonos_academico: string | null;
}

async function conectar() {
  const url = process.env.CENTRAL_DATABASE_URL;
  if (!url) throw new Error('Falta CENTRAL_DATABASE_URL en el entorno.');
  const conn = await mysql.createConnection({ uri: url, connectTimeout: 15_000, charset: 'utf8mb4' });
  await conn.query('SET SESSION TRANSACTION READ ONLY');
  return conn;
}

/** Años con alumnos cargados en la base central para ese colegio. */
export async function aniosCentral(idCentral: number): Promise<number[]> {
  const conn = await conectar();
  try {
    const [filas] = await conn.execute(
      'SELECT DISTINCT anio FROM alu_alumnos WHERE colegio_id = ? ORDER BY anio',
      [idCentral],
    );
    return (filas as { anio: number }[]).map((f) => f.anio);
  } finally {
    await conn.end();
  }
}

export async function leerAlumnosCentral(idCentral: number, anio: number): Promise<AlumnoCentral[]> {
  const conn = await conectar();
  try {
    const [filas] = await conn.execute(
      `SELECT run, alumno, fecha_nacimiento, curso, nro_orden, profesor_jefe, promedio,
              porcentaje_asistencia, vigente, estado, contacto_academico, run_academico,
              parentesco, email_academico, telefonos_academico
         FROM alu_alumnos
        WHERE colegio_id = ? AND anio = ?
        ORDER BY curso, nro_orden`,
      [idCentral, anio],
    );
    return (filas as FilaCentral[]).map(convertir);
  } finally {
    await conn.end();
  }
}

// ────────────────────────────── Conversión ──────────────────────────────

function convertir(f: FilaCentral): AlumnoCentral {
  const rutValido = validarRut(f.run ?? '');
  const { nombres, apellidos } = separarNombre(f.alumno ?? '');
  const curso = cursoDesdeCentral(f.curso ?? '');

  const rutApoderado = f.run_academico?.trim() ?? '';
  const nombreApoderado = f.contacto_academico?.trim() ?? '';
  const apoderado =
    rutApoderado && nombreApoderado && validarRut(rutApoderado)
      ? {
          rut: normalizarRut(rutApoderado),
          nombre: aTitulo(nombreApoderado),
          parentesco: parentesco(f.parentesco),
          email: correo(f.email_academico),
          telefono: f.telefonos_academico?.split('/')[0]?.trim() || null,
        }
      : null;

  return {
    rut: rutValido ? normalizarRut(f.run) : (f.run ?? ''),
    rutValido,
    nombres,
    apellidos,
    fechaNacimiento: fecha(f.fecha_nacimiento),
    cursoOrigen: f.curso ?? '',
    nivel: curso?.nivel ?? null,
    letra: curso?.letra ?? null,
    numeroLista: f.nro_orden ?? null,
    profesorJefe: f.profesor_jefe?.trim() || null,
    promedio: numero(f.promedio, 1, 7),
    asistencia: numero(f.porcentaje_asistencia, 0, 100),
    vigente: f.vigente?.toUpperCase() === 'SI' && f.estado?.toUpperCase() !== 'INACTIVO',
    apoderado,
  };
}

const PARTICULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'SAN', 'SANTA', 'VAN', 'VON', 'Y']);

/**
 * La base central guarda "NOMBRES APELLIDO_PATERNO APELLIDO_MATERNO" en un
 * solo campo. Se toman los dos últimos apellidos desde el final, cada uno con
 * sus partículas ("DE LA FUENTE"); lo que queda son los nombres.
 */
export function separarNombre(completo: string): { nombres: string; apellidos: string } {
  const p = completo.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return { nombres: aTitulo(p.join(' ')), apellidos: '' };
  if (p.length === 2) return { nombres: aTitulo(p[0]), apellidos: aTitulo(p[1]) };

  let corte = p.length;
  for (let apellidos = 0; apellidos < 2 && corte > 1; apellidos++) {
    corte--;
    while (corte > 1 && PARTICULAS.has(p[corte - 1].toUpperCase())) corte--;
  }
  return { nombres: aTitulo(p.slice(0, corte).join(' ')), apellidos: aTitulo(p.slice(corte).join(' ')) };
}

/** "1ºA" → B1/A, "2ºMB" → M2/B, "KºA" → K/A, "PKºB" → PK/B. */
export function cursoDesdeCentral(curso: string): { nivel: NivelEducativo; letra: string } | null {
  const m = curso.trim().toUpperCase().match(/^(PK|K|[1-8])\s*[º°]?\s*(M?)\s*([A-Z]{1,2})$/);
  if (!m) return null;
  const [, grado, media, letra] = m;
  if (grado === 'PK' || grado === 'K') return { nivel: grado, letra };
  const n = Number(grado);
  if (media) return n <= 4 ? { nivel: `M${n}` as NivelEducativo, letra } : null;
  return { nivel: `B${n}` as NivelEducativo, letra };
}

function aTitulo(s: string): string {
  return s
    .toLocaleLowerCase('es-CL')
    .split(/\s+/)
    .map((w, i) =>
      i > 0 && PARTICULAS.has(w.toUpperCase()) ? w : w.charAt(0).toLocaleUpperCase('es-CL') + w.slice(1),
    )
    .join(' ');
}

/** "dd-mm-aaaa" → Date (UTC, sin hora). */
function fecha(s: string | null): Date | null {
  const m = s?.trim().match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function numero(s: string | null, min: number, max: number): number | null {
  const n = Number((s ?? '').trim().replace(',', '.'));
  return s?.trim() && Number.isFinite(n) && n >= min && n <= max ? n : null;
}

function parentesco(s: string | null): string | null {
  const v = s?.trim();
  return v && v !== '0' && v.toLowerCase() !== 'no tiene' ? v : null;
}

function correo(s: string | null): string | null {
  const v = s?.trim().toLowerCase();
  return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
}
