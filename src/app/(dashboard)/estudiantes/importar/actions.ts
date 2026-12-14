'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';

import { getContexto, getPeriodoActivo } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { normalizarRut, validarRut } from '@/lib/rut';
import { prisma } from '@/lib/prisma';

export interface FilaImportacion {
  linea: number;
  rut: string;
  nombres: string;
  apellidos: string;
  curso: string;
  numeroLista?: number;
  apoderadoNombre?: string;
  apoderadoRut?: string;
  apoderadoEmail?: string;
  errores: string[];
}

export interface ResultadoAnalisis {
  error?: string;
  filas?: FilaImportacion[];
  cursosDisponibles?: string[];
  resumen?: { validas: number; conError: number; nuevos: number; actualizados: number };
}

/** Nombres de columna aceptados, normalizados a minúscula sin acentos. */
const ALIAS: Record<string, string[]> = {
  rut: ['rut', 'run', 'rut alumno', 'rut estudiante'],
  nombres: ['nombres', 'nombre', 'nombres alumno'],
  apellidos: ['apellidos', 'apellido', 'apellidos alumno', 'apellido paterno y materno'],
  curso: ['curso', 'nivel', 'letra curso'],
  numeroLista: ['n lista', 'numero lista', 'nro lista', 'n', 'numero de lista'],
  apoderadoNombre: ['apoderado', 'nombre apoderado', 'apoderado nombre'],
  apoderadoRut: ['rut apoderado', 'apoderado rut'],
  apoderadoEmail: ['email apoderado', 'correo apoderado', 'apoderado email'],
};

function normalizarEncabezado(s: string): string {
  return s
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[°.]/g, '')
    .replace(/\s+/g, ' ');
}

function mapearColumnas(encabezados: string[]): Record<string, number> {
  const mapa: Record<string, number> = {};
  encabezados.forEach((h, i) => {
    const norm = normalizarEncabezado(h);
    for (const [campo, alias] of Object.entries(ALIAS)) {
      if (alias.includes(norm) && mapa[campo] === undefined) {
        mapa[campo] = i;
      }
    }
  });
  return mapa;
}

/**
 * Analiza el archivo SIN escribir nada en la base de datos.
 * Devuelve la previsualización para que el usuario confirme antes de importar.
 */
export async function analizarArchivo(formData: FormData): Promise<ResultadoAnalisis> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.importar');

  const periodo = await getPeriodoActivo();
  if (!periodo) return { error: 'No hay un año escolar activo.' };
  if (periodo.cerrado) return { error: `El año ${periodo.anio} está cerrado.` };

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

  const faltantes = ['rut', 'nombres', 'apellidos'].filter((c) => mapa[c] === undefined);
  if (faltantes.length > 0) {
    return {
      error:
        `Faltan columnas obligatorias: ${faltantes.join(', ')}. ` +
        `Encabezados encontrados: ${encabezados.filter(Boolean).join(', ')}.`,
    };
  }

  const cursos = await db.curso.findMany({
    where: { periodoId: periodo.id },
    select: { id: true, nombre: true },
  });
  const cursosPorNombre = new Map(cursos.map((c) => [normalizarEncabezado(c.nombre), c]));

  const existentes = await db.estudiante.findMany({
    where: { deletedAt: null },
    select: { rut: true },
  });
  const rutsExistentes = new Set(existentes.map((e) => e.rut));

  const vistos = new Set<string>();
  const resultado: FilaImportacion[] = [];

  for (let i = 1; i < filas.length; i++) {
    const fila = filas[i] as unknown[];
    const valor = (campo: string) =>
      mapa[campo] !== undefined ? String(fila[mapa[campo]] ?? '').trim() : '';

    const rutBruto = valor('rut');
    const nombres = valor('nombres');
    const apellidos = valor('apellidos');
    const curso = valor('curso');

    // Fila completamente vacía: se ignora en silencio
    if (!rutBruto && !nombres && !apellidos) continue;

    const errores: string[] = [];

    if (!rutBruto) errores.push('RUT vacío');
    else if (!validarRut(rutBruto)) errores.push('RUT inválido (dígito verificador)');

    if (!nombres) errores.push('Nombres vacíos');
    if (!apellidos) errores.push('Apellidos vacíos');

    const rut = rutBruto && validarRut(rutBruto) ? normalizarRut(rutBruto) : rutBruto;

    if (rut && vistos.has(rut)) errores.push('RUT duplicado dentro del archivo');
    if (rut) vistos.add(rut);

    if (curso && !cursosPorNombre.has(normalizarEncabezado(curso))) {
      errores.push(`El curso "${curso}" no existe en ${periodo.anio}`);
    }

    const numeroListaBruto = valor('numeroLista');
    const numeroLista = numeroListaBruto ? Number(numeroListaBruto) : undefined;
    if (numeroListaBruto && Number.isNaN(numeroLista)) errores.push('N° de lista no numérico');

    const apoderadoRut = valor('apoderadoRut');
    if (apoderadoRut && !validarRut(apoderadoRut)) errores.push('RUT del apoderado inválido');

    resultado.push({
      linea: i + 1,
      rut,
      nombres,
      apellidos,
      curso,
      numeroLista: Number.isNaN(numeroLista) ? undefined : numeroLista,
      apoderadoNombre: valor('apoderadoNombre') || undefined,
      apoderadoRut: apoderadoRut || undefined,
      apoderadoEmail: valor('apoderadoEmail') || undefined,
      errores,
    });
  }

  const validas = resultado.filter((f) => f.errores.length === 0);

  return {
    filas: resultado,
    cursosDisponibles: cursos.map((c) => c.nombre),
    resumen: {
      validas: validas.length,
      conError: resultado.length - validas.length,
      nuevos: validas.filter((f) => !rutsExistentes.has(f.rut)).length,
      actualizados: validas.filter((f) => rutsExistentes.has(f.rut)).length,
    },
  };
}

