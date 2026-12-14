'use server';

import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { exigirSesion } from '@/lib/session';
import { exigir } from '@/lib/permisos';
import { prisma } from '@/lib/prisma';
import { DIR_TUTORIALES } from '@/lib/tutoriales';

export interface EstadoAccion {
  error?: string;
  exito?: string;
}

export async function eliminarTutorial(id: string): Promise<EstadoAccion> {
  const sesion = await exigirSesion();
  exigir(sesion, 'plataforma.gestionar');

  const idOk = z.string().uuid().safeParse(id);
  if (!idOk.success) return { error: 'Tutorial inválido.' };

  const tutorial = await prisma.tutorial.findUnique({
    where: { id: idOk.data },
    select: { id: true, archivo: true },
  });
  if (!tutorial) return { error: 'El tutorial no existe.' };

  await prisma.tutorial.delete({ where: { id: tutorial.id } });

  const ruta = path.join(DIR_TUTORIALES, path.basename(tutorial.archivo));
  await fs.unlink(ruta).catch(() => {});

  revalidatePath('/tutoriales');
  return { exito: 'Tutorial eliminado.' };
}
