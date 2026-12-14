'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import {
  COOKIE_PREAUTH,
  COOKIE_SESION,
  MAX_EDAD_COOKIE_SESION,
  MAX_INTENTOS_PASSWORD,
  MINUTOS_BLOQUEO_PASSWORD,
  MINUTOS_PREAUTH,
  firmarPreauth,
  firmarSesion,
  verificarPreauth,
} from '@/lib/auth';
import { compararSenuelo, verificarPassword } from '@/lib/pin';
import { registrarAuditoria } from '@/lib/audit';

const MENSAJE_GENERICO = 'Credenciales incorrectas.';
const MENSAJE_PREAUTH_VENCIDA = 'La selección expiró. Vuelva a ingresar su contraseña.';

const esquema = z.object({
  email: z.string().email('Correo inválido.'),
  password: z.string().min(1, 'Ingrese su contraseña.'),
});

const esquemaColegio = z.object({
  colegioId: z.string().min(1, 'Seleccione un establecimiento.'),
});

export interface EstadoLogin {
  error?: string;
  /**
   * Establecimientos entre los que elegir. Solo se envían DESPUÉS de validar la
   * contraseña, nunca antes.
   */
  opcionesColegio?: { id: string; nombre: string }[];
  /** El paso de selección expiró: el formulario vuelve al paso de la clave. */
  reiniciar?: boolean;
}

/** Persona con sus membresías en colegios activos. */
async function cargarPersona(where: { email: string } | { id: string }) {
  return prisma.persona.findFirst({
    where: { ...where, deletedAt: null },
    include: {
      membresias: {
        where: { deletedAt: null, colegio: { activo: true } },
        include: { colegio: { select: { id: true, nombre: true } } },
      },
    },
  });
}

type PersonaConMembresias = NonNullable<Awaited<ReturnType<typeof cargarPersona>>>;

function membresiasHabilitadas(persona: PersonaConMembresias) {
  // APODERADO ya no tiene acceso: se retiró el portal de familias.
  return persona.membresias.filter(
    (m) => m.estado !== 'INACTIVO' && m.estado !== 'SUSPENDIDO' && m.rol !== 'APODERADO',
  );
}

/**
 * Inicio de sesión — paso 1: correo y contraseña.
 *
 * La identidad es la `Persona` (una contraseña, un correo). El acceso a cada
 * establecimiento es una membresía `Usuario`, con su propio rol y estado. Si la
 * persona pertenece a varios colegios, elige en cuál entrar (paso 2,
 * `elegirColegio`) sin volver a escribir la clave.
 *
 * 🔒 La contraseña se verifica ANTES de revelar en qué establecimientos existe
 * el correo: esa lista es el resultado de haber probado la clave, no el camino
 * para llegar a ella. Un correo sin cuenta consume un hash señuelo para que la
 * latencia no lo delate.
 */
export async function iniciarSesion(
  _prev: EstadoLogin,
  formData: FormData,
): Promise<EstadoLogin> {
  const parsed = esquema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0].message };
  }

  const { password } = parsed.data;
  const email = parsed.data.email.trim().toLowerCase();

  const persona = await cargarPersona({ email });

  if (!persona) {
    await compararSenuelo(password);
    return { error: MENSAJE_GENERICO };
  }

  if (persona.bloqueadoHasta && persona.bloqueadoHasta > new Date()) {
    const minutos = Math.ceil((persona.bloqueadoHasta.getTime() - Date.now()) / 60000);
    return { error: `Cuenta bloqueada temporalmente. Reintente en ${minutos} minuto(s).` };
  }

  if (!(await verificarPassword(password, persona.passwordHash))) {
    const intentos = persona.intentosFallidos + 1;
    const debeBloquear = intentos >= MAX_INTENTOS_PASSWORD;

    await prisma.persona.update({
      where: { id: persona.id },
      data: {
        intentosFallidos: intentos,
        bloqueadoHasta: debeBloquear
          ? new Date(Date.now() + MINUTOS_BLOQUEO_PASSWORD * 60_000)
          : persona.bloqueadoHasta,
      },
    });

    // La auditoría es por colegio: se registra en cada uno donde tenga acceso.
    for (const m of persona.membresias) {
      await registrarAuditoria({
        colegioId: m.colegioId,
        usuarioId: m.id,
        accion: 'LOGIN_FALLIDO',
        entidad: 'Usuario',
        entidadId: m.id,
        detalles: { intentos, bloqueado: debeBloquear },
      });
    }

    return {
      error: debeBloquear
        ? `Demasiados intentos fallidos. Su cuenta quedó bloqueada por ${MINUTOS_BLOQUEO_PASSWORD} minutos.`
        : MENSAJE_GENERICO,
    };
  }

  // Desde aquí la persona ya demostró conocer la clave: puede saber por qué no
  // la dejamos entrar.
  const habilitadas = membresiasHabilitadas(persona);

  if (habilitadas.length === 0) {
    return {
      error:
        persona.membresias.length > 0
          ? 'Su cuenta no está habilitada. Contacte al administrador del establecimiento.'
          : 'Su cuenta no tiene acceso a ningún establecimiento.',
    };
  }

  if (habilitadas.length === 1) {
    return emitirSesion(persona, habilitadas[0]);
  }

  // Varios establecimientos: la clave ya calzó, así que se deja constancia
  // firmada y de vida corta para que el paso 2 no la vuelva a pedir. La cookie
  // es httpOnly y solo viaja a /login.
  await prisma.persona.update({
    where: { id: persona.id },
    data: { intentosFallidos: 0, bloqueadoHasta: null },
  });

  cookies().set(COOKIE_PREAUTH, await firmarPreauth(persona.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/login',
    maxAge: MINUTOS_PREAUTH * 60,
  });

  return {
    opcionesColegio: habilitadas.map((m) => ({ id: m.colegio.id, nombre: m.colegio.nombre })),
  };
}

