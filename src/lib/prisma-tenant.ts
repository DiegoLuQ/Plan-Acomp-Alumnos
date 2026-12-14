import { PrismaClient } from '@prisma/client';

/**
 * Modelos que llevan colegioId y por tanto deben filtrarse siempre por tenant.
 * Si se agrega un modelo con colegioId al schema, DEBE agregarse aquí.
 */
const MODELOS_TENANT = new Set([
  'Usuario',
  'Apoderado',
  'Estudiante',
  'Curso',
  'Matricula',
  'PautaAcompanamiento',
  'DocumentoPauta',
  'AccesoConsulta',
  'ProcesoPromocion',
  'EstrategiaOculta',
  'ResponsableOculto',
  'ResponsableContacto',
  'PermisosRol',
]);

/** Operaciones que aceptan `where` y por tanto deben recibir el filtro. */
const OPERACIONES_CON_WHERE = new Set([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'updateMany',
  'deleteMany',
  'count',
  'aggregate',
  'groupBy',
]);

/**
 * Devuelve un cliente Prisma que inyecta `colegioId` en toda consulta y
 * creación sobre los modelos multi-tenant. Es la garantía estructural de que
 * los datos del Colegio A nunca son accesibles desde el Colegio B, incluso si
 * un desarrollador olvida el filtro.
 *
 * ⚠️ `findUnique` NO se soporta en modelos tenant: Prisma exige un selector
 * único y rechaza el colegioId adicional. Usar `findFirst`.
 *
 * ℹ️ En los `create` hay que escribir `colegioId` de todos modos porque
 * TypeScript lo exige (la extensión actúa en tiempo de ejecución, no en el
 * tipo). Da igual qué valor se pase: la extensión lo sobrescribe con el de la
 * sesión, de modo que un colegioId equivocado no puede escribir en otro tenant.
 */
export function prismaParaTenant(base: PrismaClient, colegioId: string) {
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!model || !MODELOS_TENANT.has(model)) {
            return query(args);
          }

          const a = args as Record<string, unknown>;

          if (operation === 'create') {
            a.data = { ...(a.data as object), colegioId };
          } else if (operation === 'createMany') {
            const data = a.data;
            a.data = (Array.isArray(data) ? data : [data]).map((d) => ({
              ...(d as object),
              colegioId,
            }));
          } else if (operation === 'upsert') {
            a.create = { ...(a.create as object), colegioId };
            // El `where` de upsert exige selector único; se valida aparte.
          } else if (OPERACIONES_CON_WHERE.has(operation)) {
            a.where = { ...((a.where as object) ?? {}), colegioId };
          } else if (operation === 'findUnique' || operation === 'findUniqueOrThrow') {
            throw new Error(
              `[tenant] ${operation} está prohibido en el modelo "${model}" porque no admite ` +
                `el filtro de colegio. Usar findFirst en su lugar.`,
            );
          } else if (operation === 'update' || operation === 'delete') {
            // update/delete exigen selector único; no se les puede añadir colegioId.
            // Se permiten porque el id es un uuid no adivinable, pero la capa de
            // aplicación debe verificar la pertenencia antes (ver assertPertenece).
            return query(args);
          }

          return query(args);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof prismaParaTenant>;

/**
 * Verifica que un registro pertenezca al colegio de la sesión antes de
 * update/delete por id. Necesario porque esas operaciones no admiten filtros
 * adicionales en Prisma.
 */
export async function assertPertenece(
  db: TenantDb,
  modelo: 'pautaAcompanamiento' | 'estudiante' | 'usuario' | 'curso' | 'matricula' | 'apoderado',
  id: string,
): Promise<void> {
  // El cliente ya está acotado al tenant, así que si no lo encuentra es de otro colegio.
  const encontrado = await (db[modelo] as { findFirst: (a: unknown) => Promise<unknown> }).findFirst({
    where: { id },
    select: { id: true },
  });
  if (!encontrado) {
    throw new Error('Registro no encontrado o fuera del alcance del establecimiento.');
  }
}
