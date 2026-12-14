import bcrypt from 'bcryptjs';

const COSTO_BCRYPT = 12;

/**
 * Hash señuelo usado cuando el correo del login no tiene cuenta. Comparar contra
 * él iguala la latencia de la respuesta y evita que un atacante distinga
 * "correo inexistente" de "contraseña incorrecta" midiendo el tiempo.
 */
export const HASH_SENUELO = bcrypt.hashSync('000000-senuelo-no-usar', COSTO_BCRYPT);

/** Consume tiempo equivalente a una verificación real. */
export async function compararSenuelo(valor: string): Promise<void> {
  await bcrypt.compare(valor || '000000', HASH_SENUELO);
}

// ───────────────────────────── Contraseñas ─────────────────────────────

export async function hashearPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COSTO_BCRYPT);
}

export async function verificarPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Política mínima de contraseñas. */
export function validarPassword(password: string): { valida: boolean; error?: string } {
  if (password.length < 8) {
    return { valida: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return { valida: false, error: 'La contraseña debe incluir letras y números.' };
  }
  return { valida: true };
}
