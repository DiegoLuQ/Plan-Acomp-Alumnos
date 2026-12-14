import type { Temporalidad } from '@prisma/client';

export interface EstudianteOpcion {
  id: string;
  rut: string;
  nombres: string;
  apellidos: string;
  cursoTexto: string;
  /** De la matrícula del año activo (importada o del cierre académico). Prellenan la pauta. */
  promedioFinal: number | null;
  porcentajeAsistencia: number | null;
}

export interface UsuarioOpcion {
  id: string;
  nombre: string;
  rol: string;
}

export interface ResponsableOpcion {
  id: string;
  nombre: string;
}

export interface EstrategiaBaseOpcion {
  id: string;
  titulo: string;
}

export interface DimensionConCatalogo {
  id: string;
  codigo: string;
  nombre: string;
  color: string;
  catalogo: EstrategiaBaseOpcion[];
}

/** Estrategia tal como se maneja en el estado del formulario. */
export interface EstrategiaForm {
  /** Presente solo si ya existe en la base de datos. */
  id?: string;
  /** Clave estable en el cliente, para las listas de React. */
  clave: string;
  estrategiaBaseId: string | null;
  dimensionId: string;
  titulo: string;
  esPersonalizada: boolean;
  responsableIds: string[];
  responsablesOtros: string;
  temporalidad: Temporalidad;
  temporalidadDetalle: string;
  observacion: string;
}

export const OBJETIVO_GENERAL_POR_DEFECTO =
  'Favorecer la progresión de los aprendizajes y la continuidad de la trayectoria educativa del estudiante, mediante la implementación de apoyos pedagógicos focalizados en las áreas que presentan mayores brechas, el fortalecimiento de la asistencia y la articulación de acciones de acompañamiento socioemocional durante el año escolar.';

export interface DatosFormPauta {
  estudianteId: string;
  objetivoGeneral: string;
  promedioFinal: string;
  porcentajeAsistencia: string;
  asignaturasReprobadas: string;
  riesgoRepitencia: boolean;
  estudianteRepite: boolean;
  promovidoSinCondiciones: boolean;
  coCreadorIds: string[];
  estrategias: EstrategiaForm[];
}