/**
 * Inicio de sesión — paso 2: elegir establecimiento.
 *
 * 🔒 No recibe contraseña: se apoya en la cookie de pre-autenticación que
 * `iniciarSesion` emite solo tras validar la clave. Las membresías se releen
 * de la base (pudieron cambiar en esos minutos) y el colegio elegido debe ser
 * una de ellas.
 */
export async function elegirColegio(
  _prev: EstadoLogin,
  formData: FormData,
): Promise<EstadoLogin> {
  const token = cookies().get(COOKIE_PREAUTH)?.value;
  const preauth = token ? await verificarPreauth(token) : null;
  if (!preauth) return { error: MENSAJE_PREAUTH_VENCIDA, reiniciar: true };

  const persona = await cargarPersona({ id: preauth.personaId });
  if (!persona || (persona.bloqueadoHasta && persona.bloqueadoHasta > new Date())) {
    cookies().delete({ name: COOKIE_PREAUTH, path: '/login' });
    return { error: MENSAJE_PREAUTH_VENCIDA, reiniciar: true };
  }

  const habilitadas = membresiasHabilitadas(persona);
  const opciones = habilitadas.map((m) => ({ id: m.colegio.id, nombre: m.colegio.nombre }));

  const parsed = esquemaColegio.safeParse({ colegioId: formData.get('colegioId') });
  if (!parsed.success) return { error: parsed.error.errors[0].message, opcionesColegio: opciones };

  const membresia = habilitadas.find((m) => m.colegioId === parsed.data.colegioId);
  if (!membresia) {
    return { error: 'No tiene acceso a ese establecimiento.', opcionesColegio: opciones };
  }

  return emitirSesion(persona, membresia);
}

/** Firma el JWT de la membresía elegida, audita y redirige. */
async function emitirSesion(
  persona: PersonaConMembresias,
  membresia: PersonaConMembresias['membresias'][number],
): Promise<EstadoLogin> {
  await Promise.all([
    prisma.persona.update({
      where: { id: persona.id },
      data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoAcceso: new Date() },
    }),
    prisma.usuario.update({
      where: { id: membresia.id },
      data: { estado: membresia.estado === 'BLOQUEADO' ? 'ACTIVO' : membresia.estado },
    }),
  ]);

  const token = await firmarSesion({
    sub: membresia.id,
    personaId: persona.id,
    colegioId: membresia.colegioId,
    rol: membresia.rol,
    nombre: persona.nombre,
    email: persona.email,
    debeCambiarPassword: persona.debeCambiarPassword,
  });

  cookies().delete({ name: COOKIE_PREAUTH, path: '/login' });
  cookies().set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_EDAD_COOKIE_SESION,
  });

  await registrarAuditoria({
    colegioId: membresia.colegioId,
    usuarioId: membresia.id,
    accion: 'LOGIN',
    entidad: 'Usuario',
    entidadId: membresia.id,
  });

  if (persona.debeCambiarPassword) redirect('/cambiar-password');
  redirect('/');
}

export async function cerrarSesion() {
  cookies().delete(COOKIE_SESION);
  cookies().delete('periodo_activo');
  redirect('/login');
}
