'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import { exigir } from '@/lib/permisos';
import { calcularDiff, registrarAuditoria } from '@/lib/audit';
import { exigirSesion } from '@/lib/session';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

/** URL del logo: opcional; vacío se guarda como null. Solo http(s), para que nadie cuele `javascript:` o `data:`. */
const esquemaLogo = z
  .string()
  .trim()
  .max(500, 'La URL del logo es demasiado larga.')
  .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'La URL del logo debe comenzar con http:// o https://.')
  .transform((v) => v || null);

const esquema = z.object({
  nombre: z.string().trim().min(1, 'Ingrese el nombre del establecimiento.'),
  logoUrl: esquemaLogo,
  rbd: z
    .string()
    .trim()
    .min(1, 'Ingrese el RBD.')
    .regex(/^\d+$/, 'El RBD debe ser numérico.'),
  anio: z.coerce
    .number()
    .int()
    .min(2000, 'Año escolar fuera de rango.')
    .max(2100, 'Año escolar fuera de rango.'),
});

/**
 * Crea un establecimiento nuevo.
 *
 * ⚠️ Es la única escritura del sistema que existe por encima del límite de
 * tenant, y por eso usa el cliente base: `Colegio` es la raíz del aislamiento y
 * no puede filtrarse por sí mismo. La barrera es el permiso `colegio.crear`,
 * que solo tiene SUPERADMIN.
 *
 * Crea además el primer año escolar: sin un período activo el establecimiento
 * no puede tener cursos, matrículas ni pautas.
 */
export async function crearColegio(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const sesion = await exigirSesion();
  exigir(sesion, 'colegio.crear');

  const parsed = esquema.safeParse({
    nombre: formData.get('nombre'),
    rbd: formData.get('rbd'),
    anio: formData.get('anio'),
    logoUrl: formData.get('logoUrl') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { nombre, rbd, anio, logoUrl } = parsed.data;

  const existente = await prisma.colegio.findFirst({ where: { rbd } });
  if (existente) {
    return { error: `El RBD ${rbd} ya está registrado (${existente.nombre}).` };
  }

  const colegio = await prisma.colegio.create({
    data: {
      nombre,
      rbd,
      logoUrl,
      periodos: { create: { anio, activo: true } },
    },
  });

  await registrarAuditoria({
    colegioId: colegio.id,
    usuarioId: sesion.usuarioId,
    accion: 'CREAR_COLEGIO',
    entidad: 'Colegio',
    entidadId: colegio.id,
    detalles: { nombre, rbd, anioInicial: anio, creadoPor: sesion.email },
  });

  revalidatePath('/plataforma/colegios');
  return {
    exito: `${nombre} creado con el año escolar ${anio}. Entre al establecimiento desde el selector del encabezado para cargar cursos y usuarios.`,
  };
}

const esquemaEdicion = esquema.omit({ anio: true }).extend({ colegioId: z.string().uuid() });

/**
 * Edita los datos de identificación de cualquier establecimiento: nombre, RBD y
 * logo (que se imprime en la pauta y en la carta de compromiso).
 *
 * A diferencia de `guardarEstablecimiento` (ADMIN, solo el colegio de la
 * sesión), aquí el `colegioId` sí viene del formulario: la barrera es
 * `colegio.crear`, que solo tiene SUPERADMIN.
 */
export async function editarColegio(_prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  const sesion = await exigirSesion();
  exigir(sesion, 'colegio.crear');

  const parsed = esquemaEdicion.safeParse({
    colegioId: formData.get('colegioId'),
    nombre: formData.get('nombre'),
    rbd: formData.get('rbd'),
    logoUrl: formData.get('logoUrl') ?? '',
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { colegioId, ...datos } = parsed.data;

  const actual = await prisma.colegio.findFirst({ where: { id: colegioId } });
  if (!actual) return { error: 'Establecimiento no encontrado.' };

  if (datos.rbd !== actual.rbd) {
    const choque = await prisma.colegio.findFirst({
      where: { rbd: datos.rbd, id: { not: colegioId } },
    });
    if (choque) return { error: `El RBD ${datos.rbd} ya pertenece a ${choque.nombre}.` };
  }

  await prisma.colegio.update({ where: { id: colegioId }, data: datos });

  await registrarAuditoria({
    colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_COLEGIO',
    entidad: 'Colegio',
    entidadId: colegioId,
    detalles: calcularDiff(actual as unknown as Record<string, unknown>, datos),
  });

  // El nombre aparece en el encabezado y el selector de establecimientos.
  revalidatePath('/', 'layout');
  return { exito: 'Establecimiento actualizado.' };
}

/**
 * Activa o desactiva un establecimiento.
 *
 * Un colegio inactivo desaparece del login y del selector,
 * pero conserva todos sus datos: es una baja reversible, no un borrado.
 */
export async function alternarActivoColegio(colegioId: string) {
  const sesion = await exigirSesion();
  exigir(sesion, 'colegio.crear');

  const colegio = await prisma.colegio.findFirst({ where: { id: colegioId } });
  if (!colegio) throw new Error('Establecimiento no encontrado.');

  if (colegio.id === sesion.colegioId && colegio.activo) {
    throw new Error('No puede desactivar el establecimiento en el que está trabajando.');
  }

  await prisma.colegio.update({
    where: { id: colegioId },
    data: { activo: !colegio.activo },
  });

  await registrarAuditoria({
    colegioId: colegio.id,
    usuarioId: sesion.usuarioId,
    accion: 'EDITAR_COLEGIO',
    entidad: 'Colegio',
    entidadId: colegio.id,
    detalles: { activo: !colegio.activo },
  });

  revalidatePath('/plataforma/colegios');
}
