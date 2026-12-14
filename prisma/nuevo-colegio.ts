/**
 * Alta de un establecimiento nuevo con su primer administrador.
 *
 * El sistema no trae registro público de colegios por diseño (ver README), así
 * que el primer ADMIN de cada establecimiento se crea por aquí. Desde adentro
 * de la aplicación, ese ADMIN ya puede crear al resto de los usuarios.
 *
 * Uso:
 *   npm run db:colegio -- \
 *     --nombre "Colegio San Andrés" \
 *     --rbd 54321 \
 *     --admin-nombre "Juan Díaz" \
 *     --admin-rut 12345678-5 \
 *     --admin-email informatica@colegiomacaya.cl \
 *     --password "unaClave123" \
 *     [--anio 2026] [--superadmin]
 *
 * `--superadmin` crea a la persona con rol SUPERADMIN: podrá crear el resto de
 * los establecimientos desde la aplicación y entrar a cualquiera de ellos. Es la
 * forma de dar de alta al primero — después ya no hace falta este script.
 *
 * 💡 Para agregar a alguien que YA existe en otro colegio, use su mismo correo:
 *    la identidad es única en la plataforma, así que se le agrega el acceso al
 *    establecimiento nuevo conservando su contraseña.
 *
 * Idempotente: se puede volver a ejecutar sin duplicar nada.
 */
import { PrismaClient } from '@prisma/client';

import { normalizarRut, validarRut } from '../src/lib/rut';
import { hashearPassword, validarPassword } from '../src/lib/pin';

const prisma = new PrismaClient();

function arg(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  const valor = i >= 0 ? process.argv[i + 1] : undefined;
  return valor && !valor.startsWith('--') ? valor : undefined;
}

function exigirArg(nombre: string): string {
  const valor = arg(nombre);
  if (!valor) {
    console.error(`✖ Falta el parámetro --${nombre}. Vea el encabezado del archivo para el uso.`);
    process.exit(1);
  }
  return valor;
}

async function main() {
  const nombre = exigirArg('nombre');
  const rbd = exigirArg('rbd');
  const adminNombre = exigirArg('admin-nombre');
  const adminRutCrudo = exigirArg('admin-rut');
  const adminEmail = exigirArg('admin-email').trim().toLowerCase();
  const password = exigirArg('password');
  const anio = Number(arg('anio') ?? new Date().getFullYear());
  const superadmin = process.argv.includes('--superadmin');

  if (!validarRut(adminRutCrudo)) {
    console.error(`✖ RUT inválido: ${adminRutCrudo} (el dígito verificador no corresponde).`);
    process.exit(1);
  }
  const adminRut = normalizarRut(adminRutCrudo);

  const politica = validarPassword(password);
  if (!politica.valida) {
    console.error(`✖ ${politica.error}`);
    process.exit(1);
  }

  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    console.error(`✖ Año escolar inválido: ${anio}`);
    process.exit(1);
  }

  // ─────────────────── Establecimiento ───────────────────
  const colegio = await prisma.colegio.upsert({
    where: { rbd },
    update: { nombre },
    create: {
      nombre,
      rbd,
      consultaPublicaActiva: true,
      consultaRequierePin: true,
      consultaVigenciaDias: 180,
    },
  });
  console.log(`✔ Establecimiento: ${colegio.nombre} (RBD ${colegio.rbd})`);

  // ─────────────────── Año escolar ───────────────────
  // Sin un período activo el dashboard no puede crear cursos ni pautas.
  const periodo = await prisma.periodoEscolar.upsert({
    where: { colegioId_anio: { colegioId: colegio.id, anio } },
    update: {},
    create: { colegioId: colegio.id, anio, activo: true },
  });
  console.log(`✔ Año escolar ${periodo.anio} ${periodo.activo ? '(activo)' : ''}`);

  // ─────────────────── Persona (identidad global) ───────────────────
  // El correo y el RUT son únicos en toda la plataforma: si ya existen, deben
  // apuntar a la MISMA persona, o los datos están mal.
  const [porEmail, porRut] = await Promise.all([
    prisma.persona.findFirst({ where: { email: adminEmail } }),
    prisma.persona.findFirst({ where: { rut: adminRut } }),
  ]);

  if (porEmail && porRut && porEmail.id !== porRut.id) {
    console.error(
      `✖ El correo pertenece a ${porEmail.nombre} y el RUT a ${porRut.nombre}. Revise los datos.`,
    );
    process.exit(1);
  }
  if (porEmail && porEmail.rut !== adminRut) {
    console.error(`✖ El correo ${adminEmail} ya está registrado con el RUT ${porEmail.rut}.`);
    process.exit(1);
  }
  if (porRut && porRut.email !== adminEmail) {
    console.error(`✖ El RUT ${adminRut} ya está registrado con el correo ${porRut.email}.`);
    process.exit(1);
  }

  const yaExistia = Boolean(porEmail ?? porRut);

  const persona = await prisma.persona.upsert({
    where: { email: adminEmail },
    update: { nombre: adminNombre },
    create: {
      rut: adminRut,
      nombre: adminNombre,
      email: adminEmail,
      passwordHash: await hashearPassword(password),
      // Quien corre el script elige la contraseña, así que no tiene sentido
      // exigirle cambiarla al entrar. Los usuarios creados desde la aplicación
      // sí arrastran el flag y pasan por /cambiar-password.
      debeCambiarPassword: false,
    },
  });

  // ─────────────────── Membresía en este establecimiento ───────────────────
  const rol = superadmin ? 'SUPERADMIN' : 'ADMIN';
  await prisma.usuario.upsert({
    where: { colegioId_personaId: { colegioId: colegio.id, personaId: persona.id } },
    update: { rol, estado: 'ACTIVO', deletedAt: null },
    create: { colegioId: colegio.id, personaId: persona.id, rol, estado: 'ACTIVO' },
  });

  console.log(`✔ ${superadmin ? 'Superadministrador' : 'Administrador'}: ${persona.nombre} <${persona.email}>`);
  if (yaExistia) {
    console.log('  ℹ La persona ya existía: se le agregó el acceso a este colegio.');
    console.log('  ℹ Su contraseña NO se modificó — sigue usando la que ya tenía.');
  }

  console.log('\n✅ Listo. Ingrese en /login con ese correo.');
  if (superadmin) {
    console.log('   Como superadministrador puede crear más establecimientos desde');
    console.log('   Plataforma › Establecimientos, y entrar a cualquiera de ellos.');
  } else {
    console.log('   Si la persona pertenece a más de un establecimiento, el login le preguntará');
    console.log('   en cuál entrar, y dentro podrá alternar con el selector del encabezado.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
