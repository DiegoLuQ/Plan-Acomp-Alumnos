import type { EstadoEstrategia, EstadoPauta, Rol, TipoDocumentoPauta } from '@prisma/client';

/**
 * Helpers sincrónicos de la pauta.
 *
 * Viven fuera de actions.ts porque un archivo `'use server'` solo puede
 * exportar funciones async.
 */

/** Error de concurrencia: otro co-creador guardó primero. */
export class ConflictoDeVersionError extends Error {
  constructor() {
    super('Otro usuario modificó esta pauta mientras usted la editaba.');
    this.name = 'ConflictoDeVersionError';
  }
}

/** Documentos firmados por pauta: uno por casillero. Los comparte la UI y el servidor. */
export const MAX_DOCUMENTOS_PAUTA = 3;

/**
 * Los tres casilleros, en el orden en que se completan. Con los tres subidos
 * la pauta queda FINALIZADA. El cierre del plan se sube al final: solo cuando
 * todas las estrategias están cerradas.
 */
export const CASILLEROS_DOCUMENTO: { tipo: TipoDocumentoPauta; etiqueta: string; descripcion: string }[] = [
  { tipo: 'PAUTA_FIRMADA', etiqueta: 'Pauta firmada', descripcion: 'La pauta de acompañamiento impresa y firmada.' },
  { tipo: 'CARTA_FIRMADA', etiqueta: 'Carta de compromiso firmada', descripcion: 'El Anexo 7 firmado por la familia y el colegio.' },
  {
    tipo: 'CIERRE_PLAN',
    etiqueta: 'Cierre del plan',
    descripcion: 'Respaldo del plan cumplido. Se habilita cuando todas las estrategias están finalizadas.',
  },
];

export const ETIQUETA_TIPO_DOCUMENTO = Object.fromEntries(
  CASILLEROS_DOCUMENTO.map((c) => [c.tipo, c.etiqueta]),
) as Record<TipoDocumentoPauta, string>;

/**
 * Estados que cierran una estrategia: se logró o no, pero el acompañamiento de
 * esa estrategia terminó. Pendiente y En proceso siguen abiertas. Una
 * estrategia sin anotaciones en la bitácora cuenta como Pendiente.
 */
export const ESTADOS_ESTRATEGIA_CERRADOS: readonly EstadoEstrategia[] = ['CUMPLIDA', 'NO_CUMPLIDA', 'DESCARTADA'];

export function estrategiaCerrada(estado: EstadoEstrategia | null | undefined): boolean {
  return Boolean(estado && ESTADOS_ESTRATEGIA_CERRADOS.includes(estado));
}

export interface AvancePauta {
  /** 0 a 100, redondeado. */
  porcentaje: number;
  estrategiasCerradas: number;
  totalEstrategias: number;
  documentos: number;
}

/**
 * Avance de la pauta: cada estrategia cerrada y cada documento firmado suman
 * un paso por igual. (cerradas + documentos) / (estrategias + 3).
 * Solo llega a 100% con todo completo.
 *
 * @param estadosEstrategias estado ACTUAL de cada estrategia (su última anotación, o null si no tiene).
 */
export function calcularAvance(
  estadosEstrategias: (EstadoEstrategia | null | undefined)[],
  documentos: number,
): AvancePauta {
  const totalEstrategias = estadosEstrategias.length;
  const estrategiasCerradas = estadosEstrategias.filter(estrategiaCerrada).length;
  const docs = Math.min(documentos, MAX_DOCUMENTOS_PAUTA);
  const pasos = totalEstrategias + MAX_DOCUMENTOS_PAUTA;
  const hechos = estrategiasCerradas + docs;
  // Redondeo hacia abajo: "100%" solo cuando de verdad está todo.
  const porcentaje = pasos === 0 ? 0 : Math.floor((hechos / pasos) * 100);
  return { porcentaje, estrategiasCerradas, totalEstrategias, documentos: docs };
}
/** Por archivo final guardado en BD. Si pesa más, el servidor lo optimiza con Ghostscript. */
export const MAX_MB_DOCUMENTO = 3;
export const MAX_BYTES_DOCUMENTO = MAX_MB_DOCUMENTO * 1024 * 1024;
/** Tamaño máximo aceptado antes de comprimir en el servidor. */
export const MAX_MB_SUBIDA_BRUTO = 50;
export const MAX_BYTES_SUBIDA_BRUTO = MAX_MB_SUBIDA_BRUTO * 1024 * 1024;

