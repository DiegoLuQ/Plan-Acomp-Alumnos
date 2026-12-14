import { headers } from 'next/headers';
import { prisma } from './prisma';

export type AccionAuditoria =
  | 'LOGIN'
  | 'LOGIN_FALLIDO'
  | 'LOGOUT'
  | 'CAMBIAR_COLEGIO'
  | 'CAMBIAR_PASSWORD'
  | 'CREAR_PAUTA'
  | 'EDITAR_PAUTA'
  | 'CAMBIAR_ESTADO_PAUTA'
  | 'FINALIZAR_PAUTA'
  | 'SUBIR_DOCUMENTO_PAUTA'
  | 'ELIMINAR_DOCUMENTO_PAUTA'
  | 'ELIMINAR_PAUTA'
  | 'RESTAURAR_PAUTA'
  | 'PUBLICAR_PAUTA_PORTAL'
  | 'REGISTRAR_SEGUIMIENTO'
  /** Lectura del seguimiento de OTRO colegio desde /seguimiento (ruta auditada). */
  | 'CONSULTAR_SEGUIMIENTO'
  /** Lectura de las pautas de OTRO colegio desde / o /pautas (directivo multi-colegio). */
  | 'CONSULTAR_PAUTAS'
  | 'CREAR_ESTUDIANTE'
  | 'EDITAR_ESTUDIANTE'
  | 'IMPORTAR_ESTUDIANTES'
  | 'ELIMINAR_ESTUDIANTE'
  | 'CREAR_USUARIO'
  | 'IMPORTAR_USUARIOS'
  | 'EDITAR_USUARIO'
  | 'CAMBIAR_ESTADO_USUARIO'
  | 'ELIMINAR_USUARIO'
  | 'GENERAR_PIN'
  | 'REVOCAR_PIN'
  | 'CONSULTA_PORTAL'
  | 'GENERAR_PROMOCION'
  | 'APLICAR_PROMOCION'
  | 'CREAR_PERIODO'
  | 'CREAR_CURSO'
  | 'IMPORTAR_CURSOS'
  | 'CREAR_COLEGIO'
  | 'EDITAR_COLEGIO'
  | 'CONFIGURAR_COMPROMISOS'
  | 'CREAR_ESTRATEGIA'
  | 'EDITAR_ESTRATEGIA'
  | 'ELIMINAR_ESTRATEGIA'
  | 'OCULTAR_ESTRATEGIA'
  | 'CREAR_RESPONSABLE'
  | 'EDITAR_RESPONSABLE'
  | 'ELIMINAR_RESPONSABLE'
  | 'OCULTAR_RESPONSABLE'
  | 'CONFIGURAR_PERMISOS';

interface EntradaAuditoria {
  colegioId: string;
  usuarioId?: string | null;
  actorTipo?: 'USUARIO' | 'APODERADO_PUBLICO' | 'SISTEMA';
  accion: AccionAuditoria;
  entidad: string;
  entidadId: string;
  detalles?: unknown;
  ip?: string;
  userAgent?: string;
}

/** Extrae la IP real considerando proxies inversos. */
export function obtenerIp(h?: Headers): string {
  const hs = h ?? headers();
  const fwd = hs.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return hs.get('x-real-ip') ?? 'desconocida';
}

/**
 * Registra un evento de auditoría. Nunca lanza: un fallo al auditar no debe
 * tumbar la operación de negocio, pero sí debe quedar en el log del servidor.
 */
export async function registrarAuditoria(entrada: EntradaAuditoria): Promise<void> {
  try {
    let ip = entrada.ip;
    let userAgent = entrada.userAgent;

    if (!ip || !userAgent) {
      try {
        const h = headers();
        ip = ip ?? obtenerIp(h);
        userAgent = userAgent ?? h.get('user-agent') ?? undefined;
      } catch {
        // headers() no está disponible fuera del ciclo de request; se omite.
      }
    }

    await prisma.logAuditoria.create({
      data: {
        colegioId: entrada.colegioId,
        usuarioId: entrada.usuarioId ?? null,
        actorTipo: entrada.actorTipo ?? 'USUARIO',
        accion: entrada.accion,
        entidad: entrada.entidad,
        entidadId: entrada.entidadId,
        detalles: entrada.detalles === undefined ? undefined : (entrada.detalles as object),
        ip,
        userAgent,
      },
    });
  } catch (e) {
    console.error('[auditoria] No se pudo registrar el evento:', e);
  }
}

/**
 * Calcula el diff entre dos versiones de un registro, para guardarlo en
 * `detalles`. Solo incluye los campos que efectivamente cambiaron.
 */
export function calcularDiff<T extends Record<string, unknown>>(
  antes: T,
  despues: Partial<T>,
): Record<string, { antes: unknown; despues: unknown }> {
  const diff: Record<string, { antes: unknown; despues: unknown }> = {};

  for (const [campo, valorNuevo] of Object.entries(despues)) {
    const valorAnterior = antes[campo];
    const a = valorAnterior instanceof Date ? valorAnterior.toISOString() : valorAnterior;
    const b = valorNuevo instanceof Date ? valorNuevo.toISOString() : valorNuevo;
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diff[campo] = { antes: a, despues: b };
    }
  }

  return diff;
}
