'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { NivelEducativo } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { NIVELES_CURSABLES, NOMBRE_NIVEL, PREFIJO_NIVEL, nombreCurso } from '@/lib/niveles';
import { normalizarRut, validarRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';

/** Valores tal como vienen del archivo, antes de validar. */
export interface FilaCruda {
  linea: number;
  anio: string;
  nivel: string;
  letra: string;
  profesor: string;
}

export interface FilaCurso extends FilaCruda {
  nombreCurso?: string;
  profesorNombre?: string;
  /** El curso ya existe: solo se actualiza el profesor jefe. */
  existente: boolean;
  errores: string[];
}

export interface ResultadoAnalisis {
  error?: string;
  filas?: FilaCurso[];
  resumen?: { validas: number; conError: number; nuevos: number; actualizados: number };
}

/** Nombres de columna aceptados, normalizados a minúscula sin acentos. */
const ALIAS: Record<keyof Omit<FilaCruda, 'linea'>, string[]> = {
  anio: ['ano', 'ano escolar', 'periodo', 'anio'],
  nivel: ['nivel', 'nivel educativo', 'grado'],
  letra: ['letra', 'letra curso', 'seccion', 'paralelo'],
  profesor: [
    'profesor jefe',
    'profesor',
    'profesora jefe',
    'profesor/a jefe',
    'docente',
    'email profesor jefe',
    'correo profesor jefe',
    'rut profesor jefe',
  ],
};

function normalizar(s: string): string {
  return s
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[°º.]/g, '')
    .replace(/\s+/g, ' ');
}

/** Compacta para comparar niveles: "1° Básico" → "1basico", "I° Medio" → "imedio". */
function compactar(s: string): string {
  return normalizar(s).replace(/\s/g, '');
}

/** Acepta el código (B1), el nombre ("1° Básico") o el prefijo ("1°", "I°"). */
const NIVEL_POR_TEXTO = new Map<string, NivelEducativo>(
  NIVELES_CURSABLES.flatMap((n) => [
    [compactar(n), n],
    [compactar(NOMBRE_NIVEL[n]), n],
    [compactar(PREFIJO_NIVEL[n]), n],
  ]),
);
NIVEL_POR_TEXTO.set('prekinder', 'PK');
NIVEL_POR_TEXTO.set('kinder', 'K');

function mapearColumnas(encabezados: string[]): Partial<Record<keyof typeof ALIAS, number>> {
  const mapa: Partial<Record<keyof typeof ALIAS, number>> = {};
  encabezados.forEach((h, i) => {
    const norm = normalizar(h);
    for (const [campo, alias] of Object.entries(ALIAS) as [keyof typeof ALIAS, string[]][]) {
      if (alias.includes(norm) && mapa[campo] === undefined) mapa[campo] = i;
    }
  });
  return mapa;
}

/**
 * Valida las filas contra los datos del colegio de la sesión. La usan tanto el
 * análisis como la importación: el servidor nunca confía en lo que devuelve el
 * cliente tras la previsualización.
 */
