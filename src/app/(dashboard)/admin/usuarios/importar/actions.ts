'use server';

import { revalidatePath } from 'next/cache';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { Rol } from '@prisma/client';

import { getContexto } from '@/lib/session';
import { ETIQUETA_ROL, exigir } from '@/lib/permisos';
import { registrarAuditoria } from '@/lib/audit';
import { normalizarRut, validarRut } from '@/lib/rut';
import { ejecutarAlta, planificarAlta, type DatosAlta, type PlanAlta } from '../alta';

/** Lo que se devuelve al navegador. La contraseña nunca viaja de vuelta. */
export interface FilaUsuario {
  linea: number;
  nombre: string;
  rut: string;
  email: string;
  rol: string;
  accion?: 'nueva' | 'vincular';
  errores: string[];
}

export interface ResultadoAnalisis {
  error?: string;
  filas?: FilaUsuario[];
  resumen?: { validas: number; conError: number; nuevas: number; vinculadas: number };
}

export interface ResultadoImportacion {
  error?: string;
  creados?: number;
  vinculados?: number;
  fallidos?: { linea: number; nombre: string; error: string }[];
}

const MAX_FILAS = 200;

/** Nombres de columna aceptados, normalizados a minúscula sin acentos. */
const ALIAS = {
  nombre: ['nombre', 'nombre completo', 'nombres'],
  rut: ['rut', 'run'],
  email: ['correo', 'correo electronico', 'email', 'e-mail', 'mail'],
  rol: ['rol', 'cargo', 'perfil'],
  password: ['contrasena', 'contrasena inicial', 'password', 'clave', 'clave inicial'],
} as const;

type Campo = keyof typeof ALIAS;

function normalizar(s: string): string {
  return s
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');
}

/** Acepta el código (DOCENTE) o la etiqueta (Docente, Administrador...). */
const ROL_POR_TEXTO = new Map<string, Rol>(
  (Object.keys(ETIQUETA_ROL) as Rol[]).flatMap((r) => [
    [normalizar(r), r],
    [normalizar(ETIQUETA_ROL[r]), r],
  ]),
);

const esquemaFila = z.object({
  nombre: z.string().min(1, 'Nombre vacío'),
  rut: z.string().min(1, 'RUT vacío').refine(validarRut, 'RUT inválido (dígito verificador)'),
  email: z.string().min(1, 'Correo vacío').email('Correo inválido'),
});

interface FilaLeida extends DatosAlta {
  linea: number;
  rolTexto: string;
}

/** Lee el archivo y devuelve las filas no vacías, o un error de formato. */
async function leerArchivo(formData: FormData): Promise<{ error: string } | { filas: FilaLeida[] }> {
  const archivo = formData.get('archivo') as File | null;
  if (!archivo || archivo.size === 0) return { error: 'Seleccione un archivo.' };
  if (archivo.size > 5 * 1024 * 1024) return { error: 'El archivo supera los 5 MB.' };

  let filas: unknown[][];
  try {
    const buffer = Buffer.from(await archivo.arrayBuffer());
    const libro = XLSX.read(buffer, { type: 'buffer' });
    const hoja = libro.Sheets[libro.SheetNames[0]];
    filas = XLSX.utils.sheet_to_json(hoja, { header: 1, blankrows: false, defval: '', raw: false });
  } catch {
    return { error: 'No se pudo leer el archivo. Verifique que sea un Excel (.xlsx) o CSV válido.' };
  }
  if (filas.length < 2) return { error: 'El archivo no contiene datos.' };

  const encabezados = (filas[0] as unknown[]).map((h) => String(h ?? ''));
  const mapa: Partial<Record<Campo, number>> = {};
  encabezados.forEach((h, i) => {
    const norm = normalizar(h);
    for (const [campo, alias] of Object.entries(ALIAS) as [Campo, readonly string[]][]) {
      if (alias.includes(norm) && mapa[campo] === undefined) mapa[campo] = i;
    }
  });

  const faltantes = (['nombre', 'rut', 'email', 'rol'] as const).filter((c) => mapa[c] === undefined);
  if (faltantes.length > 0) {
    return {
      error:
        `Faltan columnas obligatorias: ${faltantes.join(', ')}. ` +
        `Encabezados encontrados: ${encabezados.filter(Boolean).join(', ')}.`,
    };
  }

  const leidas: FilaLeida[] = [];
  for (let i = 1; i < filas.length; i++) {
    const fila = filas[i] as unknown[];
    const valor = (campo: Campo) =>
      mapa[campo] !== undefined ? String(fila[mapa[campo]!] ?? '').trim() : '';

    const leida = {
      linea: i + 1,
      nombre: valor('nombre'),
      rut: valor('rut'),
      email: valor('email'),
      rolTexto: valor('rol'),
      password: valor('password'),
    };
    // Fila completamente vacía: se ignora en silencio
    if (!leida.nombre && !leida.rut && !leida.email && !leida.rolTexto) continue;
    leidas.push({ ...leida, rol: ROL_POR_TEXTO.get(normalizar(leida.rolTexto)) as Rol });
  }

  if (leidas.length === 0) return { error: 'El archivo no contiene datos.' };
  if (leidas.length > MAX_FILAS) return { error: `El archivo supera las ${MAX_FILAS} filas.` };
  return { filas: leidas };
}

