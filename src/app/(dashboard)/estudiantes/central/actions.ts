'use server';

import { revalidatePath } from 'next/cache';
import type { NivelEducativo } from '@prisma/client';

import { getContexto, getPeriodoActivo } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { aniosCentral, idCentralDe, leerAlumnosCentral, type AlumnoCentral } from '@/lib/central';
import { nombreCurso } from '@/lib/niveles';
import { prisma } from '@/lib/prisma';

export interface ResumenCentral {
  error?: string;
  anio?: number;
  total?: number;
  nuevos?: number;
  actualizados?: number;
  restaurados?: number;
  /** No vigentes en la base central que aquí siguen matriculados: se marcan retirados. */
  retirados?: number;
  /** No vigentes en la base central que aquí no existen: se ignoran. */
  ignorados?: number;
  cursosNuevos?: string[];
  conError?: { rut: string; motivo: string }[];
}

export interface ResultadoCentral {
  error?: string;
  creados?: number;
  actualizados?: number;
  restaurados?: number;
  retirados?: number;
  cursosCreados?: number;
  apoderadosVinculados?: number;
}

/** Quita acentos y mayúsculas para comparar nombres de personas. */
function normalizarNombre(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

const claveCurso = (nivel: NivelEducativo, letra: string) => `${nivel}-${letra}`;

/**
 * Lee la base central y lo cruza con lo que ya existe en el colegio de la
 * sesión. No escribe nada: lo usan tanto la previsualización como la importación.
 */
async function planificar() {
  const { sesion, db } = await getContexto();
  exigir(sesion, 'estudiante.importar');

  const periodo = await getPeriodoActivo();
  if (!periodo) return { error: 'No hay un año escolar activo.' } as const;
  if (periodo.cerrado) return { error: `El año ${periodo.anio} está cerrado.` } as const;

  const idCentral = idCentralDe(sesion.colegioId);
  if (idCentral === null) {
    return {
      error:
        'Este establecimiento no está enlazado con la base central. Configure CENTRAL_COLEGIOS en el servidor.',
    } as const;
  }

  let alumnos: AlumnoCentral[];
  let anios: number[] = [];
  try {
    alumnos = await leerAlumnosCentral(idCentral, periodo.anio);
    if (alumnos.length === 0) anios = await aniosCentral(idCentral);
  } catch (e) {
    console.error('[central] Error al leer alu_alumnos:', e);
    return { error: 'No se pudo conectar con la base central. Intente nuevamente más tarde.' } as const;
  }

  // Se importa siempre al año activo: si la base central no lo tiene, se avisa
  // en vez de mezclar la nómina de un año con la matrícula de otro.
  if (alumnos.length === 0) {
    return {
      error:
        `La base central no tiene alumnos de ${periodo.anio}, que es el año activo. ` +
        (anios.length
          ? `Años disponibles allá: ${anios.join(', ')}. Active ese año en el selector de año o créelo en Administración → Años escolares.`
          : 'Tampoco tiene alumnos de otros años para este establecimiento.'),
    } as const;
  }

  const conError: { rut: string; motivo: string }[] = [];
  const vistos = new Set<string>();
  const validos: AlumnoCentral[] = [];
  for (const a of alumnos) {
    const motivo = !a.rutValido
      ? 'RUN inválido'
      : !a.nombres || !a.apellidos
        ? 'Nombre incompleto'
        : !a.nivel || !a.letra
          ? `Curso "${a.cursoOrigen}" no reconocido`
          : vistos.has(a.rut)
            ? 'RUN duplicado'
            : null;
    if (motivo) conError.push({ rut: a.rut, motivo });
    else {
      vistos.add(a.rut);
      validos.push(a);
    }
  }

  const [estudiantes, cursos] = await Promise.all([
    // Incluye los eliminados: reimportar un RUT restaura al estudiante.
    db.estudiante.findMany({ select: { id: true, rut: true, deletedAt: true } }),
    db.curso.findMany({ where: { periodoId: periodo.id }, select: { id: true, nivel: true, letra: true } }),
  ]);
  const porRut = new Map(estudiantes.map((e) => [e.rut, e]));
  const cursosExistentes = new Set(cursos.map((c) => claveCurso(c.nivel, c.letra)));

  const vigentes = validos.filter((a) => a.vigente);
  const noVigentes = validos.filter((a) => !a.vigente);

  const cursosNuevos = [
    ...new Map(
      vigentes
        .filter((a) => !cursosExistentes.has(claveCurso(a.nivel!, a.letra!)))
        .map((a) => [claveCurso(a.nivel!, a.letra!), nombreCurso(a.nivel!, a.letra!)]),
    ).values(),
  ];

  return {
    sesion,
    db,
    periodo,
    vigentes,
    noVigentes,
    conError,
    porRut,
    cursosNuevos,
    total: alumnos.length,
  } as const;
}

export async function analizarCentral(): Promise<ResumenCentral> {
  const plan = await planificar();
  if ('error' in plan) return { error: plan.error };

  const { vigentes, noVigentes, porRut } = plan;
  return {
    anio: plan.periodo.anio,
    total: plan.total,
    nuevos: vigentes.filter((a) => !porRut.has(a.rut)).length,
    actualizados: vigentes.filter((a) => porRut.get(a.rut) && !porRut.get(a.rut)!.deletedAt).length,
    restaurados: vigentes.filter((a) => porRut.get(a.rut)?.deletedAt).length,
    retirados: noVigentes.filter((a) => porRut.get(a.rut) && !porRut.get(a.rut)!.deletedAt).length,
    ignorados: noVigentes.filter((a) => !porRut.get(a.rut) || porRut.get(a.rut)!.deletedAt).length,
    cursosNuevos: plan.cursosNuevos,
    conError: plan.conError,
  };
}

/**
 * Trae la nómina vigente de la base central al año activo. Idempotente:
 * upsert por (colegioId, rut) y por (estudiante, período). Vuelve a leer la
 * base central en vez de confiar en lo que mostró la previsualización.
 */
export async function importarCentral(): Promise<ResultadoCentral> {
  const plan = await planificar();
  if ('error' in plan) return { error: plan.error };
  const { sesion, db, periodo, vigentes, noVigentes, porRut } = plan;
  const colegioId = sesion.colegioId;

  // ── Cursos: se crean los que falten, con profesor jefe si su nombre calza
  //    con un único usuario activo del colegio.
  const usuarios = await db.usuario.findMany({
    where: { deletedAt: null, estado: 'ACTIVO' },
    select: { id: true, persona: { select: { nombre: true } } },
  });
  const usuariosPorNombre = new Map<string, string | null>();
  for (const u of usuarios) {
    const k = normalizarNombre(u.persona.nombre);
    usuariosPorNombre.set(k, usuariosPorNombre.has(k) ? null : u.id);
  }

  const cursos = new Map(
    (
      await db.curso.findMany({
        where: { periodoId: periodo.id },
        select: { id: true, nivel: true, letra: true, nombre: true, profesorJefeId: true },
      })
    ).map((c) => [claveCurso(c.nivel, c.letra), c]),
  );

  let cursosCreados = 0;
  for (const a of vigentes) {
    const clave = claveCurso(a.nivel!, a.letra!);
    if (cursos.has(clave)) continue;
    const profesorJefeId = a.profesorJefe ? usuariosPorNombre.get(normalizarNombre(a.profesorJefe)) ?? null : null;
    const creado = await db.curso.create({
      data: {
        colegioId,
        periodoId: periodo.id,
        nivel: a.nivel!,
        letra: a.letra!,
        nombre: nombreCurso(a.nivel!, a.letra!),
        profesorJefeId,
      },
    });
    cursos.set(clave, creado);
    cursosCreados++;
  }

  // ── Estado actual, precargado para no consultar fila por fila.
  const [matriculas, apoderados, vinculos] = await Promise.all([
    db.matricula.findMany({ where: { periodoId: periodo.id }, select: { id: true, estudianteId: true, estado: true } }),
    db.apoderado.findMany({ select: { id: true, rut: true, email: true, telefono: true, deletedAt: true } }),
    prisma.apoderadoEstudiante.findMany({
      where: { estudiante: { colegioId } },
      select: { apoderadoId: true, estudianteId: true },
    }),
  ]);
  const matriculaDe = new Map(matriculas.map((m) => [m.estudianteId, m]));
  const apoderadoPorRut = new Map(apoderados.map((a) => [a.rut, a]));
  const vinculados = new Set(vinculos.map((v) => `${v.apoderadoId}-${v.estudianteId}`));

  let creados = 0;
  let actualizados = 0;
  let restaurados = 0;
  let retirados = 0;
  let apoderadosVinculados = 0;

  const LOTE = 100;
  for (let i = 0; i < vigentes.length; i += LOTE) {
    const lote = vigentes.slice(i, i + LOTE);

    await prisma.$transaction(
      async (tx) => {
        for (const a of lote) {
          const datosEstudiante = {
            nombres: a.nombres,
            apellidos: a.apellidos,
            fechaNacimiento: a.fechaNacimiento,
            estado: 'ACTIVO' as const,
            deletedAt: null,
          };

          let estudianteId: string;
          const existente = porRut.get(a.rut);
          if (existente) {
            await tx.estudiante.update({ where: { id: existente.id }, data: datosEstudiante });
            estudianteId = existente.id;
            if (existente.deletedAt) restaurados++;
            else actualizados++;
          } else {
            const nuevo = await tx.estudiante.create({ data: { colegioId, rut: a.rut, ...datosEstudiante } });
            estudianteId = nuevo.id;
            creados++;
          }

          const curso = cursos.get(claveCurso(a.nivel!, a.letra!))!;
          const datosMatricula = {
            cursoId: curso.id,
            cursoTexto: curso.nombre,
            numeroLista: a.numeroLista,
            estado: 'VIGENTE' as const,
            ...(a.promedio !== null ? { promedioFinal: a.promedio } : {}),
            ...(a.asistencia !== null ? { porcentajeAsistencia: a.asistencia } : {}),
          };
          const matricula = matriculaDe.get(estudianteId);
          if (matricula) {
            await tx.matricula.update({ where: { id: matricula.id }, data: datosMatricula });
          } else {
            await tx.matricula.create({
              data: { colegioId, estudianteId, periodoId: periodo.id, ...datosMatricula },
            });
          }

          if (a.apoderado) {
            let apoderado = apoderadoPorRut.get(a.apoderado.rut);
            if (!apoderado) {
              apoderado = await tx.apoderado.create({
                data: {
                  colegioId,
                  rut: a.apoderado.rut,
                  nombre: a.apoderado.nombre,
                  email: a.apoderado.email,
                  telefono: a.apoderado.telefono,
                },
                select: { id: true, rut: true, email: true, telefono: true, deletedAt: true },
              });
              apoderadoPorRut.set(apoderado.rut, apoderado);
            } else if (apoderado.deletedAt || (!apoderado.email && a.apoderado.email) || (!apoderado.telefono && a.apoderado.telefono)) {
              // Solo se completan datos faltantes: no se pisa lo que el colegio corrigió a mano.
              apoderado = await tx.apoderado.update({
                where: { id: apoderado.id },
                data: {
                  deletedAt: null,
                  email: apoderado.email ?? a.apoderado.email,
                  telefono: apoderado.telefono ?? a.apoderado.telefono,
                },
                select: { id: true, rut: true, email: true, telefono: true, deletedAt: true },
              });
              apoderadoPorRut.set(apoderado.rut, apoderado);
            }

            const clave = `${apoderado.id}-${estudianteId}`;
            if (!vinculados.has(clave)) {
              await tx.apoderadoEstudiante.create({
                data: { apoderadoId: apoderado.id, estudianteId, parentesco: a.apoderado.parentesco, esTitular: true },
              });
              vinculados.add(clave);
              apoderadosVinculados++;
            }
          }
        }
      },
      { timeout: 60_000 },
    );
  }

  // ── No vigentes en la base central: si aquí siguen matriculados, se retiran.
  const aRetirar = noVigentes
    .map((a) => porRut.get(a.rut))
    .filter((e): e is NonNullable<typeof e> => Boolean(e && !e.deletedAt))
    .map((e) => matriculaDe.get(e.id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m && m.estado === 'VIGENTE'))
    .map((m) => m.id);
  if (aRetirar.length > 0) {
    const r = await prisma.matricula.updateMany({
      where: { id: { in: aRetirar }, colegioId },
      data: { estado: 'RETIRADA', fechaRetiro: new Date(), motivoRetiro: 'No vigente en la base central' },
    });
    retirados = r.count;
  }

  await registrarAuditoria({
    colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'IMPORTAR_ESTUDIANTES',
    entidad: 'Estudiante',
    entidadId: periodo.id,
    detalles: {
      fuente: 'db_central',
      anio: periodo.anio,
      creados,
      actualizados,
      restaurados,
      retirados,
      cursosCreados,
      apoderadosVinculados,
      conError: plan.conError.length,
    },
  });

  revalidatePath('/estudiantes');
  revalidatePath('/admin/cursos');
  return { creados, actualizados, restaurados, retirados, cursosCreados, apoderadosVinculados };
}