/**
 * Filtro `where` de las pautas en las que participa el usuario: las que creó o
 * en las que figura como co-creador. Rige para TODOS los roles, administración
 * incluida: nadie ve pautas ajenas ni en el listado ni entrando por URL.
 * Se combina con el resto del `where` (el cliente tenant ya acota el colegio).
 */
export function soloParticipante(usuarioId: string) {
  return {
    OR: [{ creadorId: usuarioId }, { coCreadores: { some: { usuarioId } } }],
  };
}

/**
 * El equipo directivo y el asistente UTP supervisan/gestionan todas las pautas
 * de su colegio.
 */
export function veTodasLasPautas(rol: Rol): boolean {
  return rol === 'DIRECTIVO' || rol === 'ASISTENTE_UTP';
}

/** Filtro `where` de las pautas visibles para la sesión (se suma al del colegio). */
export function alcancePautas(sesion: { usuarioId: string; rol: Rol }) {
  return veTodasLasPautas(sesion.rol) ? {} : soloParticipante(sesion.usuarioId);
}

interface Participantes {
  creadorId: string;
  coCreadores: { usuarioId: string }[];
}

export interface InfoDocumentos {
  documentos?: { tipo: TipoDocumentoPauta }[];
  _count?: { documentos?: number };
}

/**
 * Indica si la pauta ya tiene la pauta o carta firmada subida.
 * Cuando existen firmas subidas, el contenido pedagógico y la carta quedan
 * protegidos contra edición por parte de docentes/especialistas.
 */
export function tieneFirmasSubidas(pauta: InfoDocumentos): boolean {
  if (pauta.documentos) {
    return pauta.documentos.some(
      (d) => d.tipo === 'PAUTA_FIRMADA' || d.tipo === 'CARTA_FIRMADA',
    );
  }
  return (pauta._count?.documentos ?? 0) > 0;
}

/** ¿Creó o co-crea la pauta? Las pantallas de escritura siguen exigiéndolo. */
export function participaEn(pauta: Participantes, usuarioId: string): boolean {
  return pauta.creadorId === usuarioId || pauta.coCreadores.some((c) => c.usuarioId === usuarioId);
}

/** Administración del establecimiento (o de la plataforma). */
export function esAdministracion(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'SUPERADMIN';
}

/**
 * ¿Puede modificar el contenido de la pauta o su carta de compromiso?
 *  - Administración: siempre puede.
 *  - Pauta EN_PROCESO, FINALIZADA o con documentos firmados subidos: solo administración
 *    (en EN_PROCESO la pauta y carta ya fueron firmadas y subidas; el creador y
 *    los co-creadores pasan a verla en modo lectura).
 *  - En BORRADOR o ELABORADA (sin firmas): el creador o los co-creadores.
 */
export function puedeEditar(
  pauta: Participantes & InfoDocumentos & { estado: EstadoPauta },
  usuarioId: string,
  rol: Rol,
): boolean {
  if (esAdministracion(rol)) return true;
  if (pauta.estado === 'EN_PROCESO' || pauta.estado === 'FINALIZADA') return false;
  if (tieneFirmasSubidas(pauta)) return false;
  return participaEn(pauta, usuarioId);
}

/**
 * ¿Puede subir o eliminar documentos firmados de la pauta?
 * Además de los participantes (mientras no esté finalizada) y administración,
 * el rol ASISTENTE_UTP puede gestionar los documentos de cualquier pauta del colegio.
 */
export function puedeGestionarDocumentos(
  pauta: Participantes & { estado: EstadoPauta },
  usuarioId: string,
  rol: Rol,
): boolean {
  if (esAdministracion(rol) || rol === 'ASISTENTE_UTP') return true;
  if (pauta.estado === 'FINALIZADA') return false;
  return participaEn(pauta, usuarioId);
}

/**
 * ¿Puede registrar avances en la bitácora de seguimiento de la pauta?
 * La bitácora se habilita únicamente cuando la pauta está EN_PROCESO (una vez
 * subidas las firmas iniciales), y se cierra al finalizar (salvo administración).
 */
export function puedeRegistrarSeguimiento(
  pauta: Participantes & { estado: EstadoPauta },
  usuarioId: string,
  rol: Rol,
): boolean {
  if (pauta.estado === 'BORRADOR' || pauta.estado === 'ELABORADA') return false;
  if (esAdministracion(rol) || rol === 'ASISTENTE_UTP') return true;
  if (pauta.estado === 'FINALIZADA') return false;
  return participaEn(pauta, usuarioId);
}