/**
 * Valida cada fila con las mismas reglas del formulario (`planificarAlta`), sin
 * escribir nada. Los duplicados dentro del propio archivo se detectan aquí,
 * porque `planificarAlta` solo ve lo que ya está en la base.
 */
async function planificarFilas(leidas: FilaLeida[]) {
  const { sesion, db } = await getContexto();
  const ruts = new Set<string>();
  const emails = new Set<string>();

  const resultado: { fila: FilaUsuario; plan: PlanAlta | null }[] = [];
  for (const l of leidas) {
    const errores: string[] = [];

    const parsed = esquemaFila.safeParse(l);
    if (!parsed.success) errores.push(...parsed.error.errors.map((e) => e.message));
    if (!l.rolTexto) errores.push('Rol vacío');
    else if (!l.rol) errores.push(`Rol "${l.rolTexto}" no reconocido`);

    const rut = l.rut && validarRut(l.rut) ? normalizarRut(l.rut) : l.rut;
    const email = l.email.toLowerCase();
    if (rut && ruts.has(rut)) errores.push('RUT duplicado dentro del archivo');
    if (email && emails.has(email)) errores.push('Correo duplicado dentro del archivo');
    if (rut) ruts.add(rut);
    if (email) emails.add(email);

    let plan: PlanAlta | null = null;
    if (errores.length === 0) {
      plan = await planificarAlta(sesion, db, {
        nombre: l.nombre,
        rut: l.rut,
        email: l.email,
        rol: l.rol,
        password: l.password,
      });
      if ('error' in plan) errores.push(plan.error);
    }

    resultado.push({
      fila: {
        linea: l.linea,
        nombre: l.nombre,
        rut,
        email,
        rol: l.rol ? ETIQUETA_ROL[l.rol] : l.rolTexto,
        // Restaurar una cuenta eliminada se informa como vínculo: reutiliza a la persona.
        accion: plan && !('error' in plan) ? (plan.tipo === 'nueva' ? 'nueva' : 'vincular') : undefined,
        errores,
      },
      plan,
    });
  }
  return { sesion, db, resultado };
}

export async function analizarArchivoUsuarios(formData: FormData): Promise<ResultadoAnalisis> {
  const { sesion } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  const lectura = await leerArchivo(formData);
  if ('error' in lectura) return { error: lectura.error };

  const { resultado } = await planificarFilas(lectura.filas);
  const filas = resultado.map((r) => r.fila);
  const validas = filas.filter((f) => f.errores.length === 0);

  return {
    filas,
    resumen: {
      validas: validas.length,
      conError: filas.length - validas.length,
      nuevas: validas.filter((f) => f.accion === 'nueva').length,
      vinculadas: validas.filter((f) => f.accion === 'vincular').length,
    },
  };
}

/**
 * Crea las cuentas válidas. Recibe el mismo archivo otra vez y lo revalida
 * entero: así las contraseñas no viajan de ida y vuelta en la previsualización
 * y el servidor no confía en lo que el navegador diga que ya validó.
 *
 * Cada alta es independiente (igual que en el formulario): si una falla, las
 * demás siguen y el fallo se informa por línea.
 */
export async function importarUsuarios(formData: FormData): Promise<ResultadoImportacion> {
  const { sesion } = await getContexto();
  exigir(sesion, 'usuario.gestionar');

  const lectura = await leerArchivo(formData);
  if ('error' in lectura) return { error: lectura.error };

  const { db, resultado } = await planificarFilas(lectura.filas);
  const validas = resultado.filter((r) => r.fila.errores.length === 0 && r.plan && !('error' in r.plan));
  if (validas.length === 0) return { error: 'No hay filas válidas para importar.' };

  let creados = 0;
  let vinculados = 0;
  const fallidos: { linea: number; nombre: string; error: string }[] = [];

  for (const { fila, plan } of validas) {
    if (!plan || 'error' in plan) continue;
    try {
      await ejecutarAlta(sesion, db, plan, 'importacion');
      if (plan.tipo !== 'nueva') vinculados++;
      else creados++;
    } catch (e) {
      console.error('[importarUsuarios]', e);
      fallidos.push({ linea: fila.linea, nombre: fila.nombre, error: 'No se pudo crear la cuenta.' });
    }
  }

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'IMPORTAR_USUARIOS',
    entidad: 'Usuario',
    entidadId: sesion.colegioId,
    detalles: { creados, vinculados, fallidos: fallidos.length },
  });

  revalidatePath('/admin/usuarios');
  return { creados, vinculados, fallidos };
}