async function validarFilas(crudas: FilaCruda[]) {
  const { sesion, db } = await getContexto();

  const [periodos, docentes, cursos] = await Promise.all([
    prisma.periodoEscolar.findMany({ where: { colegioId: sesion.colegioId } }),
    db.usuario.findMany({
      where: {
        deletedAt: null,
        estado: 'ACTIVO',
        rol: { in: ['DOCENTE', 'ESPECIALISTA'] },
        persona: { deletedAt: null },
      },
      select: { id: true, persona: { select: { nombre: true, email: true, rut: true } } },
    }),
    db.curso.findMany({ select: { id: true, periodoId: true, nivel: true, letra: true } }),
  ]);

  const periodoActivo = periodos.find((p) => p.activo) ?? periodos.sort((a, b) => b.anio - a.anio)[0];
  const periodoPorAnio = new Map(periodos.map((p) => [String(p.anio), p]));
  const cursoExistente = new Map(cursos.map((c) => [`${c.periodoId}|${c.nivel}|${c.letra}`, c]));

  function buscarDocente(texto: string) {
    const t = texto.trim();
    if (t.includes('@')) {
      return docentes.filter((d) => d.persona.email?.toLowerCase() === t.toLowerCase());
    }
    if (/\d/.test(t) && validarRut(t)) {
      const rut = normalizarRut(t);
      return docentes.filter((d) => d.persona.rut && normalizarRut(d.persona.rut) === rut);
    }
    const nombre = normalizar(t);
    return docentes.filter((d) => normalizar(d.persona.nombre) === nombre);
  }

  const vistos = new Set<string>();
  const filas = crudas.map((c) => {
    const errores: string[] = [];

    const periodo = c.anio ? periodoPorAnio.get(c.anio.trim()) : periodoActivo;
    if (!periodo) {
      errores.push(c.anio ? `El año ${c.anio} no existe en el establecimiento` : 'No hay año escolar');
    } else if (periodo.cerrado) {
      errores.push(`El año ${periodo.anio} está cerrado`);
    }

    const nivel = c.nivel ? NIVEL_POR_TEXTO.get(compactar(c.nivel)) : undefined;
    if (!c.nivel) errores.push('Nivel vacío');
    else if (!nivel) errores.push(`Nivel "${c.nivel}" no reconocido`);

    const letra = c.letra.trim().toUpperCase();
    if (!letra) errores.push('Letra vacía');
    else if (letra.length > 2) errores.push('La letra puede tener a lo más 2 caracteres');
    else if (!/^[A-Z]+$/.test(letra)) errores.push('La letra solo admite caracteres alfabéticos');

    let profesorJefeId: string | undefined;
    let profesorNombre: string | undefined;
    if (c.profesor.trim()) {
      const candidatos = buscarDocente(c.profesor);
      if (candidatos.length === 0) errores.push(`Profesor jefe "${c.profesor}" no encontrado`);
      else if (candidatos.length > 1) errores.push(`Hay más de un docente "${c.profesor}"; use su correo`);
      else {
        profesorJefeId = candidatos[0].id;
        profesorNombre = candidatos[0].persona.nombre;
      }
    }

    let existente: { id: string } | undefined;
    if (periodo && nivel && letra) {
      const clave = `${periodo.id}|${nivel}|${letra}`;
      if (vistos.has(clave)) errores.push('Curso duplicado dentro del archivo');
      vistos.add(clave);
      existente = cursoExistente.get(clave);
    }

    const fila: FilaCurso = {
      ...c,
      letra,
      nombreCurso: nivel && letra ? nombreCurso(nivel, letra) : undefined,
      profesorNombre,
      existente: !!existente,
      errores,
    };
    return { fila, periodo, nivel, profesorJefeId, cursoId: existente?.id };
  });

  return { sesion, filas };
}

function resumir(filas: FilaCurso[]) {
  const validas = filas.filter((f) => f.errores.length === 0);
  return {
    validas: validas.length,
    conError: filas.length - validas.length,
    nuevos: validas.filter((f) => !f.existente).length,
    actualizados: validas.filter((f) => f.existente).length,
  };
}

/**
 * Analiza el archivo SIN escribir nada en la base de datos.
 * Devuelve la previsualización para que el usuario confirme antes de importar.
 */
