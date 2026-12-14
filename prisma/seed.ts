/**
 * Seed idempotente: puebla el catálogo global (progresión de niveles,
 * responsables, dimensiones y estrategias base). Puede ejecutarse
 * cuantas veces se quiera sin duplicar datos.
 */
import { PrismaClient, NivelEducativo } from '@prisma/client';

const prisma = new PrismaClient();

const PROGRESION: [NivelEducativo, NivelEducativo][] = [
  ['PK', 'K'],
  ['K', 'B1'],
  ['B1', 'B2'],
  ['B2', 'B3'],
  ['B3', 'B4'],
  ['B4', 'B5'],
  ['B5', 'B6'],
  ['B6', 'B7'],
  ['B7', 'B8'],
  ['B8', 'M1'],
  ['M1', 'M2'],
  ['M2', 'M3'],
  ['M3', 'M4'],
  ['M4', 'EGRESO'],
];

const RESPONSABLES_GLOBALES = [
  'UTP',
  'Profesor Jefe',
  'Inspectoría',
  'PIE',
  'Convivencia Educativa',
  'Dirección',
  'Psicología',
  'Fonoaudiología',
  'Terapia Ocupacional',
];

const CATALOGO = [
  {
    codigo: 'CONVIVENCIA',
    nombre: 'I. DIMENSIÓN CONVIVENCIA Y SALUD MENTAL',
    color: 'blue',
    orden: 1,
    estrategias: [
      'Derivación a Convivencia Educativa.',
      'Seguimiento desde Convivencia Educativa.',
      'Triangulación sistemática con programas externos.',
      'Ajuste de jornada escolar.',
      'Asistencia en actividades de la vida diaria: muda e higiene personal.',
      'Asistencia en actividades de la vida diaria: alimentación.',
      'Asistencia en actividades de la vida diaria: movilidad y desplazamiento.',
    ],
  },
  {
    codigo: 'FORTALECIMIENTO',
    nombre: 'II. DIMENSIÓN FORTALECIMIENTO DE LOS APRENDIZAJES',
    color: 'amber',
    orden: 2,
    estrategias: [
      'Carta de compromiso por rendimiento.',
      'Carta de compromiso por ausentismo crónico PIE.',
      'Hábitos de estudios.',
      'Participación en plan de nivelación de lectoescritura.',
      'Actividades de refuerzo al hogar en Lenguaje.',
      'Actividades de refuerzo al hogar en Matemática.',
      'Actividades de refuerzo al hogar en Ciencias Naturales.',
      'Actividades de refuerzo al hogar en Historia.',
      'Actividades de refuerzo al hogar en Inglés.',
      'Sugerencia de apoyo externo: Psicólogo.',
      'Sugerencia de apoyo externo: Fonoaudiólogo.',
      'Sugerencia de apoyo externo: Terapeuta Ocupacional.',
      'Calendarización diferenciada de evaluaciones por motivos de licencia médica.',
      'Aula de recursos.',
    ],
  },
  {
    codigo: 'ASISTENCIA',
    nombre: 'III. DIMENSIÓN ASISTENCIA Y REVINCULACIÓN',
    color: 'indigo',
    orden: 3,
    estrategias: [
      'Carta de compromiso por ausentismo crónico.',
      'Carta de compromiso por disciplina.',
      'Carta de condicionalidad simple.',
      'Carta de condicionalidad extrema.',
      'Carta de compromiso por atrasos.',
      'Monitoreo de asistencia a clases.',
      'Monitoreo de atrasos al inicio de la jornada.',
      'Protocolo de toma de medicamentos en contexto escolar.',
    ],
  },
];

