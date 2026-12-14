import { notFound } from 'next/navigation';

import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { Card } from '@/components/ui';
import { exigirSesion, exigirEnPagina } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { FormEstablecimiento } from './form-establecimiento';

export const metadata = { title: 'Establecimiento · Administración' };

/**
 * Configuración del establecimiento de la sesión.
 *
 * `Colegio` no es un modelo tenant (es la raíz del aislamiento), así que se lee
 * con el cliente base acotando por `sesion.colegioId` — nunca por un id que
 * venga de la URL o del formulario.
 */
export default async function EstablecimientoPage() {
  const sesion = await exigirSesion();
  exigirEnPagina(sesion, 'colegio.configurar');

  const colegio = await prisma.colegio.findFirst({
    where: { id: sesion.colegioId },
    select: {
      nombre: true,
      rbd: true,
    },
  });

  if (!colegio) notFound();

  return (
    <Contenedor className="max-w-3xl">
      <EncabezadoPagina
        titulo="Establecimiento"
        descripcion="Datos del colegio."
      />

      <Card>
        <div className="p-6">
          <FormEstablecimiento colegio={colegio} />
        </div>
      </Card>
    </Contenedor>
  );
}