export interface ResultadoImportacion {
  error?: string;
  creados?: number;
  actualizados?: number;
  matriculados?: number;
  apoderadosVinculados?: number;
}

/**
 * Ejecuta la importación de las filas válidas.
 * Usa upsert por (colegioId, rut), así que reimportar el mismo archivo
 * actualiza en vez de duplicar.
 */
export async function importarEstudiantes(
  filasJson: string,
): Promise<ResultadoImportacion> {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.importar');

  const periodo = await getPeriodoActivo();
  if (!periodo) return { error: 'No hay un año escolar activo.' };
  if (periodo.cerrado) return { error: `El año ${periodo.anio} está cerrado.` };

  let filas: FilaImportacion[];
  try {
    filas = JSON.parse(filasJson);
  } catch {
    return { error: 'Datos de importación inválidos.' };
  }

  const validas = filas.filter((f) => f.errores.length === 0);
  if (validas.length === 0) return { error: 'No hay filas válidas para importar.' };

  const cursos = await db.curso.findMany({
    where: { periodoId: periodo.id },
    select: { id: true, nombre: true },
  });
  const cursosPorNombre = new Map(cursos.map((c) => [normalizarEncabezado(c.nombre), c]));

  let creados = 0;
  let actualizados = 0;
  let matriculados = 0;
  let apoderadosVinculados = 0;

  // Lotes de 100 para no mantener una transacción demasiado larga.
  const LOTE = 100;
  for (let i = 0; i < validas.length; i += LOTE) {
    const lote = validas.slice(i, i + LOTE);

    await prisma.$transaction(async (tx) => {
      for (const fila of lote) {
        const existente = await tx.estudiante.findFirst({
          where: { colegioId: sesion.colegioId, rut: fila.rut },
        });

        let estudianteId: string;

        if (existente) {
          await tx.estudiante.update({
            where: { id: existente.id },
            data: { nombres: fila.nombres, apellidos: fila.apellidos, deletedAt: null },
          });
          estudianteId = existente.id;
          actualizados++;
        } else {
          const nuevo = await tx.estudiante.create({
            data: {
              colegioId: sesion.colegioId,
              rut: fila.rut,
              nombres: fila.nombres,
              apellidos: fila.apellidos,
            },
          });
          estudianteId = nuevo.id;
          creados++;
        }

        // Matrícula del período activo
        const curso = fila.curso ? cursosPorNombre.get(normalizarEncabezado(fila.curso)) : undefined;
        if (curso) {
          const matriculaExistente = await tx.matricula.findFirst({
            where: { estudianteId, periodoId: periodo.id },
          });

          if (matriculaExistente) {
            await tx.matricula.update({
              where: { id: matriculaExistente.id },
              data: {
                cursoId: curso.id,
                cursoTexto: curso.nombre,
                numeroLista: fila.numeroLista ?? matriculaExistente.numeroLista,
                estado: 'VIGENTE',
              },
            });
          } else {
            await tx.matricula.create({
              data: {
                colegioId: sesion.colegioId,
                estudianteId,
                periodoId: periodo.id,
                cursoId: curso.id,
                cursoTexto: curso.nombre,
                numeroLista: fila.numeroLista ?? null,
              },
            });
            matriculados++;
          }
        }

        // Apoderado, si viene en el archivo
        if (fila.apoderadoRut && fila.apoderadoNombre) {
          const rutApoderado = normalizarRut(fila.apoderadoRut);
          let apoderado = await tx.apoderado.findFirst({
            where: { colegioId: sesion.colegioId, rut: rutApoderado },
          });

          if (!apoderado) {
            apoderado = await tx.apoderado.create({
              data: {
                colegioId: sesion.colegioId,
                rut: rutApoderado,
                nombre: fila.apoderadoNombre,
                email: fila.apoderadoEmail ?? null,
              },
            });
          } else if (fila.apoderadoEmail && !apoderado.email) {
            await tx.apoderado.update({
              where: { id: apoderado.id },
              data: { email: fila.apoderadoEmail },
            });
          }

          const vinculo = await tx.apoderadoEstudiante.findUnique({
            where: { apoderadoId_estudianteId: { apoderadoId: apoderado.id, estudianteId } },
          });
          if (!vinculo) {
            await tx.apoderadoEstudiante.create({
              data: { apoderadoId: apoderado.id, estudianteId, esTitular: true },
            });
            apoderadosVinculados++;
          }
        }
      }
    }, { timeout: 30_000 });
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'IMPORTAR_ESTUDIANTES',
    entidad: 'Estudiante',
    entidadId: periodo.id,
    detalles: { creados, actualizados, matriculados, apoderadosVinculados, anio: periodo.anio },
  });

  revalidatePath('/estudiantes');
  return { creados, actualizados, matriculados, apoderadosVinculados };
}
