import { SignJWT, jwtVerify } from 'jose';
import type { Rol } from '@prisma/client';

const secret = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'inseguro-solo-desarrollo-definir-JWT_SECRET',
);

const HORAS_SESION = Number(process.env.SESSION_MAX_AGE_HOURS ?? 8);

export const COOKIE_SESION = 'sesion';
export const COOKIE_PERIODO = 'periodo_activo';

/**
 * Política de bloqueo por intentos fallidos de contraseña. Se aplica tanto al
 * login como al cambio de establecimiento, que es otra verificación de clave.
 */
export const MAX_INTENTOS_PASSWORD = 5;
export const MINUTOS_BLOQUEO_PASSWORD = 15;

export interface PayloadSesion {
  /** Id de la MEMBRESÍA (Usuario) activa, no de la persona. */
  sub: string;
  /** Identidad global. Es lo que permite cambiar de colegio sin re-autenticar. */
  personaId: string;
  colegioId: string;
  rol: Rol;
  nombre: string;
  email: string;
  /**
   * Viaja en el token para que el middleware pueda exigir el cambio sin tocar
   * la base: corre en Edge Runtime y no dispone de Prisma. Los tokens emitidos
   * antes de existir este campo llegan como `undefined`, que es equivalente a
   * "no debe cambiarla".
   */
  debeCambiarPassword?: boolean;
  [key: string]: unknown;
}

// ─────────────────────────── Sesión de usuario ───────────────────────────

export async function firmarSesion(payload: PayloadSesion): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${HORAS_SESION}h`)
    .sign(secret);
}

export async function verificarSesion(token: string): Promise<PayloadSesion | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    // `personaId` se exige para invalidar los tokens anteriores a las
    // membresías: sin él la sesión no puede resolver el colegio activo.
    if (!payload.sub || !payload.colegioId || !payload.personaId) return null;
    return payload as unknown as PayloadSesion;
  } catch {
    return null;
  }
}

// ───────────── Pre-autenticación: elegir colegio tras validar la clave ─────────────

/**
 * Prueba de que la persona ya validó su contraseña, para el segundo paso del
 * login (elegir establecimiento) sin volver a pedirla. No es una sesión: no
 * tiene `sub` ni `colegioId`, así que `verificarSesion()` la rechaza.
 */
export const COOKIE_PREAUTH = 'preauth';
export const MINUTOS_PREAUTH = 5;

export interface PayloadPreauth {
  personaId: string;
  tipo: 'PREAUTH_LOGIN';
  [key: string]: unknown;
}

export async function firmarPreauth(personaId: string): Promise<string> {
  return new SignJWT({ personaId, tipo: 'PREAUTH_LOGIN' } satisfies PayloadPreauth)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MINUTOS_PREAUTH}m`)
    .sign(secret);
}

export async function verificarPreauth(token: string): Promise<PayloadPreauth | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    if (payload.tipo !== 'PREAUTH_LOGIN' || !payload.personaId) return null;
    return payload as unknown as PayloadPreauth;
  } catch {
    return null;
  }
}

export const MAX_EDAD_COOKIE_SESION = HORAS_SESION * 60 * 60;
