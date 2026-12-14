import { Contenedor, EncabezadoPagina } from '@/components/layout/encabezado-pagina';
import { exigirSesion } from '@/lib/session';
import { esSuperadmin } from '@/lib/permisos';
import { prisma } from '@/lib/prisma';
import { GestorTutoriales } from './gestor-tutoriales';

export const metadata = { title: 'Tutoriales' };

export default async function TutorialesPage() {
  const sesion = await exigirSesion();

  const filas = await prisma.tutorial.findMany({
    orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      titulo: true,
      descripcion: true,
      fecha: true,
      duracion: true,
      tamano: true,
      nombreArchivo: true,
    },
  });

  const tutoriales = filas.map((t) => ({
    ...t,
    fecha: t.fecha.toISOString(),
  }));

  return (
    <Contenedor className="max-w-6xl">
      <EncabezadoPagina
        titulo="Tutoriales"
        descripcion="Videos explicativos sobre el uso de la plataforma."
      />
      <GestorTutoriales
        tutoriales={tutoriales}
        esSuperadmin={esSuperadmin(sesion.rol)}
      />
    </Contenedor>
  );
}
