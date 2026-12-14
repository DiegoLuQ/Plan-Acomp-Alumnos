/**
 * Datos de demostración: un establecimiento completo con usuarios, cursos,
 * estudiantes, apoderados y pautas de ejemplo en dos años escolares.
 *
 * Idempotente: puede ejecutarse varias veces.
 * Ejecutar con: npm run db:demo
 */
import { PrismaClient, NivelEducativo } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const RBD = '10527';
const PASSWORD_DEMO = 'demo1234';

/** Calcula el dígito verificador para generar RUT válidos. */
function calcularDv(cuerpo: string): string {
  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpo[i], 10) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function rutDesde(n: number): string {
  const cuerpo = String(n);
  return `${cuerpo}-${calcularDv(cuerpo)}`;
}

const NOMBRES = [
  'Sofía', 'Mateo', 'Isidora', 'Benjamín', 'Emilia', 'Vicente', 'Antonella', 'Agustín',
  'Florencia', 'Maximiliano', 'Catalina', 'Tomás', 'Josefa', 'Lucas', 'Amanda', 'Martín',
  'Trinidad', 'Joaquín', 'Renata', 'Gaspar', 'Julieta', 'Facundo', 'Manuela', 'Bruno',
];

const APELLIDOS = [
  'González Rojas', 'Muñoz Silva', 'Rojas Contreras', 'Díaz Morales', 'Pérez Soto',
  'Soto Fuentes', 'Contreras Vera', 'Silva Espinoza', 'Martínez Cortés', 'Sepúlveda Reyes',
  'Morales Castillo', 'Rodríguez Tapia', 'López Herrera', 'Fuentes Navarro', 'Araya Vargas',
  'Torres Riquelme', 'Flores Cárdenas', 'Espinoza Bravo', 'Valenzuela Pinto', 'Castillo Ortiz',
  'Vargas Miranda', 'Sandoval Cáceres', 'Reyes Godoy', 'Núñez Salazar',
];