export async function analizarArchivoCursos(formData: FormData): Promise<ResultadoAnalisis> {
  const { sesion } = await getContexto();
  exigir(sesion, 'curso.gestionar');

  const archivo = formData.get('archivo') as File | null;
  if (!archivo || archivo.size === 0) return { error: 'Seleccione un archivo.' };
  if (archivo.size > 5 * 1024 * 1024) return { error: 'El archivo supera los 5 MB.' };

  let filas: unknown[][];
  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    const libro = XLSX.read(buffer, { type: 'buffer' });
    const hoja = libro.Sheets[libro.SheetNames[0]];
    filas = XLSX.utils.sheet_to_json(hoja, { header: 1, blankrows: false, defval: '' });
  } catch {
    return { error: 'No se pudo leer el archivo. Verifique que sea un Excel (.xlsx) o CSV válido.' };
  }

  if (filas.length < 2) return { error: 'El archivo no contiene datos.' };

  const encabezados = (filas[0] as unknown[]).map((h) => String(h ?? ''));
  const mapa = mapearColumnas(encabezados);

  const faltantes = (['nivel', 'letra'] as const).filter((c) => mapa[c] === undefined);
  if (faltantes.length > 0) {
    return {
      error:
        `Faltan columnas obligatorias: ${faltantes.join(', ')}. ` +
        `Encabezados encontrados: ${encabezados.filter(Boolean).join(', ')}.`,
    };
  }

  const crudas: FilaCruda[] = [];
  for (let i = 1; i < filas.length; i++) {
    const fila = filas[i] as unknown[];
    const valor = (campo: keyof typeof ALIAS) =>
      mapa[campo] !== undefined ? String(fila[mapa[campo]!] ?? '').trim() : '';

    const cruda: FilaCruda = {
      linea: i + 1,
      anio: valor('anio'),
      nivel: valor('nivel'),
      letra: valor('letra'),
      profesor: valor('profesor'),
    };
    // Fila completamente vacía: se ignora en silencio
    if (!cruda.anio && !cruda.nivel && !cruda.letra && !cruda.profesor) continue;
    crudas.push(cruda);
  }

  if (crudas.length === 0) return { error: 'El archivo no contiene datos.' };
  if (crudas.length > 500) return { error: 'El archivo supera las 500 filas.' };

  const { filas: validadas } = await validarFilas(crudas);
  const resultado = validadas.map((v) => v.fila);
  return { filas: resultado, resumen: resumir(resultado) };
}

export interface ResultadoImportacion {
  error?: string;
  creados?: number;
  actualizados?: number;
}

/**
 * Crea los cursos válidos. Si el curso ya existe en ese año solo se actualiza su
 * profesor jefe, así que reimportar el mismo archivo no duplica nada.
 */
export async function importarCursos(filasJson: string): Promise<ResultadoImportacion> {
  const { sesion } = await getContexto();
  exigir(sesion, 'curso.gestionar');

  let crudas: FilaCruda[];
  try {
    const recibidas = JSON.parse(filasJson) as FilaCruda[];
    crudas = recibidas.slice(0, 500).map((f) => ({
      linea: Number(f.linea) || 0,
      anio: String(f.anio ?? ''),
      nivel: String(f.nivel ?? ''),
      letra: String(f.letra ?? ''),
      profesor: String(f.profesor ?? ''),
    }));
  } catch {
    return { error: 'Datos de importación inválidos.' };
  }

  // Se revalida todo en el servidor: los errores de la previsualización no se confían.
  const { filas } = await validarFilas(crudas);
  const validas = filas.filter((v) => v.fila.errores.length === 0);
  if (validas.length === 0) return { error: 'No hay filas válidas para importar.' };

  let creados = 0;
  let actualizados = 0;

  await prisma.$transaction(
    async (tx) => {
      for (const v of validas) {
        if (v.cursoId) {
          // Solo se toca el profesor jefe si el archivo lo indica.
          if (v.profesorJefeId) {
            // El cursoId salió del cliente tenant en validarFilas: pertenece al colegio.
            await tx.curso.update({
              where: { id: v.cursoId },
              data: { profesorJefeId: v.profesorJefeId },
            });
            actualizados++;
          }
          continue;
        }
        await tx.curso.create({
          data: {
            colegioId: sesion.colegioId,
            periodoId: v.periodo!.id,
            nivel: v.nivel!,
            letra: v.fila.letra,
            nombre: v.fila.nombreCurso!,
            profesorJefeId: v.profesorJefeId ?? null,
          },
        });
        creados++;
      }
    },
    { timeout: 30_000 },
  );

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'IMPORTAR_CURSOS',
    entidad: 'Curso',
    entidadId: sesion.colegioId,
    detalles: { creados, actualizados, cursos: validas.map((v) => v.fila.nombreCurso) },
  });

  revalidatePath('/admin/cursos');
  return { creados, actualizados };
}
