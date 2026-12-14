import { ArrowDown, CornerDownLeft, Info } from 'lucide-react';
import type { EstadoPauta } from '@prisma/client';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Badge, Card } from '@/components/ui';
import { exigirSesion } from '@/lib/session';
import { COLOR_ESTADO_PAUTA, ETIQUETA_ESTADO_PAUTA, cn } from '@/lib/utils';

export const metadata = { title: 'Flujograma' };

/*
 * Flujograma del proceso de una Pauta de Acompañamiento (Decreto 67/2018).
 *
 * Es informativo y lo ve cualquier rol con acceso al panel, por eso no exige
 * permiso. Describe lo que hace el código; si cambia una transición de estado
 * (pautas/[id]/compromiso/actions.ts, pautas/[id]/actions.ts,
 * pautas/[id]/seguimiento/actions.ts, admin/promocion/actions.ts), hay que
 * actualizar esta página.
 */

type Actor = 'Docente' | 'Especialista' | 'Asistente UTP' | 'Administración' | 'Directivo' | 'Familia' | 'Sistema';

const COLOR_ACTOR: Record<Actor, string> = {
  Docente: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  Especialista: 'bg-violet-50 text-violet-800 ring-violet-600/20',
  'Asistente UTP': 'bg-amber-50 text-amber-800 ring-amber-600/20',
  Administración: 'bg-blue-50 text-blue-900 ring-blue-700/20',
  Directivo: 'bg-teal-50 text-teal-800 ring-teal-600/20',
  Familia: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  Sistema: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

interface Paso {
  titulo: string;
  quien: Actor[];
  /** Estado en que queda la pauta al terminar el paso, si cambia. */
  estado?: EstadoPauta;
  detalle: string[];
  /** Desvío o vuelta atrás que vale la pena destacar. */
  nota?: string;
  /** Paso que no siempre ocurre. */
  opcional?: boolean;
}

const PASOS: Paso[] = [
  {
    titulo: 'Crear la pauta',
    quien: ['Docente', 'Especialista', 'Administración'],
    estado: 'BORRADOR',
    detalle: [
      'Se elige al estudiante del año escolar activo (por RUT o nombre).',
      'Se seleccionan dimensiones, estrategias y responsables.',
      'Se pueden sumar co-creadores: verán y podrán editar la pauta.',
      'El curso queda congelado en la pauta aunque el estudiante promueva o repita.',
    ],
    nota: 'Docente y Especialista ven solo las pautas que crearon o en las que son co-creadores.',
  },
  {
    titulo: 'Carta de compromiso (Anexo 7)',
    quien: ['Docente', 'Especialista', 'Administración'],
    estado: 'ELABORADA',
    detalle: [
      'Se completan los compromisos del colegio y de la familia, con fechas de inicio y término.',
      'Al guardarla, la pauta queda “Elaborada”, lista para imprimir y firmar.',
    ],
  },
  {
    titulo: 'Firmar y subir pauta y carta firmadas',
    quien: ['Familia', 'Directivo', 'Asistente UTP'],
    estado: 'EN_PROCESO',
    detalle: [
      'Se imprimen la pauta y la carta de compromiso, y se firman físicamente con la familia y dirección/UTP.',
      'El Asistente UTP (o el equipo participante) sube los PDF escaneados de Pauta firmada y Carta firmada.',
      'Al quedar ambas firmas iniciales cargadas, la pauta pasa automáticamente a “En proceso” y su contenido queda protegido contra edición.',
    ],
    nota: 'La bitácora de seguimiento sigue habilitada durante todo el año aunque la pauta esté protegida.',
  },
  {
    titulo: 'Registrar seguimiento',
    quien: ['Docente', 'Especialista', 'Asistente UTP', 'Administración'],
    detalle: [
      'Se anota el avance de cada estrategia en la bitácora (Pendiente, En proceso, Cumplida, No cumplida o Descartada).',
      'La bitácora es interna del equipo.',
      'En la sección Seguimiento: Docente y Especialista ven sus pautas; Directivo y Asistente UTP ven todo el establecimiento; Administración, cada colegio que administra.',
    ],
  },
  {
    titulo: 'Cierre del plan y finalización',
    quien: ['Asistente UTP', 'Docente', 'Especialista', 'Administración'],
    estado: 'FINALIZADA',
    detalle: [
      'Una vez cerradas todas las estrategias (Cumplida, No cumplida o Descartada), se sube el tercer PDF: “Cierre del plan”.',
      'Con los tres documentos subidos y las estrategias cerradas, la pauta pasa automáticamente a “Finalizada”.',
      'El Asistente UTP y Administración también pueden ajustar el estado de la pauta manualmente desde su detalle.',
    ],
    nota: 'Si se elimina un PDF firmado, el estado retrocede a “En proceso” o “Elaborada” según los documentos restantes.',
  },
  {
    titulo: 'Promoción de año',
    quien: ['Sistema', 'Administración'],
    detalle: [
      'El sistema sugiere el resultado: asistencia ≥ 85 % y promedio ≥ 4,0 (4,5 con una asignatura reprobada; 5,0 con dos o más).',
      'Todo caso en riesgo queda “en revisión” y bloquea el proceso hasta que la administración lo resuelve (Art. 12).',
      'Al aplicar la promoción, se crean las matrículas del año siguiente y este pasa a ser el año activo.',
    ],
    nota: 'Las pautas creadas a fin de año NO se archivan al promover: permanecen abiertas y visibles para ejecutarse y seguirse durante el año siguiente.',
  },
  {
    titulo: 'Archivo opcional',
    quien: ['Asistente UTP', 'Administración'],
    estado: 'ARCHIVADA',
    opcional: true,
    detalle: [
      'Las pautas permanecen abiertas y visibles en el historial y seguimiento de todos los años.',
      'Solo pasan a “Archivada” si el Asistente UTP o Administración las archiva manualmente (o si se cierra explícitamente un año escolar en Administración).',
    ],
  },
];

const ESTADOS: { estado: EstadoPauta; resumen: string }[] = [
  { estado: 'BORRADOR', resumen: 'Pauta recién creada' },
  { estado: 'ELABORADA', resumen: 'Con Carta de Compromiso' },
  { estado: 'EN_PROCESO', resumen: 'Firmas subidas y en ejecución' },
  { estado: 'FINALIZADA', resumen: 'Estrategias cerradas + 3 PDFs' },
  { estado: 'ARCHIVADA', resumen: 'Solo lectura (opcional)' },
];

export default async function FlujogramaPage() {
  // Solo para asegurar sesión; el contenido es el mismo para todos los roles.
  await exigirSesion();

  return (
    <Contenedor className="max-w-4xl">
      <EncabezadoPagina
        titulo="Flujograma"
        descripcion="Cómo avanza una Pauta de Acompañamiento Pedagógico (Decreto 67/2018), quién participa en cada paso y en qué estado queda."
      />

      {/* ─────────── Ciclo de estados ─────────── */}
      <Card className="p-5 mb-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Ciclo de estados de la pauta</h2>
        <div className="flex flex-wrap items-center gap-2">
          {ESTADOS.map(({ estado, resumen }, i) => (
            <div key={estado} className="flex items-center gap-2">
              <div className="flex flex-col items-start gap-0.5">
                <Badge className={COLOR_ESTADO_PAUTA[estado]}>{ETIQUETA_ESTADO_PAUTA[estado]}</Badge>
                <span className="text-[11px] text-slate-500">{resumen}</span>
              </div>
              {i < ESTADOS.length - 1 && <span className="text-slate-400 self-start mt-0.5">→</span>}
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
          Si se elimina un documento firmado, el estado retrocede automáticamente según corresponda
          (de <strong>Finalizada</strong> a <strong>En proceso</strong>, o de{' '}
          <strong>En proceso</strong> a <strong>Elaborada</strong>). Además, el{' '}
          <strong>Asistente UTP</strong> y <strong>Administración</strong> pueden ajustar el estado
          manualmente desde el detalle de la pauta.
        </p>
      </Card>

      {/* ─────────── Pasos ─────────── */}
      <ol className="space-y-0">
        {PASOS.map((paso, i) => (
          <li key={paso.titulo}>
            <Card className={cn('p-5', paso.opcional && 'border-dashed')}>
              <div className="flex items-start gap-4">
                <div className="shrink-0 w-8 h-8 rounded-full bg-blue-800 text-white text-sm font-semibold flex items-center justify-center tabular-nums">
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">{paso.titulo}</h3>
                    {paso.opcional && (
                      <span className="text-[11px] text-slate-500 uppercase tracking-wide">
                        Opcional
                      </span>
                    )}
                    {paso.estado && (
                      <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-slate-500">
                        queda
                        <Badge className={COLOR_ESTADO_PAUTA[paso.estado]}>
                          {ETIQUETA_ESTADO_PAUTA[paso.estado]}
                        </Badge>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {paso.quien.map((a) => (
                      <Badge key={a} className={COLOR_ACTOR[a]}>
                        {a}
                      </Badge>
                    ))}
                  </div>

                  <ul className="mt-3 space-y-1 text-sm text-slate-700 list-disc pl-5">
                    {paso.detalle.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>

                  {paso.nota && (
                    <p className="mt-3 flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 rounded px-2.5 py-1.5">
                      <CornerDownLeft className="w-3.5 h-3.5 mt-px shrink-0" />
                      {paso.nota}
                    </p>
                  )}
                </div>
              </div>
            </Card>
            {i < PASOS.length - 1 && (
              <div className="flex justify-center py-1.5 text-slate-300" aria-hidden>
                <ArrowDown className="w-5 h-5" />
              </div>
            )}
          </li>
        ))}
      </ol>

      <p className="mt-6 flex items-start gap-2 text-xs text-slate-500">
        <Info className="w-4 h-4 shrink-0" />
        Los roles indicados son los permisos por defecto. La administración de cada colegio puede
        ajustarlos en Roles y permisos.
      </p>
    </Contenedor>
  );
}