async function main() {
  console.log('▶ Sembrando progresión de niveles...');
  for (const [nivelOrigen, nivelDestino] of PROGRESION) {
    await prisma.progresionNivel.upsert({
      where: { nivelOrigen },
      update: { nivelDestino },
      create: { nivelOrigen, nivelDestino },
    });
  }

  console.log('▶ Sembrando catálogo global de responsables...');
  // No se usa upsert: MySQL trata cada NULL como distinto, por lo que la clave
  // compuesta (colegioId, nombre) no identifica filas globales.
  for (const [i, nombre] of RESPONSABLES_GLOBALES.entries()) {
    const existente = await prisma.responsableCatalogo.findFirst({
      where: { nombre, colegioId: null },
    });
    // "Profesor Jefe" no lleva correo configurado: se toma del curso del estudiante.
    const esProfesorJefe = nombre === 'Profesor Jefe';
    if (existente) {
      await prisma.responsableCatalogo.update({
        where: { id: existente.id },
        data: { orden: i, esProfesorJefe },
      });
    } else {
      await prisma.responsableCatalogo.create({ data: { nombre, orden: i, esProfesorJefe } });
    }
  }

  console.log('▶ Sembrando dimensiones y estrategias base...');
  for (const d of CATALOGO) {
    const dim = await prisma.dimension.upsert({
      where: { codigo: d.codigo },
      update: { nombre: d.nombre, color: d.color, orden: d.orden },
      create: { codigo: d.codigo, nombre: d.nombre, color: d.color, orden: d.orden },
    });

    for (const [i, titulo] of d.estrategias.entries()) {
      const existente = await prisma.estrategiaBase.findFirst({
        where: { dimensionId: dim.id, titulo, colegioId: null },
      });
      if (existente) {
        await prisma.estrategiaBase.update({ where: { id: existente.id }, data: { orden: i } });
      } else {
        await prisma.estrategiaBase.create({ data: { dimensionId: dim.id, titulo, orden: i } });
      }
    }
    console.log(`  ✓ ${d.nombre} (${d.estrategias.length} estrategias)`);
  }

  console.log('▶ Sembrando compromisos por defecto (Anexo 7)...');
  const COMPROMISOS_ESTABLECIMIENTO = [
    'Diseñar e implementar un Plan de Acompañamiento Pedagógico individualizado para el estudiante.',
    'Informar oportunamente a la familia sobre el progreso académico y las dificultades detectadas.',
    'Proporcionar apoyo pedagógico mediante tutorías, reforzamiento u otras estrategias pertinentes.',
    'Realizar seguimiento continuo del proceso de aprendizaje y registrar los avances.',
    'Coordinar con especialistas internos o externos cuando sea necesario.',
    'Mantener canales de comunicación abiertos y accesibles para la familia.',
    'Atender a las características, necesidades y ritmos individuales de aprendizaje de cada estudiante.',
    'Evaluar periódicamente la efectividad del plan y realizar ajustes según corresponda.',
  ];

  // Redacciones reemplazadas: se renombran en el lugar para no duplicar el compromiso
  const RENOMBRES_ESTABLECIMIENTO: [string, string][] = [
    [
      'Respetar los ritmos y estilos de aprendizaje del estudiante.',
      'Atender a las características, necesidades y ritmos individuales de aprendizaje de cada estudiante.',
    ],
  ];
  for (const [anterior, nuevo] of RENOMBRES_ESTABLECIMIENTO) {
    await prisma.compromisoCatalogo.updateMany({
      where: { seccion: 'ESTABLECIMIENTO', texto: anterior },
      data: { texto: nuevo },
    });
    await prisma.compromisoPauta.updateMany({
      where: { seccion: 'ESTABLECIMIENTO', texto: anterior },
      data: { texto: nuevo },
    });
  }

  for (const [i, texto] of COMPROMISOS_ESTABLECIMIENTO.entries()) {
    const existente = await prisma.compromisoCatalogo.findFirst({
      where: { seccion: 'ESTABLECIMIENTO', texto, colegioId: null },
    });
    if (existente) {
      await prisma.compromisoCatalogo.update({ where: { id: existente.id }, data: { orden: i } });
    } else {
      await prisma.compromisoCatalogo.create({
        data: { seccion: 'ESTABLECIMIENTO', texto, orden: i },
      });
    }
  }

  const COMPROMISOS_FAMILIA = [
    {
      categoria: 'APOYO ACADÉMICO',
      items: [
        'Revisar diariamente la agenda escolar y cuadernos del estudiante.',
        'Asegurar un espacio adecuado y tranquilo para el estudio en el hogar.',
        'Supervisar el cumplimiento de tareas y trabajos escolares.',
        'Proporcionar los materiales escolares necesarios para el aprendizaje.',
        'Apoyar en la organización del tiempo de estudio del estudiante.',
      ],
    },
    {
      categoria: 'COMUNICACIÓN CON EL ESTABLECIMIENTO',
      items: [
        'Asistir a todas las reuniones de apoderados y citaciones del establecimiento.',
        'Responder oportunamente a las comunicaciones del colegio.',
        'Comunicarse regularmente con el profesor jefe para conocer el avance del estudiante.',
        'Informar al colegio sobre situaciones familiares que puedan afectar el rendimiento.',
      ],
    },
    {
      categoria: 'ASISTENCIA Y PUNTUALIDAD',
      items: [
        'Garantizar la asistencia diaria del estudiante al establecimiento.',
        'Justificar oportunamente las inasistencias con documentación de respaldo.',
        'Asegurar la llegada puntual del estudiante al inicio de la jornada escolar.',
        'Evitar retiros anticipados salvo situaciones de fuerza mayor.',
      ],
    },
    {
      categoria: 'APOYO SOCIOEMOCIONAL',
      items: [
        'Fomentar un ambiente familiar de respeto, diálogo y apoyo emocional.',
        'Reconocer y valorar los logros y esfuerzos del estudiante.',
        'Promover la autoestima y motivación del estudiante hacia el aprendizaje.',
        'Buscar apoyo profesional externo si la situación lo requiere.',
      ],
    },
  ];

  let ordenFam = 0;
  for (const cat of COMPROMISOS_FAMILIA) {
    for (const texto of cat.items) {
      const existente = await prisma.compromisoCatalogo.findFirst({
        where: { seccion: 'FAMILIA', categoria: cat.categoria, texto, colegioId: null },
      });
      if (existente) {
        await prisma.compromisoCatalogo.update({
          where: { id: existente.id },
          data: { orden: ordenFam },
        });
      } else {
        await prisma.compromisoCatalogo.create({
          data: { seccion: 'FAMILIA', categoria: cat.categoria, texto, orden: ordenFam },
        });
      }
      ordenFam++;
    }
  }

  console.log('✅ Seed completado.');

  console.log('▶ Creando Colegio e Usuario Administrador por defecto...');
  const bcrypt = require('bcryptjs');

  const colegio = await prisma.colegio.upsert({
    where: { rbd: '12345' },
    update: { nombre: 'Colegio Macaya' },
    create: {
      nombre: 'Colegio Macaya',
      rbd: '12345',
      consultaPublicaActiva: true,
      consultaRequierePin: true,
    },
  });

  const adminEmail = 'admin@colegiomacaya.cl';
  const passwordHash = await bcrypt.hash('admin123', 10);

  // La identidad vive en Persona; el acceso al colegio es la membresía.
  const persona = await prisma.persona.upsert({
    where: { email: adminEmail },
    update: { debeCambiarPassword: false },
    create: {
      rut: '11111111-1',
      nombre: 'Administrador General',
      email: adminEmail,
      passwordHash,
      debeCambiarPassword: false,
    },
  });

  await prisma.usuario.upsert({
    where: { colegioId_personaId: { colegioId: colegio.id, personaId: persona.id } },
    update: { rol: 'ADMIN', estado: 'ACTIVO' },
    create: {
      colegioId: colegio.id,
      personaId: persona.id,
      rol: 'ADMIN',
      estado: 'ACTIVO',
    },
  });

  console.log(`✅ Usuario Admin disponible:`);
  console.log(`   Colegio: ${colegio.nombre} (RBD: ${colegio.rbd})`);
  console.log(`   Email:   ${persona.email}`);
  console.log(`   Clave:   admin123`);
}

main()
  .catch((e) => {
    console.error('❌ Error en el seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