async function main() {
  console.log('▶ Creando establecimiento de demostración...');

  const colegio = await prisma.colegio.upsert({
    where: { rbd: RBD },
    update: {},
    create: {
      nombre: 'Colegio Macaya',
      rbd: RBD,
      consultaPublicaActiva: true,
      consultaRequierePin: true,
      consultaVigenciaDias: 180,
    },
  });

  // ─────────────────── Períodos escolares ───────────────────
  const anioActual = 2026;
  const periodo2026 = await prisma.periodoEscolar.upsert({
    where: { colegioId_anio: { colegioId: colegio.id, anio: anioActual } },
    update: {},
    create: { colegioId: colegio.id, anio: anioActual, activo: true },
  });
  const periodo2027 = await prisma.periodoEscolar.upsert({
    where: { colegioId_anio: { colegioId: colegio.id, anio: anioActual + 1 } },
    update: {},
    create: { colegioId: colegio.id, anio: anioActual + 1, activo: false },
  });

  // ─────────────────── Usuarios ───────────────────
  const passwordHash = await bcrypt.hash(PASSWORD_DEMO, 12);

  const usuariosDemo = [
    { rut: rutDesde(11111111), nombre: 'Carolina Fuentes Aravena', email: 'admin@colegiomacaya.cl', rol: 'ADMIN' as const },
    { rut: rutDesde(12222222), nombre: 'Rodrigo Salinas Peña', email: 'utp@colegiomacaya.cl', rol: 'ESPECIALISTA' as const },
    { rut: rutDesde(13333333), nombre: 'Paulina Cortés Vidal', email: 'convivencia@colegiomacaya.cl', rol: 'ESPECIALISTA' as const },
    { rut: rutDesde(14444444), nombre: 'Marcelo Ibáñez Rivas', email: 'docente@colegiomacaya.cl', rol: 'DOCENTE' as const },
    { rut: rutDesde(15555555), nombre: 'Andrea Peralta Núñez', email: 'director@colegiomacaya.cl', rol: 'DIRECTIVO' as const },
  ];

  // La identidad (Persona) es global; la membresía (Usuario) la ata al colegio.
  const usuarios = [];
  for (const u of usuariosDemo) {
    const persona = await prisma.persona.upsert({
      where: { email: u.email },
      update: { nombre: u.nombre, rut: u.rut },
      create: {
        rut: u.rut,
        nombre: u.nombre,
        email: u.email,
        passwordHash,
        debeCambiarPassword: false,
      },
    });

    usuarios.push(
      await prisma.usuario.upsert({
        where: { colegioId_personaId: { colegioId: colegio.id, personaId: persona.id } },
        update: { rol: u.rol, estado: 'ACTIVO' },
        create: {
          colegioId: colegio.id,
          personaId: persona.id,
          rol: u.rol,
          estado: 'ACTIVO',
        },
      }),
    );
  }
  const [admin, utp, convivencia, docente] = usuarios;

  // ─────────────────── Cursos ───────────────────
  const nivelesDemo: NivelEducativo[] = ['B5', 'B6', 'B7', 'B8', 'M1', 'M2', 'M3', 'M4'];
  const prefijos: Record<string, string> = {
    B5: '5°', B6: '6°', B7: '7°', B8: '8°', M1: 'I°', M2: 'II°', M3: 'III°', M4: 'IV°',
  };

  const cursos2026 = [];
  for (const periodo of [periodo2026, periodo2027]) {
    for (const nivel of nivelesDemo) {
      for (const letra of ['A', 'B']) {
        const curso = await prisma.curso.upsert({
          where: {
            colegioId_periodoId_nivel_letra: {
              colegioId: colegio.id,
              periodoId: periodo.id,
              nivel,
              letra,
            },
          },
          update: {},
          create: {
            colegioId: colegio.id,
            periodoId: periodo.id,
            nivel,
            letra,
            nombre: `${prefijos[nivel]}${letra}`,
            profesorJefeId: docente.id,
          },
        });
        if (periodo.id === periodo2026.id) cursos2026.push(curso);
      }
    }
  }

  console.log(`  ✓ ${cursos2026.length} cursos por año`);

  // ─────────────────── Estudiantes y apoderados ───────────────────
  console.log('▶ Creando estudiantes y apoderados...');

  let indice = 0;
  const estudiantesCreados = [];

  for (const curso of cursos2026) {
    // Entre 8 y 10 estudiantes por curso
    const cantidad = 8 + (indice % 3);

    for (let i = 0; i < cantidad; i++) {
      // Combinación que no se repite: el apellido avanza recién cuando se
      // agota la lista de nombres (24 × 24 = 576 combinaciones posibles).
      const nombres = NOMBRES[indice % NOMBRES.length];
      const apellidos =
        APELLIDOS[Math.floor(indice / NOMBRES.length) % APELLIDOS.length];
      const rut = rutDesde(20000000 + indice);

      const estudiante = await prisma.estudiante.upsert({
        where: { colegioId_rut: { colegioId: colegio.id, rut } },
        update: {},
        create: {
          colegioId: colegio.id,
          rut,
          nombres,
          apellidos,
          fechaNacimiento: new Date(2010 + (indice % 6), indice % 12, 1 + (indice % 27)),
        },
      });

      // Datos de cierre variados para que la promoción tenga casos reales:
      // la mayoría promueve, algunos repiten por asistencia o rendimiento.
      const caso = indice % 12;
      const asistencia = caso === 3 ? 72 + (indice % 8) : 88 + (indice % 11);
      const promedio = caso === 5 ? 3.6 + (indice % 4) / 10 : 4.8 + (indice % 18) / 10;
      const reprobadas = caso === 5 ? 3 : caso === 7 ? 1 : 0;

      await prisma.matricula.upsert({
        where: {
          estudianteId_periodoId: { estudianteId: estudiante.id, periodoId: periodo2026.id },
        },
        update: {},
        create: {
          colegioId: colegio.id,
          estudianteId: estudiante.id,
          periodoId: periodo2026.id,
          cursoId: curso.id,
          cursoTexto: curso.nombre,
          numeroLista: i + 1,
          promedioFinal: Number(Math.min(7, promedio).toFixed(1)),
          porcentajeAsistencia: Number(Math.min(100, asistencia).toFixed(1)),
          asignaturasReprobadas: reprobadas,
        },
      });

      // Apoderado titular
      const rutApoderado = rutDesde(9000000 + indice);
      const apoderado = await prisma.apoderado.upsert({
        where: { colegioId_rut: { colegioId: colegio.id, rut: rutApoderado } },
        update: {},
        create: {
          colegioId: colegio.id,
          rut: rutApoderado,
          nombre: `${NOMBRES[(indice * 3) % NOMBRES.length]} ${apellidos.split(' ')[0]}`,
          email: `apoderado${indice}@ejemplo.cl`,
          telefono: `+569${String(50000000 + indice).slice(0, 8)}`,
        },
      });

      await prisma.apoderadoEstudiante.upsert({
        where: {
          apoderadoId_estudianteId: { apoderadoId: apoderado.id, estudianteId: estudiante.id },
        },
        update: {},
        create: {
          apoderadoId: apoderado.id,
          estudianteId: estudiante.id,
          parentesco: indice % 2 === 0 ? 'Madre' : 'Padre',
          esTitular: true,
        },
      });

      estudiantesCreados.push({ estudiante, curso, indice });
      indice++;
    }
  }

  console.log(`  ✓ ${estudiantesCreados.length} estudiantes con matrícula y apoderado`);

  // ─────────────────── Pautas de ejemplo ───────────────────
  console.log('▶ Creando pautas de acompañamiento...');

  const dimensiones = await prisma.dimension.findMany({
    include: { catalogo: { where: { colegioId: null }, orderBy: { orden: 'asc' } } },
  });
  const responsables = await prisma.responsableCatalogo.findMany({ where: { colegioId: null } });

  if (dimensiones.length === 0) {
    console.warn('  ⚠ No hay dimensiones. Ejecute primero: npm run db:seed');
  } else {
    const objetivos = [
      'Fortalecer la asistencia regular a clases y la vinculación del estudiante con la comunidad escolar, en articulación con la familia.',
      'Apoyar el desarrollo de hábitos de estudio y la nivelación de aprendizajes en Lenguaje y Matemática durante el año escolar.',
      'Acompañar el bienestar socioemocional del estudiante mediante seguimiento sistemático desde Convivencia Educativa.',
      'Revertir la situación de riesgo académico mediante refuerzo diferenciado y compromiso conjunto con el apoderado.',
    ];

    // Una pauta para aproximadamente 1 de cada 4 estudiantes
    const candidatos = estudiantesCreados.filter((e) => e.indice % 4 === 0);
    let creadas = 0;

    for (const { estudiante, curso, indice } of candidatos) {
      const existente = await prisma.pautaAcompanamiento.findFirst({
        where: { estudianteId: estudiante.id, periodoId: periodo2026.id, deletedAt: null },
      });
      if (existente) continue;

      const matricula = await prisma.matricula.findFirst({
        where: { estudianteId: estudiante.id, periodoId: periodo2026.id },
      });

      const enRiesgo = (matricula?.porcentajeAsistencia ?? 100) < 85 ||
        (matricula?.asignaturasReprobadas ?? 0) >= 2;
      const finalizada = indice % 8 === 0;
      const creador = [utp, convivencia, docente][indice % 3];

      const pauta = await prisma.pautaAcompanamiento.create({
        data: {
          colegioId: colegio.id,
          periodoId: periodo2026.id,
          estudianteId: estudiante.id,
          matriculaId: matricula?.id,
          cursoTexto: curso.nombre,
          creadorId: creador.id,
          estado: finalizada ? 'FINALIZADA' : indice % 3 === 0 ? 'EN_PROCESO' : 'BORRADOR',
          objetivoGeneral: objetivos[indice % objetivos.length],
          promedioFinal: matricula?.promedioFinal,
          porcentajeAsistencia: matricula?.porcentajeAsistencia,
          asignaturasReprobadas: matricula?.asignaturasReprobadas ?? 0,
          riesgoRepitencia: enRiesgo,
          fechaFinalizacion: finalizada ? new Date() : null,
          // Algunas finalizadas se publican al portal de apoderados
          visibleApoderado: finalizada && indice % 16 === 0,
          coCreadores: {
            create: [{ usuarioId: creador.id === utp.id ? convivencia.id : utp.id }],
          },
        },
      });

      // 2 a 4 estrategias repartidas entre las dimensiones
      const cantidadEstrategias = 2 + (indice % 3);
      for (let k = 0; k < cantidadEstrategias; k++) {
        const dim = dimensiones[(indice + k) % dimensiones.length];
        if (dim.catalogo.length === 0) continue;
        const base = dim.catalogo[(indice + k * 3) % dim.catalogo.length];

        const estrategia = await prisma.estrategiaPauta.create({
          data: {
            pautaId: pauta.id,
            dimensionId: dim.id,
            estrategiaBaseId: base.id,
            titulo: base.titulo,
            temporalidad: (['SEMANAL', 'MENSUAL', 'CADA_45_DIAS'] as const)[k % 3],
            observacion:
              k === 0 ? 'Coordinar con la familia en la primera entrevista del semestre.' : null,
            orden: k,
            responsables: {
              create: responsables
                .slice(k % 3, (k % 3) + 2)
                .map((r) => ({ responsableId: r.id })),
            },
          },
        });

        // Bitácora en las pautas finalizadas
        if (finalizada) {
          await prisma.seguimientoEstrategia.createMany({
            data: [
              {
                estrategiaPautaId: estrategia.id,
                evaluadorId: creador.id,
                estado: 'EN_PROCESO',
                observacion:
                  'Se inicia la aplicación de la estrategia. El estudiante muestra disposición favorable.',
                fecha: new Date(anioActual, 3, 15),
                visibleApoderado: true,
              },
              {
                estrategiaPautaId: estrategia.id,
                evaluadorId: creador.id,
                estado: k % 2 === 0 ? 'CUMPLIDA' : 'EN_PROCESO',
                observacion:
                  k % 2 === 0
                    ? 'Se observa avance sostenido. La estrategia cumplió su propósito.'
                    : 'Avance parcial. Se mantiene el acompañamiento durante el segundo semestre.',
                fecha: new Date(anioActual, 8, 20),
                visibleApoderado: k % 2 === 0,
              },
            ],
          });
        }
      }

      creadas++;
    }

    console.log(`  ✓ ${creadas} pautas creadas`);
  }

  console.log('\n✅ Datos de demostración listos.\n');
  console.log('   Establecimiento: Colegio Macaya (RBD 10527)');
  console.log('   Años escolares:  2026 (activo) y 2027 (para probar la promoción)\n');
  console.log('   Cuentas de acceso — contraseña: ' + PASSWORD_DEMO);
  for (const u of usuariosDemo) {
    console.log(`     ${u.rol.padEnd(13)} ${u.email}`);
  }
  console.log('');
}

main()
  .catch((e) => {
    console.error('❌ Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
