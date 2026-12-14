'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { prisma } from '@/lib/prisma';
import { COOKIE_SESION, MAX_EDAD_COOKIE_SESION, firmarSesion } from '@/lib/auth';
import { hashearPassword, validarPassword, verificarPassword } from '@/lib/pin';
import { registrarAuditoria } from '@/lib/audit';
import { exigirSesion } from '@/lib/session';

export interface EstadoCambioPassword {
  error?: string;
}

const esquema = z.object({
  nueva: z.string().min(1, 'Ingrese la contraseña nueva.'),
  confirmacion: z.string().min(1, 'Repita la contraseña nueva.'),
});

/**
 * Cambia la contraseña de la persona.
 *
 * Sirve para los dos casos: el cambio obligatorio de una clave provisoria
 * (`debeCambiarPassword`, que el middleware exige antes de dejar entrar a
 * cualquier otra pantalla) y el cambio voluntario.
 *
 * La credencial es de la `Persona`, no de la membresía: quien trabaja en dos
 * establecimientos cambia una sola contraseña y le sirve en ambos.
 */
export async function cambiarPassword(
  _prev: EstadoCambioPassword,
  formData: FormData,
): Promise<EstadoCambioPassword> {
  const sesion = await exigirSesion();

  const parsed = esquema.safeParse({
    nueva: formData.get('nueva'),
    confirmacion: formData.get('confirmacion'),
  });
  if (!parsed.success) return { error: parsed.error.errors[0].message };

  const { nueva, confirmacion } = parsed.data;

  if (nueva !== confirmacion) {
    return { error: 'La confirmación no coincide con la contraseña nueva.' };
  }

  const politica = validarPassword(nueva);
  if (!politica.valida) return { error: politica.error };

  const persona = await prisma.persona.findFirst({
    where: { id: sesion.personaId, deletedAt: null },
  });
  if (!persona) return { error: 'No fue posible completar la operación.' };

  // No se pide la contraseña actual (la sesión ya se autenticó con ella), pero
  // se sigue impidiendo "cambiarla" por la misma —sobre todo la provisoria—.
  if (await verificarPassword(nueva, persona.passwordHash)) {
    return { error: 'La contraseña nueva debe ser distinta de la actual.' };
  }

  await prisma.persona.update({
    where: { id: persona.id },
    data: {
      passwordHash: await hashearPassword(nueva),
      debeCambiarPassword: false,
      // Un cambio de clave invalida cualquier recuperación en curso.
      resetTokenHash: null,
      resetTokenExpires: null,
      intentosFallidos: 0,
      bloqueadoHasta: null,
    },
  });

  // El token en curso todavía dice `debeCambiarPassword: true`; sin re-emitirlo
  // el middleware seguiría devolviendo a esta misma pantalla.
  const token = await firmarSesion({
    sub: sesion.usuarioId,
    personaId: persona.id,
    colegioId: sesion.colegioId,
    rol: sesion.rol,
    nombre: persona.nombre,
    email: persona.email,
    debeCambiarPassword: false,
  });

  cookies().set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_EDAD_COOKIE_SESION,
  });

  await registrarAuditoria({
    colegioId: sesion.colegioId,
    usuarioId: sesion.usuarioId,
    accion: 'CAMBIAR_PASSWORD',
    entidad: 'Persona',
    entidadId: persona.id,
  });

  redirect('/');
}
